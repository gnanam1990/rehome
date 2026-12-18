import './privateRenderer.mjs'
import {picture} from '../art.js'
import {createElement as h,useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Renderer} from '@openuidev/react-lang'
import {askLibrary,FactsContext,actionTarget} from './library.mjs'
import {askFacts,factsDigest} from '../../src/openui/facts.mjs'
import {classify,replayProgram} from '../../src/openui/program.mjs'
import {VEHICLES} from '../../src/openui/spec.mjs'

/*
 * The Ask desk: a React island inside the single-file build, opened with ?ask. The server returns a
 * validated OpenUI program; this page renders it with facts it computes itself from the same code and
 * checks the server's facts digest first. Opened as a file, or when the server is unreachable, it
 * builds the replay program locally. Generated actions only navigate to fixed market screens.
 */

const MAX_QUESTION=500
const EXAMPLES=['Who can take the Walnut writing desk?','Plan deliveries with the van','What if we only have the cargo bike?',"Why didn't Birch get a shelf on the cargo bike?","Show Maple's receipt"]
const VEHICLE_NAMES={bike:'Cargo bike',van:'Small van',truck:'Box truck'}
const REASON_TEXT={
 'replay-default':'Replay: answer screens are built in code. Set live mode on the server to let the model arrange them.',
 'live':'Live: the model arranged this screen; every figure comes from the solver.',
 'live-budget':'Replay: the live model budget is used up for now.',
 'provider-error':'Replay: the model could not be reached, so the code-built screen is shown.',
 'invalid-program':'Replay: the model\'s screen failed validation, so the code-built screen is shown.',
 'offline':'Replay: opened as a file, so the screen is built in this browser.',
 'unreachable':'Replay: the server could not be reached, so the screen is built in this browser.',
 'digest':'Replay: the server used different facts, so the screen is built in this browser.'
}

function localAnswer(question,vehicle,reason){
 const facts=askFacts(vehicle)
 return {mode:'replay',reason,program:replayProgram(classify(question,facts),facts)}
}

