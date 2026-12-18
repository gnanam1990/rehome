import {review} from './reviews.js'
import {streetMap} from './art.js'
import {keepFocus} from './focus.js'
const $=id=>document.getElementById(id)
const key=location.hash.slice(1)
const logo=document.querySelector('.logo').outerHTML
const address=k=>location.origin+location.pathname+'?run#'+k
document.title='REHOME · Delivery run'
document.body.className='market'
document.body.innerHTML=`<header><div class="wrap top">${logo}<b id="mode">Opening run…</b><a href="?market" class="market-link">Furniture market ↗</a></div></header>
<main class="wrap">
<div class="market-title"><div><div class="eyebrow">Oak Park / Dispatch</div><h1 id="runTitle">Delivery run</h1><p id="instructions"></p>
<div class="dim sheet" aria-hidden="true"><i></i><b>Sheet 06 · Review and dispatch · sizes in cm</b><i></i></div></div>
<div class="tools" id="runActions"></div></div>
<p id="runMessage" role="status"></p><section id="reviews" hidden></section>
<div class="layout dispatch" id="board" hidden><div class="map">
 <div class="row"><b id="tripNumber"></b><small id="van"></small></div>
 <div id="streets"></div>
 <p id="cargo"></p></div>
 <aside class="panel"><h2 id="progress"></h2><div class="meter"><i id="completion"></i></div>
 <div id="tasks"></div><div id="next"></div></aside>
</div>
<footer>Simulated delivery · Private links expire 24 hours after creation. No vehicle is dispatched.</footer>
<dialog id="stopDialog" aria-labelledby="stopTitle"><h2 id="stopTitle">Cancel the rest of this plan?</h2>
<p>Completed stops stay recorded. The driver won’t be able to confirm any further deliveries.</p>
<form method="dialog" class="row"><button class="subtle">Keep plan</button><button id="cancelRun">Confirm cancellation</button></form></dialog>
</main>`

function label(parent,tag,text,cls=''){
 const el=document.createElement(tag)
 el.textContent=text
 el.className=cls
 parent.append(el)
 return el
}
async function copy(url,role){
 try{
   await navigator.clipboard.writeText(url)
   $('runMessage').textContent=role+' link copied. Keep it private.'
 }catch{window.prompt('Copy link for '+role,url)}
}
let latest=-1,writing=false,ended=false
function paint(run){
 if(run.rev<=latest)return
 latest=run.rev
 $('board').hidden=true
 $('reviews').hidden=true
 if(!run.stops)return review(run,update,copy)
 const {completed,stops,trips,cancelled}=run
 const owner=run.role==='owner',complete=run.phase==='done',missed=run.phase==='missed'
 ended=complete||cancelled
 $('board').hidden=false
 $('mode').textContent=owner?'Coordinator':'Driver'
 $('runTitle').textContent=cancelled?'Run cancelled':complete?'All stops confirmed':missed?'Missed deliveries':owner?'Track the handoffs':'Your delivery route'
 $('instructions').textContent=missed&&!cancelled?'Return the undelivered pieces to the depot. The coordinator can plan another trip for just those pieces.':ended?'This run is closed. Confirmed handoffs are saved.':owner?
 'Keep your address bar private. Copy the driver link below to share this fixed route.':
 'Check each delivery before confirming it. Return to the depot between trips.'
 const current=stops[Math.min(completed,stops.length-1)].trip
 const batch=trips[current]
 const homes=stops.filter(s=>s.trip===current).map((s,i)=>({...s,id:String(i)}))
 $('tripNumber').textContent='Trip '+(current+1)+' of '+trips.length+' · '+batch.blocks+' blocks'
 $('van').textContent=run.vehicle+' · '+batch.weight+' kg · '+batch.litres+' L'
 $('streets').innerHTML=streetMap(homes,[{order:homes.map(h=>h.id)}],0)
 $('cargo').textContent='Depot → '+homes.map(h=>h.name).join(' → ')+' → Depot'
 $('progress').textContent=run.delivered+' delivered · '+run.missed+' missed'
 $('completion').style.width=(100*completed/stops.length)+'%'
 for(const id of ['runActions','tasks','next'])$(id).replaceChildren()
 let last=-1,n=0
 for(const [i,s] of stops.entries()){
   if(last!==s.trip){last=s.trip;n=0;label($('tasks'),'p','Trip '+(s.trip+1)+' · from depot','triplabel')}
   n++
   const article=label($('tasks'),'article','','stop'+(!ended&&i===completed?' active':''))
   label(article,'span',s.missed?'×':i<completed?'✓':String(n))
   const body=label(article,'div','')
   label(body,'b',s.name+(s.missed?' · Missed':i<completed?' · Done':cancelled?' · Cancelled':i===completed?' · Next':''))
   for(const item of s.items)label(body,'p',item.name+' · '+[item.width,item.depth,item.height].join(' × ')+' cm')
 }
 if(ended)return
 if(owner){
   label($('runActions'),'button','Cancel run','subtle').onclick=()=>$('stopDialog').showModal()
   if(missed)label($('runActions'),'button','Replan missed stops').onclick=()=>update('retry')
   label($('runActions'),'button','Copy driver link').onclick=async()=>{
     try{await navigator.clipboard.writeText(address(run.driver));$('runMessage').textContent='Private driver link copied.'}
     catch{window.prompt('Copy driver link',address(run.driver))}
   }
 }else if(!missed){
   const b=label($('next'),'button','Confirm '+stops[completed].name+' delivery','primary')
   b.onclick=()=>update('confirm')
   if(!run.legacy)label($('next'),'button','Mark stop missed','subtle').onclick=()=>update('miss')
 }
}
async function update(action,itemId){
 if(ended||writing)return
 if(action)writing=true
 try{
   const r=await fetch('/api/run',{cache:'no-store',credentials:'same-origin',
     method:action?'POST':'GET',headers:{authorization:'Bearer '+key,'content-type':'application/json'},
     body:action?JSON.stringify({action,rev:latest,itemId}):undefined})
   const reply=await r.json()
   if(!r.ok){
     if([401,404,410].includes(r.status)){
       ended=true;$('board').hidden=true;$('reviews').replaceChildren();$('runActions').replaceChildren()
       $('mode').textContent='Run closed'
       $('runTitle').textContent='This link is no longer active'
       $('instructions').textContent='Ask the coordinator for the latest offer.'
     }
     if(r.status===409)queueMicrotask(()=>update())
     $('runMessage').textContent=reply.error
     return
   }
   if(reply.rev>latest)$('runMessage').textContent=''
   keepFocus(()=>paint(reply))
 }catch{$('runMessage').textContent='Connection lost. Retrying…'}
 finally{if(action)writing=false}
}
$('cancelRun').onclick=()=>update('cancel')
window.addEventListener('hashchange',()=>location.reload())
window.addEventListener('focus',()=>update())
update()
setInterval(()=>{if(!document.hidden)update()},2400)
