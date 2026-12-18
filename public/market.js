import {sample,validate,categories,vehicles,match,makeTrips} from '../src/market.mjs'
import {isReady,missPickup} from '../src/pickup.mjs'
import {picture,streetMap} from './art.js'
import {keepFocus} from './focus.js'

const $=s=>document.getElementById(s)
const clean=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const cap=s=>s[0].toUpperCase()+s.slice(1)
const cash=n=>'$'+n.toLocaleString('en-US')
const randomID=bytes=>Array.from(crypto.getRandomValues(new Uint8Array(bytes)),v=>v.toString(16).padStart(2,'0')).join('')
const storage='rehome.neighbourhood.1'
const reasons={pickup:'Awaiting donor pickup',stock:'No available listing',space:'Too wide or deep',van:'Too large for vehicle',budget:'Over remaining budget',allocated:'Assigned to another home'}
const logo=document.querySelector('.logo').outerHTML
let state=sample(),query='',category='all',tab=['inventory','households','delivery'].includes(location.hash.slice(1))?location.hash.slice(1):'inventory',trip=0,plan,trips,history=[],notice=''
try{
 const saved=JSON.parse(localStorage.getItem(storage))
 if(saved){validate(saved);state=saved}
}catch{notice='Could not read the saved scenario. Showing the sample.'}
document.title='REHOME · Furniture market'
document.body.className='market'
document.body.innerHTML=`
<header><div class="wrap top">${logo}
<nav aria-label="Market sections"><button data-tab="inventory"><span class="num" aria-hidden="true">01</span>Furniture</button><button data-tab="households"><span class="num" aria-hidden="true">02</span>Households</button><button data-tab="delivery"><span class="num" aria-hidden="true">03</span>Delivery</button></nav>
<div class="links"><a href="?ask" class="market-link">Ask the desk ↗</a><a href="?" class="market-link">Desk exchange ↗</a></div></div></header>
<main class="wrap">
<section class="market-title"><div><div class="eyebrow">Oak Park / Community furniture bank</div>
<h1 id="title"></h1><p id="introText"></p>
</div>
<div class="tools"><button class="subtle" id="undo">↶ Undo</button><button id="primary"></button></div></section>
<section id="summaryBar" aria-label="Match summary" aria-live="polite" aria-atomic="true"></section>
<div id="message" role="status" aria-live="polite"></div>
<section id="workspace"></section>
<footer><span id="saveStatus">Practice data · Saved in this browser</span><div><button class="subtle" data-action="logic">How we match</button><button class="subtle" data-action="reset">Restore sample</button></div></footer>
</main>
<dialog id="editor" aria-labelledby="editTitle"></dialog>`