function AskDesk(){
 const [question,setQuestion]=useState('')
 const [vehicle,setVehicle]=useState('van')
 const [asked,setAsked]=useState(null)
 const [result,setResult]=useState(null)
 const [streaming,setStreaming]=useState(false)
 const [error,setError]=useState('')
 const [retry,setRetry]=useState(null)
 const abort=useRef(null)
 const focusAnswer=useRef(false)
 useEffect(()=>()=>abort.current?.abort(),[])
 // After a chip or Retry the control that was pressed is gone or busy: take the reader to the answer.
 useEffect(()=>{
   if(streaming||!result?.program||!focusAnswer.current)return
   focusAnswer.current=false
   const heading=document.querySelector('.askAnswer h2')
   if(heading){heading.tabIndex=-1;heading.focus({preventScroll:false})}
 },[streaming,result])

 async function ask(text,v=vehicle){
   const q=text.trim()
   if(streaming)return
   if(!q||q.length>MAX_QUESTION){setRetry(null);return setError('Ask a question of 1–500 characters.')}
   abort.current?.abort()
   const controller=new AbortController()
   abort.current=controller
   setAsked({question:q,vehicle:v});setError('');setRetry(null);setResult(null)
   if(location.protocol==='file:')return setResult(localAnswer(q,v,'offline'))
   setStreaming(true)
   try{
     const res=await fetch('/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:q,vehicle:v}),signal:controller.signal})
     if(!res.ok){
       const body=await res.json().catch(()=>({}))
       setError(body.error||'The desk could not answer. Try again.')
       setRetry({question:q,vehicle:v})
       return
     }
     if(res.headers.get('X-Facts-Digest')!==factsDigest(askFacts(v))){
       await res.body?.cancel()
       return setResult(localAnswer(q,v,'digest'))
     }
     const mode=res.headers.get('X-Mode')==='live'?'live':'replay'
     const reason=res.headers.get('X-Mode-Reason')||'replay-default'
     // The server sends only validated programs, so the page can show them as they arrive.
     const reader=res.body.getReader(),decoder=new TextDecoder()
     let program=''
     for(;;){
       const {done,value}=await reader.read()
       if(done)break
       program+=decoder.decode(value,{stream:true})
       if(!controller.signal.aborted)setResult({mode,reason,program})
     }
     setResult({mode,reason,program:program+decoder.decode()})
   }catch(e){
     if(!controller.signal.aborted)setResult(localAnswer(q,v,'unreachable'))
   }finally{
     if(abort.current===controller)setStreaming(false)
   }
 }

 function onAction(event){
   const target=streaming?null:actionTarget(event)
   if(target)location.href=target
 }

 const facts=asked?askFacts(asked.vehicle):null
 const near=question.length>=MAX_QUESTION-100
 return h('div',{className:'askDesk'},
  h('form',{className:'askForm',onSubmit:e=>{e.preventDefault();ask(question)}},
   h('div',{className:'askField'},
    h('label',{htmlFor:'askQuestion'},'Ask about the furniture plan'),
    h('input',{id:'askQuestion',type:'text',maxLength:MAX_QUESTION,placeholder:'Ask about a piece, a home or a trip',value:question,onChange:e=>setQuestion(e.target.value),'aria-describedby':near?'askCount':undefined}),
    near&&h('span',{id:'askCount',className:'askCount'},question.length+' / '+MAX_QUESTION)),
   h('label',{className:'askVehicle'},h('span',null,'Vehicle'),h('select',{value:vehicle,onChange:e=>setVehicle(e.target.value)},...VEHICLES.map(v=>h('option',{key:v,value:v},VEHICLE_NAMES[v])))),
   h('button',{type:'submit',className:'primary',disabled:!question.trim(),'aria-disabled':streaming||undefined},'Ask')),
  !asked&&h(QuestionList,{streaming,onChoose:text=>{focusAnswer.current=true;setQuestion(text);ask(text)}}),
  asked&&!streaming&&h('button',{type:'button',className:'subtle askAgain',onClick:()=>{
    setAsked(null);setResult(null);setError('');setRetry(null);setQuestion('')
    document.getElementById('askQuestion').focus()
  }},'← All example questions'),
  error&&h('div',{role:'alert',className:'askError'},h('p',null,error),retry&&h('button',{type:'button',className:'askRetry',onClick:()=>{focusAnswer.current=true;ask(retry.question,retry.vehicle)}},'Retry')),
  h('p',{className:'sr-only',role:'status'},streaming&&!result?.program?'Building the answer…':result?.program&&!streaming?'Answer ready.':''),
  asked&&h('div',{className:'askResult','aria-busy':streaming},
   h('div',{className:'askContext'},
    h('p',{className:'askAsked'},h('span',null,'You asked: “'+asked.question+'”')),
    h('p',{className:'askMode'},
     result&&h('span',{className:'badge mode '+result.mode},result.mode==='live'?'Live model':'Replay'),
     h('span',{className:'badge sample'},'Fictional sample data'),
     result&&h('span',{className:'askReason'},REASON_TEXT[result.reason]??REASON_TEXT['replay-default']))),
   streaming&&!result?.program&&h(Skeleton),
   result?.program&&h(FactsContext.Provider,{value:facts},h(Renderer,{response:result.program,library:askLibrary,isStreaming:streaming,onAction})),
   result&&!streaming&&h('details',{className:'askSource'},h('summary',null,'View OpenUI Lang'),h('pre',null,result.program))))
}

// The illustrations come from fixed sample identifiers, never from the question or model.
function QuestionList({streaming,onChoose}){
 const examples=EXAMPLES.map((text,i)=>h('button',{key:text,type:'button',className:'chip',
   'aria-disabled':streaming||undefined,onClick:()=>{if(!streaming)onChoose(text)}},
   h('span',{className:'askNum','aria-hidden':true},'0'+(i+1)),text,h('span',{'aria-hidden':true},'→')))
 return h('section',{className:'askStart','aria-label':'Example questions'},
   h('div',{className:'askIllustration','aria-hidden':true},
    ...[['S1','shelf'],['D1','desk'],['L1','lamp']].map(([id,kind])=>
     h('div',{key:id,dangerouslySetInnerHTML:{__html:picture({id,kind})}}))),
   h('div',{className:'askExamples',role:'group','aria-label':'Example questions'},
    h('h2',null,'Try a question'),...examples))
}

/** Shaped like the finished answer (verdict, four figures, main panel and side column), so nothing jumps. */
function Skeleton(){
 return h('div',{className:'askSkeleton','aria-hidden':'true'},
  h('div',{className:'sk hero','aria-hidden':'true'}),
  h('div',{className:'sk-row','aria-hidden':'true'},...[0,1,2,3].map(i=>h('div',{key:i,className:'sk kpi'}))),
  h('div',{className:'sk-grid','aria-hidden':'true'},h('div',{className:'sk main'}),h('div',{className:'sk side'})))
}

const logo=document.querySelector('.logo')?.outerHTML??''
document.title='REHOME · Ask the desk'
document.body.className='market ask'
document.body.innerHTML=`<header><div class="wrap top">${logo}<nav class="links" aria-label="Rehome screens"><a class="market-link" href="?market">Furniture market ↗</a><a class="market-link" href="?">Desk exchange ↗</a></nav></div></header>
<main class="wrap"><section class="market-title"><div><div class="eyebrow">Oak Park / Community furniture bank</div>
<h1>Ask the desk</h1><p>Explore who gets each piece, what they pay and how it gets there. Questions use the Oak Park sample and leave your market plan unchanged.</p>
</div></section>
<div id="askRoot"></div>
<footer><span>Fictional Oak Park sample · No real households, listings or deliveries</span></footer></main>`
createRoot(document.getElementById('askRoot')).render(h(AskDesk))
