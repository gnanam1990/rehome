import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createApp} from '../src/server.mjs'
import {askFacts,factsDigest} from '../src/openui/facts.mjs'
import {answer,parseAsk,createBudget} from '../src/openui/ask.mjs'
import {validateProgram} from '../src/openui/program.mjs'

const LIVE={THESYS_API_KEY:'test-key',MODEL_NAME:'test-model',GENERATION_MODE:'live'}
const GOOD='root = Answer("Room for the bookcase", [main])\nmain = MatchList("van", ["B"], @OpenMarket("households"))'

function sse(text){
 const events=[...text].reduce((parts,ch,i)=>{if(i%7===0)parts.push('');parts[parts.length-1]+=ch;return parts},[])
   .map(piece=>'data: '+JSON.stringify({choices:[{delta:{content:piece}}]})+'\n\n').join('')+'data: [DONE]\n\n'
 return new Response(events,{status:200,headers:{'content-type':'text/event-stream'}})
}
function fakeFetch(reply,calls=[]){
 return async(url,init)=>{calls.push({url,init});return typeof reply==='function'?reply():sse(reply)}
}

test('parseAsk accepts a question and an optional vehicle only',()=>{
 assert.deepEqual(parseAsk({question:'  Who gets the lamp? '}),{question:'Who gets the lamp?',vehicle:'van'})
 assert.deepEqual(parseAsk({question:'x',vehicle:'bike'}),{question:'x',vehicle:'bike'})
 for(const bad of [{},{question:''},{question:'   '},{question:'x'.repeat(501)},{question:3},{question:'x',vehicle:'boat'}]){
   assert.throws(()=>parseAsk(bad),e=>e.status===400)
 }
})

test('replay mode needs no key and never calls the network',async()=>{
 const calls=[]
 const r=await answer({question:'Who can take the Walnut writing desk?',vehicle:'van'},{env:{},fetch:fakeFetch(GOOD,calls)})
 assert.equal(r.mode,'replay')
 assert.equal(r.reason,'replay-default')
 assert.equal(calls.length,0)
 assert.equal(r.digest,factsDigest(askFacts('van')))
 assert.ok(validateProgram(r.program,askFacts('van')).ok)
 assert.match(r.program,/ItemCard\("D1"/)
})

test('live mode streams from the provider and keeps a valid program',async()=>{
 const calls=[]
 const r=await answer({question:'Where can the bookcase go?',vehicle:'van'},{env:LIVE,fetch:fakeFetch('```\n'+GOOD+'\n```',calls)})
 assert.equal(r.mode,'live')
 assert.equal(r.program,GOOD)
 assert.equal(calls.length,1)
 assert.equal(calls[0].url,'https://api.thesys.dev/v1/chat/completions')
 assert.equal(calls[0].init.headers.authorization,'Bearer test-key')
 const sent=JSON.parse(calls[0].init.body)
 assert.equal(sent.model,'test-model')
 assert.equal(sent.stream,true)
 assert.match(sent.messages[1].content,/^<untrusted>/)
 assert.doesNotMatch(sent.messages[1].content.split('</untrusted>')[1],/Walnut|Maple|\$/)
})

test('an invalid live program falls back to the code-built screen with a reason',async()=>{
 const r=await answer({question:'Who can take the Walnut writing desk?'},{env:LIVE,fetch:fakeFetch('root = Answer("Book it", [m])\nm = ItemCard("D9")')})
 assert.equal(r.mode,'replay')
 assert.equal(r.reason,'invalid-program')
 assert.match(r.program,/ItemCard\("D1"/)
})

test('a provider failure falls back to replay',async()=>{
 const down=await answer({question:'Plan deliveries'},{env:LIVE,fetch:fakeFetch(()=>new Response('no',{status:503}))})
 assert.equal(down.mode,'replay')
 assert.equal(down.reason,'provider-error')
 const thrown=await answer({question:'Plan deliveries'},{env:LIVE,fetch:async()=>{throw new Error('offline')}})
 assert.equal(thrown.reason,'provider-error')
})

test('live calls stop at the budget and then replay',async()=>{
 const budget=createBudget(2,60000)
 const calls=[]
 const opts={env:LIVE,fetch:fakeFetch(GOOD,calls),budget}
 assert.equal((await answer({question:'a'},opts)).mode,'live')
 assert.equal((await answer({question:'b'},opts)).mode,'live')
 const third=await answer({question:'c'},opts)
 assert.equal(third.mode,'replay')
 assert.equal(third.reason,'live-budget')
 assert.equal(calls.length,2)
})

test('half-configured live mode stays in replay',async()=>{
 const r=await answer({question:'a'},{env:{THESYS_API_KEY:'k',GENERATION_MODE:'live'},fetch:fakeFetch(GOOD)})
 assert.equal(r.reason,'replay-default')
})

async function serve(fn){
 const app=createApp(':memory:')
 await new Promise(r=>app.listen(0,'127.0.0.1',r))
 try{return await fn('http://127.0.0.1:'+app.address().port)}finally{await new Promise(r=>app.close(r))}
}

test('POST /api/ask returns a validated OpenUI program with mode and digest headers',()=>serve(async base=>{
 const res=await fetch(base+'/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:'What if we only have the cargo bike?'})})
 assert.equal(res.status,200)
 assert.match(res.headers.get('content-type'),/^text\/plain/)
 assert.equal(res.headers.get('x-mode'),'replay')
 assert.equal(res.headers.get('x-facts-digest'),factsDigest(askFacts('van')))
 const program=await res.text()
 assert.match(program,/VehicleCompare\("bike"/)
 assert.ok(validateProgram(program,askFacts('van')).ok)
}))

test('POST /api/ask rejects bad input and bodies over ten kilobytes',()=>serve(async base=>{
 const post=body=>fetch(base+'/api/ask',{method:'POST',headers:{'content-type':'application/json'},body})
 assert.equal((await post(JSON.stringify({question:''}))).status,400)
 assert.equal((await post(JSON.stringify({question:'x',pad:'y'.repeat(11000)}))).status,413)
 assert.equal((await post(JSON.stringify({question:'x',pad:'y'.repeat(5000)}))).status,200)
 assert.equal((await fetch(base+'/api/ask')).status,404)
}))