function save(next,msg){
 validate(next)
 history.push(state)
 if(history.length>24)history.shift()
 state=next
 persist(msg)
}
function persist(msg){
 try{
   localStorage.setItem(storage,JSON.stringify(state))
 }catch{$('saveStatus').textContent='Session only · Browser storage unavailable'}
 notice=msg;trip=0;render()
}
function px(d){return [d.width,d.depth,d.height].filter(n=>n!=null).join(' × ')+' cm'}
function bar(value,limit){
 return '<div class="meter"><i style="width:'+Math.min(100,limit?100*value/limit:0)+'%"></i></div>'
}
const nextTab=(key,label)=>'<button class="textlink" data-tab="'+key+'">'+label+' →</button>'
const buttons=(action,k,label,cls='subtle',what='')=>'<button class="'+cls+'" data-action="'+action+'" data-index="'+k+'">'+label+(what?'<span class="sr-only"> '+what+'</span>':'')+'</button>'
function household(h,i,full){
 const list=plan.matches.filter(m=>m.home.id===h.id)
 const unmet=plan.missing.filter(m=>m.home.id===h.id)
 const spend=list.reduce((sum,m)=>sum+m.item.price+state.fee,0)
 const contents=full?list.map(({item})=>`<li>${picture(item)}<div><b>${clean(item.name)}</b><p>${px(item)}</p></div><strong>${cash(item.price+state.fee)}</strong></li>`).join('')+
 unmet.map(m=>`<li class="gap"><span>${cap(m.kind)}</span>${reasons[m.reason]}</li>`).join(''):''
 return `<article class="home ${full?'large':''}">
 <div class="row"><div class="monogram mark-${i}">${clean(h.name.trim()[0])}</div>
 <div class="homebody"><div class="row"><b>${clean(h.name)}</b>
 <span class="pill ${unmet.length?'warm':''}">${list.length} / ${h.needs.length} matched</span></div>
 <p>${full?'Item limit · '+px(h):list.map(m=>cap(m.item.kind)).join(' · ')||'No items assigned'}</p></div></div>
 ${full?'<ul>'+contents+'</ul>':''}
 <div class="row cost"><span>${cash(spend)} <span>of ${cash(h.budget)}</span></span>${buttons('home',i,'Edit needs','subtle',clean(h.name))}</div>
 ${bar(spend,h.budget)}
 </article>`
}
function settings(){
 return `<div class="controls"><label>Vehicle<select id="vehicle">${Object.entries(vehicles).map(([k,v])=>'<option value="'+k+'" '+(state.vehicle===k?'selected':'')+'>'+v.name+'</option>').join('')}</select></label>
 <label>Fee / item ($)<input type="number" id="fee" min="0" max="100" value="${state.fee}"></label></div>`
}
function cards(){
 const visible=state.items.map((d,i)=>[d,i]).filter(([d])=>{
   if(category==='free'&&(d.price||!isReady(d)))return false
   if(!['all','free'].includes(category)&&category!==d.kind)return false
   return (d.name+' '+d.kind).toLowerCase().includes(query.trim().toLowerCase())
 })
 $('found').textContent=visible.length+' matching '+(visible.length===1?'listing':'listings')
 $('cards').innerHTML=visible.map(([d,i])=>{
   const assignment=plan.matches.find(m=>m.item.id===d.id)
   return `<article class="stock ${d.available?'':'paused'}">
    <button data-action="edit" data-index="${i}" class="open"><span class="sr-only">Edit </span>${picture(d)}
    <span class="tag">${d.available?d.price?cash(d.price):'Free':'On hold'}</span>
    <span class="description"><b>${clean(d.name)}</b><span class="dim" aria-hidden="true" style="--w:${Math.max(45,Math.min(100,Math.round(d.width/1.6)))}%"><i></i><b>${Number(d.width)} cm</b><i></i></span><small>${px(d)} · ${d.weight} kg</small>
    ${d.pickup?`<small class="pickupNote">${d.pickup.missed?'Missed':d.pickup.collected?'Collected':'Pickup'} ${d.pickup.start}&ndash;${d.pickup.end}${d.pickup.backupStart?`<br>Backup ${d.pickup.backupStart}&ndash;${d.pickup.backupEnd}`:''}</small>`:''}</span></button>
    <div class="itemFoot"><span>${assignment?'→ '+clean(assignment.home.name):!d.available?'Unavailable':isReady(d)?'Available':d.pickup?.missed?'Pickup missed':'Awaiting pickup'}</span>
     ${buttons('toggle',i,d.available?'Hold':'Restore','subtle',clean(d.name))}</div>
    ${d.pickup&&!d.pickup.collected?(d.pickup.missed?buttons('edit',i,'Reschedule','rebook',clean(d.name)):buttons('missPickup',i,'Mark pickup missed','rebook',clean(d.name))):''}
   </article>`
 }).join('')||'<p class="empty">No matching listings. Try another filter or add a piece.</p>'
}
function inventory(){
 $('workspace').innerHTML=`<div class="layout"><div><div class="filters"><div id="chips" role="group" aria-label="Filter furniture">${['all','free',...categories].map(k=>'<button data-filter="'+k+'" aria-pressed="'+(category===k)+'">'+(k==='all'?'All '+state.items.length:k==='free'?'Free':k==='shelf'?'Shelves':cap(k)+'s')+'</button>').join('')}</div>
 <input id="search" type="search" aria-label="Search furniture" placeholder="Search furniture" value="${clean(query)}"></div><div id="cards"></div><span id="found" class="sr-only" role="status"></span></div>
 <aside class="panel"><div class="row"><h2>Who gets what</h2>${nextTab('households','View all')}</div>
 ${state.homes.map((h,i)=>household(h,i,false)).join('')}
 ${settings()}${nextTab('delivery','View delivery plan')}</aside></div>`
 $('search').oninput=e=>{query=e.target.value;cards()}
 cards()
}
function households(){
 $('workspace').innerHTML=`<div class="requestGrid">${state.homes.map((h,i)=>household(h,i,true)).join('')}</div>
 <div class="strip">${settings()}<span>Prices include delivery. Each item has its own space limit.</span>${nextTab('delivery','Plan deliveries')}</div>`
}
function delivery(){
 const t=trips[trip],v=vehicles[state.vehicle]
 const total=trips.reduce((n,t)=>n+t.blocks,0)
 const solo=plan.matches.reduce((n,{home:h})=>n+2*(Math.abs(h.x)+Math.abs(h.y)),0)
 const homes=new Map(state.homes.map(h=>[h.id,h]))
 $('workspace').innerHTML=`<div class="layout dispatch"><div class="map">
 <div class="row"><div id="runs">${trips.map((a,i)=>'<button aria-pressed="'+(i===trip)+'" data-action="trip" data-index="'+i+'">Trip '+(i+1)+'</button>').join('')||'No stops'}</div>
 <small>${total} blocks shared · ${solo} one item at a time</small></div>
 ${streetMap(state.homes,trips,trip)}
 <p>Illustrative street grid · All pickups start at the depot. One block is one grid segment.</p></div>
 <aside class="panel"><h2>Delivery manifest</h2>${settings()}
 <p class="limits">Load space · ${v.box.join(' × ')} cm</p>
 ${t?`<div class="row"><b>Payload</b>${t.weight} / ${v.weight} kg</div>${bar(t.weight,v.weight)}
 <div class="row"><b>Volume</b>${t.litres.toLocaleString('en-US')} / ${v.litres.toLocaleString('en-US')} L</div>${bar(t.litres,v.litres)}
 <div class="runlist"><p>Leave depot · ${t.blocks} blocks round trip</p>
 ${t.order.map((id,i)=>'<div class="stop"><span>'+(i+1)+'</span><div><b>'+clean(homes.get(id).name)+'</b><p>'+t.load.filter(m=>m.home.id===id).map(m=>clean(m.item.name)).join(', ')+'</p></div></div>').join('')}
 <p>Return to depot</p></div>`:'<p>No matching cargo. Try changing the vehicle or budget.</p>'}
 <p class="limits">Weight, volume and individual dimensions checked. Verify the physical packing before loading.</p>
 ${t&&location.protocol!=='file:'?'<button class="dispatchStart" data-action="review">Review with households →</button>':''}
 ${nextTab('households','Review household needs')}</aside></div>`
}
function render(){keepFocus(draw)}
function draw(){
 plan=match(state);trips=makeTrips(plan.matches,state.vehicle)
 const requested=plan.matches.length+plan.missing.length
 const donating=plan.matches.filter(m=>!m.item.price).length
 const metrics=[['Households served',plan.served+' / '+state.homes.length],['Items matched',plan.matches.length+' / '+requested],['Donated items',donating],['Delivered cost',cash(plan.total)],['Depot trips',trips.length]]
 // Compare with the last plan, never animate the initial render or unchanged values.
 const summary=$('summaryBar')
 const previous=[...summary.querySelectorAll('strong')].map(el=>el.textContent)
 summary.innerHTML=metrics.map(([title,count],i)=>{
   const changed=previous.length>0&&previous[i]!==String(count)
   return '<div><small>'+title+'</small><strong'+(changed?' class="changed"':'')+'>'+count+'</strong></div>'
 }).join('')
 const [title,sub,cta,fn]={
   inventory:['Furniture market','Hold a piece to see which homes lose a match and how delivery costs change.','+ List a piece',inventory],
   households:['Household requests','Adjust budgets, available space and needs to see how the allocations change.','Browse furniture',households],
   delivery:['Shared deliveries','Compare the cargo bike, van and truck. Select a trip to see the load and drop-off order.','View itinerary',delivery]
 }[tab]
 $('title').textContent=title;document.title='REHOME · '+title;$('introText').textContent=sub
 $('primary').textContent=cta
 $('primary').disabled=tab==='inventory'&&state.items.length>=12||tab==='delivery'&&!trips.length
 $('undo').disabled=!history.length
 $('message').textContent=notice
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab))
 fn()
 $('vehicle').onchange=e=>save({...state,vehicle:e.target.value},'Updated the load and delivery plan.')
 $('fee').onchange=e=>{
   if(!e.target.reportValidity()||e.target.value===''){e.target.value=state.fee;return}
   save({...state,fee:e.target.valueAsNumber},'Delivery fees updated across all homes.')
 }
}
function edit(isHome,index){
 const isNew=index===-1
 const list=isHome?'homes':'items'
 const d=isNew?{name:'',kind:'desk',width:110,depth:55,height:75,price:0,weight:20,available:true}:state[list][index]
 const field=(name,label,min,max)=>`<label>${label}<input name="${name}" required type="number" min="${min}" max="${max}" value="${d[name]}"></label>`
 const time=(name,label)=>`<label>${label}<input type="time" name="${name}" value="${d.pickup?.[name]??''}"></label>`
 const modal=$('editor')
 modal.innerHTML=`<form id="entry">
 <div class="row"><div class="eyebrow">${isHome?'HOUSEHOLD REQUEST':'FURNITURE LISTING'}</div><button class="subtle" type="button" data-action="close" aria-label="Close">×</button></div>
 <h2 id="editTitle">${isNew?'List a piece':'Edit '+clean(d.name)}</h2>
 <label>Display name<input required name="name" maxlength="36" placeholder="Use a fictional name" value="${clean(d.name)}"></label>
 ${isHome?`<fieldset><legend>Requested furniture</legend>${categories.map(c=>'<label><input type="checkbox" name="needs" value="'+c+'" '+(d.needs.includes(c)?'checked':'')+'>'+cap(c)+'</label>').join('')}</fieldset>
 ${field('budget','Budget including delivery ($)',0,10000)}<p>Each item must fit these limits separately.</p>`:
 `<label>Category<select name="kind">${categories.map(c=>'<option value="'+c+'" '+(d.kind===c?'selected':'')+'>'+cap(c)+'</option>').join('')}</select></label>`}
 <div class="pair">${field('width','Width (cm)',1,400)}${field('depth','Depth (cm)',1,400)}</div>
 ${isHome?'':'<div class="pair">'+field('height','Height (cm)',1,400)+field('weight','Weight (kg)',1,1000)+'</div>'+field('price','Price ($) · 0 for donation',0,10000)}
 ${isHome?'':`<label>Donor pickup<select name="collection">
 <option value="depot">Already at depot</option>
 <option value="pending" ${d.pickup&&!d.pickup.collected?'selected':''}>Awaiting pickup</option>
 <option value="collected" ${d.pickup?.collected?'selected':''}>Collected from donor</option></select></label>
 <div id="pickupFields" hidden>
 <p>Same day, local time. A pending piece stays out of matches until collected.</p>
 <div class="pair">${time('start','Pickup from')}${time('end','Pickup until')}</div>
 <div class="pair">${time('backupStart','Backup from')}${time('backupEnd','Backup until')}</div>
 <p>Optional backup must follow the first window. Times stay in this browser.</p>
 </div>`}
 <p id="error" role="alert"></p>
 <div class="row">${!isNew&&!isHome?'<button type="button" class="subtle" data-action="remove" data-index="'+index+'">Remove listing</button>':'<span></span>'}
 <button type="submit">${isNew?'Add listing':'Save changes'}</button></div>
 </form>`
 if(!isHome){
   const mode=$('entry').elements.collection
   mode.onchange=()=>{
     $('pickupFields').hidden=mode.value==='depot'
     $('error').textContent=''
   }
   mode.onchange()
 }
 $('entry').onsubmit=e=>{
   e.preventDefault()
   const data=new FormData(e.currentTarget)
   const entry={...d,name:data.get('name').trim()}
   const numbers=['width','depth',...isHome?['budget']:['height','price','weight']]
   for(const prop of numbers)entry[prop]=Number(data.get(prop))
   if(isHome){
     entry.needs=data.getAll('needs')
     if(!entry.needs.length){$('error').textContent='Choose at least one category.';return}
   }else{
     entry.kind=data.get('kind')
     delete entry.pickup
     if(data.get('collection')!=='depot'){
       const {start,end,backupStart,backupEnd}=Object.fromEntries(data)
       if(!start||!end||start>=end){
         $('error').textContent='Enter a pickup end time later than the start.';return
       }
       entry.pickup={start,end,collected:data.get('collection')==='collected'}
       if(d.pickup?.missed&&!entry.pickup.collected&&start===d.pickup.start&&end===d.pickup.end){
         $('error').textContent='Choose a new window after a missed pickup or confirm collection.';return
       }
       if(backupStart||backupEnd){
         if(!backupStart||!backupEnd||backupStart<end||backupStart>=backupEnd){
           $('error').textContent='Enter both backup times after the first window, with the end later than the start.';return
         }
         Object.assign(entry.pickup,{backupStart,backupEnd})
       }
     }
   }
   const next=structuredClone(state)
   if(isNew){
     entry.id=randomID(16)
     next.items.push(entry)
   }else next[list][index]=entry
   try{validate(next)}catch(e){$('error').textContent=e.message;return}
   if(!isHome){query='';category='all'}
   modal.close()
   save(next,entry.name+' saved. Matches recalculated.')
 }
 modal.showModal()
}
function page(key){
 tab=key;notice='';render()
 window.scrollTo(0,0)
 // A new section replaces the page body: start the reader at its heading.
 $('title').tabIndex=-1;$('title').focus({preventScroll:true})
}
function showRun(){
 const modal=$('editor')
 modal.innerHTML='<form method="dialog"><button class="subtle">Close ×</button></form><h2 id="editTitle">Driver itinerary</h2><p>Simulation · Every trip starts and ends at the depot.</p>'
 for(const [i,t] of trips.entries()){
   const title=document.createElement('h3')
   title.textContent='Trip '+(i+1)+' · '+t.blocks+' blocks · '+t.weight+' kg · '+t.litres+' L'
   const list=document.createElement('ol')
   for(const id of t.order){
     const load=t.load.filter(m=>m.home.id===id)
     const row=document.createElement('li')
     row.textContent=load[0].home.name+' — '+load.map(m=>m.item.name+' ('+px(m.item)+')').join(', ')
     list.append(row)
   }
   modal.append(title,list)
 }
 modal.showModal()
}
$('undo').onclick=()=>{
 if(!history.length)return
 state=history.pop();persist('Previous plan restored.')
}
$('primary').onclick=()=>tab==='inventory'?edit(false,-1):tab==='households'?page('inventory'):showRun()
document.addEventListener('click',e=>{
 const btn=e.target.closest('button')
 if(!btn)return
 const {action,index,tab:key,filter}=btn.dataset
 const i=Number(index)
 if(key)return page(key)
 if(filter){
   category=filter
   document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)))
   return cards()
 }
 if(action==='home'||action==='edit')return edit(action==='home',i)
 if(action==='missPickup'){
   const next=structuredClone(state)
   const item=next.items[i]=missPickup(next.items[i])
   const p=item.pickup
   return save(next,item.name+(p.missed?' needs a new pickup time.':' moved to the backup window, '+p.start+' to '+p.end+'.'))
 }
 if(action==='trip'){trip=i;render();return}
 if(action==='close')return $('editor').close()
 if(action==='toggle'||action==='remove'){
   const next=structuredClone(state)
   let msg=next.items[i].name
   if(action==='toggle'){
     next.items[i].available=!next.items[i].available
     msg+=next.items[i].available?' restored.':' on hold.'
   }else{
     $('editor').close();next.items.splice(i,1);msg+=' removed.'
   }
   const change=match(next).matches.length-plan.matches.length
   return save(next,msg+' '+(change?Math.abs(change)+(change>0?' more':' fewer')+' matched.':'The match count is unchanged.'))
 }
 if(action==='reset'){
   category='all';query=''
   return save(sample(),'Restored the original inventory and requests.')
 }
 if(action==='review'){
   const draft=structuredClone(state)
   // Send only depot readiness, never the donor's times.
   for(const item of draft.items){
     item.available=isReady(item)
     delete item.pickup
   }
   const slot=storage+'.inventory'
   const makeID=()=>randomID(32)
   let stock=makeID()
   try{
     stock=localStorage.getItem(slot)||stock
     localStorage.setItem(slot,stock)
   }catch{}
   $('editor').innerHTML=`<h2 id="editTitle">Start a shared review?</h2>
     <p>Save this practice inventory for 24 hours. Use one coordinator link for everyone managing this stock. Each household gets a separate offer. Only approved items go on the van.</p>
     <p>Use fictional labels. Later edits in the market stay in your browser. No messages or bookings are sent.</p>
     <p role="status" id="error"></p>
     <div class="row"><button data-action="close" class="subtle">Go back</button><button id="makeRun">Save inventory</button></div>
     <button hidden id="linked">Start a linked review</button>
     <p hidden id="linkedNote">Use your edits and skip pieces reserved or delivered in other reviews of this inventory.</p>
     <button hidden class="subtle" id="practice">Start a separate simulation</button>`
   $('editor').showModal()
   const options=show=>{
     for(const id of ['linked','linkedNote','practice'])$(id).hidden=!show
   }
   $('practice').onclick=()=>{
     stock=makeID()
     try{localStorage.setItem(slot,stock)}catch{}
     options(false)
     $('error').textContent='New practice inventory. This copy is independent of earlier reviews.'
   }
   $('makeRun').onclick=$('linked').onclick=async e=>{
     const linked=e.currentTarget.id==='linked'
     const submit=$('makeRun')
     if(submit.disabled)return
     submit.disabled=true
     options(false)
     try{
       const r=await fetch('/api/runs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...draft,stock,linked})})
       const data=await r.json()
       if(r.status===409&&!linked)options(true)
       if(!r.ok)throw Error(data.error)
       location.assign('?run#'+data.key)
     }catch(err){
       $('error').textContent=err.message
       submit.disabled=false
     }
   }
   return
 }
 if(action==='logic'){
   $('editor').innerHTML=`<form method="dialog"><button class="subtle">Close ×</button></form>
    <h2 id="editTitle">How we match</h2>
    <p>Offer up to 12 pieces. Each home can request one desk, chair, shelf and lamp. A piece must be available, fit the space and vehicle, and leave the full household bill within budget. The fee applies to each item, even donations.</p>
    <p>We improve the smallest share of requests met first, then the next smallest. A tie goes to the plan serving more requests, then the cheaper one.</p>
    <p>For that allocation, we group loads to minimize trips, then blocks travelled. The route assumes a street grid with no delays or road closures. Load figures are estimates.</p>
    <p>This planner uses sample data and saves edits to this browser. It does not reserve the desks in the separate exchange or send any messages.</p>`
   $('editor').showModal()
 }
})
render()
