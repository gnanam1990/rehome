import {streetMap} from './art.js'
const $=id=>document.getElementById(id)
const key=location.hash.slice(1)
const logo=document.querySelector('.logo').outerHTML
const address=k=>location.origin+location.pathname+'?run#'+k
document.title='REHOME · Delivery run'
document.body.className='market'
document.body.innerHTML=`<header><div class="wrap top">${logo}<b id="mode">Opening run…</b><a href="?market" class="market-link">Furniture market ↗</a></div></header>
<main class="wrap">
<div class="market-title"><div><div class="eyebrow">OAK PARK &nbsp; / &nbsp; DISPATCH</div><h1 id="runTitle">Delivery run</h1><p id="instructions"></p></div>
<div class="tools" id="runActions"></div></div>
<p id="runMessage" role="status"></p>
<div class="layout dispatch" id="board" hidden><div class="map">
 <div class="row"><b id="tripNumber"></b><small id="van"></small></div>
 <div id="streets"></div>
 <p id="cargo"></p></div>
 <aside class="panel"><h2 id="progress"></h2><div class="meter"><i id="completion"></i></div>
 <div id="tasks"></div><div id="next"></div></aside>
</div>
<footer>Simulated delivery · Private links expire 24 hours after creation. No vehicle is dispatched.</footer>
<dialog id="stopDialog"><h2>Cancel the remaining stops?</h2>
<p>Completed stops stay recorded. The driver won’t be able to confirm any further deliveries.</p>
<form method="dialog" class="row"><button class="subtle">Keep route</button><button id="cancelRun">Cancel remaining stops</button></form></dialog>
</main>`

function label(parent,tag,text,cls=''){
 const el=document.createElement(tag)
 el.textContent=text
 el.className=cls
 parent.append(el)
 return el
}
let latest=-1,writing=false,ended=false
function paint(run){
 if(run.rev<=latest)return
 latest=run.rev
 const {completed,stops,trips,cancelled}=run
 const owner=run.role==='owner',complete=completed===stops.length
 ended=complete||cancelled
 $('board').hidden=false
 $('mode').textContent=owner?'Coordinator':'Driver'
 $('runTitle').textContent=cancelled?'Run cancelled':complete?'All stops confirmed':owner?'Track the handoffs':'Your delivery route'
 $('instructions').textContent=ended?'This run is closed. Confirmed handoffs are saved.':owner?
 'Keep your address bar private. Copy the driver link below to share this fixed route.':
 'Check each delivery before confirming it. Return to the depot between trips.'
 const current=stops[Math.min(completed,stops.length-1)].trip
 const batch=trips[current]
 const homes=stops.filter(s=>s.trip===current).map((s,i)=>({...s,id:String(i)}))
 $('tripNumber').textContent='Trip '+(current+1)+' of '+trips.length+' · '+batch.blocks+' blocks'
 $('van').textContent=run.vehicle+' · '+batch.weight+' kg · '+batch.litres+' L'
 $('streets').innerHTML=streetMap(homes,[{order:homes.map(h=>h.id)}],0)
 $('cargo').textContent='Depot → '+homes.map(h=>h.name).join(' → ')+' → Depot'
 $('progress').textContent=completed+' of '+stops.length+' delivered'
 $('completion').style.width=(100*completed/stops.length)+'%'
 for(const id of ['runActions','tasks','next'])$(id).replaceChildren()
 let last=-1,n=0
 for(const [i,s] of stops.entries()){
   if(last!==s.trip){last=s.trip;n=0;label($('tasks'),'p','Trip '+(s.trip+1)+' · from depot','triplabel')}
   n++
   const article=label($('tasks'),'article','','stop'+(!ended&&i===completed?' active':''))
   label(article,'span',i<completed?'✓':String(n))
   const body=label(article,'div','')
   label(body,'b',s.name+(i<completed?' · Done':cancelled?' · Cancelled':i===completed?' · Next':''))
   for(const item of s.items)label(body,'p',item.name+' · '+[item.width,item.depth,item.height].join(' × ')+' cm')
 }
 if(ended)return
 if(owner){
   label($('runActions'),'button','Cancel run','subtle').onclick=()=>$('stopDialog').showModal()
   label($('runActions'),'button','Copy driver link').onclick=async()=>{
     try{await navigator.clipboard.writeText(address(run.driver));$('runMessage').textContent='Private driver link copied.'}
     catch{window.prompt('Copy driver link',address(run.driver))}
   }
 }else{
   const b=label($('next'),'button','Confirm '+stops[completed].name+' delivery')
   b.onclick=()=>update('confirm')
 }
}
async function update(action){
 if(ended||writing)return
 if(action)writing=true
 try{
   const r=await fetch('/api/run',{cache:'no-store',credentials:'same-origin',
     method:action?'POST':'GET',headers:{authorization:'Bearer '+key,'content-type':'application/json'},
     body:action?JSON.stringify({action,rev:latest}):undefined})
   const reply=await r.json()
   if(!r.ok){
     if([401,404].includes(r.status)){
       ended=true;$('board').hidden=true;$('runActions').replaceChildren()
       $('mode').textContent='Run closed'
     }
     $('runMessage').textContent=reply.error
     return
   }
   if(reply.rev>latest)$('runMessage').textContent=''
   paint(reply)
 }catch{$('runMessage').textContent='Connection lost. Retrying…'}
 finally{if(action)writing=false}
}
$('cancelRun').onclick=()=>update('cancel')
window.addEventListener('hashchange',()=>location.reload())
window.addEventListener('focus',()=>update())
update()
setInterval(()=>{if(!document.hidden)update()},2400)
