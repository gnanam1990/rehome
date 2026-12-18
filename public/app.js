import {shared,connect,copyLink,request,address,householdView} from './share.js'
import {initial,transition,snapshot} from '../src/plan.mjs'
import {roomView} from './rooms.js'
import {keepFocus} from './focus.js'
const $=id=>document.getElementById(id)
let state=initial(), preview=true, remote=null, submit, showHousehold
const nodes=[]
function mount(){
for(let i=0;i<3;i++){
 const el=document.createElement('article')
 el.className='house'
 el.innerHTML='<div class="meta"></div><canvas aria-label="Room illustration. Drag horizontally to rotate."></canvas><div class="caption"></div>'
 $('houses').append(el)
 let view
 try{view=roomView(el.querySelector('canvas'),i)}catch{
  el.querySelector('canvas').hidden=true
  document.querySelector('.intro .sheet').hidden=true
  $('live').textContent='3D preview unavailable. The measurements below still work.'
 }
 nodes.push({meta:el.firstChild,caption:el.lastChild,view})
}
}
function button(node,label,handler,kind='',disabled=false){
 const btn=document.createElement('button')
 btn.textContent=label;btn.onclick=handler;btn.className=kind;btn.disabled=disabled
 node.append(btn)
 return btn
}
function act(action,data={}){
 if(shared)return submit(action,data)
 try{
   state=transition(state,{rev:state.rev,action,...data})
   preview=['draft','pending'].includes(state.phase)
   render()
 }catch(e){$('live').textContent=e.message}
}
const measure=d=>d.width+' × '+d.depth+' cm'
// A measured-drawing line: the desk's width drawn against the width of the space it goes into.
// The label sits on its own row, so only the drawn line is scaled to the desk-to-space ratio.
const dim=(label,pct,cls)=>'<span class="dim '+cls+'" style="--w:'+pct+'%"><b>'+label+'</b><span class="rule"><i></i><i></i></span></span>'
function render(){keepFocus(draw)}
function draw(){
 const s=remote||snapshot(state),{phase,plan,route,actual}=s
 const draft=phase==='draft',pending=phase==='pending',done=phase==='complete'
 const byId=id=>s.items.find(item=>item.id===id)
 const house=id=>s.homes.find(h=>h.id===id)?.name||'Donor'
 const k=route.length
 if(!shared)$('reset').disabled=phase==='delivering'
 if(!shared)$('connect').disabled=!draft
 $('live').textContent=s.locked.length?'Opted out: '+s.locked.map(house).join(', ')+'. Their desks stay put.':''
 $('steps').querySelectorAll('span').forEach((a,i)=>{const on=i===(draft?0:pending?1:2);a.classList.toggle('active',on);on?a.setAttribute('aria-current','step'):a.removeAttribute('aria-current')})
 $('headline').textContent=done?'Three homes, three desks.':pending?'Everyone gets a say.':!draft?'Follow the handoffs.':!k?'No match this time.':k===3?'One desk, three homes.':k===2?'One swap, two homes.':'A direct match.'
 $('summary').textContent=done?'One additional home now has a desk. All three desks fit their assigned spaces.':
   pending?'Simulate each household’s answer. A decline protects their setup and triggers a new match.':
   !draft?'Follow the van one stop at a time. Each household receives its desk before giving up the old one.':
   !k?'No extra home can be served with this offer. Change the size or reset the demo.':
   k===1?'The donated desk fits Willow’s space.':k===3?
   'Willow needs a smaller desk. Two swaps let all three homes keep a desk.':
   'One household can take the donation and pass its desk to Willow.'
 for(const [id,on] of [['now',!preview],['proposed',preview]]){
   $(id).classList.toggle('chosen',on)
   $(id).setAttribute('aria-pressed',String(on))
 }
 $('switch').classList.toggle('preview',preview)
 $('proposed').textContent=done?'Delivered':'Proposed'
 $('now').textContent=done?'Before':'Current'
 s.homes.forEach((h,i)=>{
   const {meta,view,caption}=nodes[i]
   const step=route.findIndex(t=>t.to===h.id)
   const shown=preview?plan.allocation[i]:done?h.current:actual[i]
   const item=byId(shown),old=byId(h.current)
   const agreed=s.approved.includes(h.id)
   const status=s.locked.includes(h.id)?'Opted out':step<0?'Unchanged':
    step<s.stops?'Delivered':agreed?'Agreed':pending?'Waiting':'Stop 0'+(step+1)
   meta.innerHTML='<strong>'+h.name+'</strong><span class="badge">'+status+'</span>'
   view?.show(item)
   const pct=item?Math.max(30,Math.min(100,Math.round(100*item.width/h.width))):0
   caption.innerHTML='<div class="row"><b>'+(item?item.name+' desk':'Needs a desk')+'</b>'+(item?'':'<small>Open space</small>')+'</div>'+
    '<div class="fit">'+(item?dim('Desk '+measure(item),pct,'item'):'')+dim('Space '+measure(h),100,'space')+'</div>'
   const detail=document.createElement('p')
   detail.textContent=preview&&step>=0?'From '+house(route[step].from)+(old?' · Pass on '+old.name:' · First desk'):item?'Width left: '+(h.width-item.width)+' cm':'Waiting for a suitable donation'
   caption.append(detail)
   if(pending&&step>=0&&!agreed&&preview){
     const choices=document.createElement('div');choices.className='buttons'
     if(shared)button(choices,'Copy '+h.name+' link',()=>copyLink(s.invites[h.id]))
     else for(const [label,cmd] of [['Accept','yes'],['Decline','no']]){
       button(choices,label,()=>act(cmd,{home:h.id}),cmd==='no'?'alt':'').setAttribute('aria-label',label+' for '+h.name)
     }
     caption.append(choices)
   }
 })
 if(shared&&pending)$('summary').textContent='Send each private link to its household. Any decline cancels the current proposal.'
 const box=$('action')
 function describe(over,title,body){
    box.innerHTML='<div><div class="eyebrow">'+over+'</div><h2>'+title+'</h2><p>'+body+'</p></div>'
 }
 if(draft){
   describe('DONATION OFFER','Walnut desk',k?'2 → 3 homes with desks · '+plan.swaps+' swaps · '+k+' stops':'2 of 3 homes with desks · No exchanges')
   if(!k&&s.suggestion){
     const hint=document.createElement('p')
     hint.textContent='Look for a different desk up to '+measure(s.suggestion)+'.'
     box.firstChild.append(hint)
   }
   const fields=document.createElement('div')
   fields.className='measure'
   for(const [key,label] of [['width','Width'],['depth','Depth']]){
     const holder=document.createElement('label')
     holder.textContent=label+' (cm)'
     const field=document.createElement('input')
     field.type='number'; field.id=key;field.min=30;field.max=250;field.value=s[key];field.required=true
     const update=()=>{
       const width=$('width').valueAsNumber,depth=$('depth').valueAsNumber
       if(!$('width').reportValidity()||!$('depth').reportValidity())return
       if(width!==state.width||depth!==state.depth)act('offer',{width,depth})
     }
     field.onkeydown=e=>{if(e.key==='Enter')update()}
     field.oninput=()=>{if(!shared)$('connect').disabled=true;btn.textContent='Update match →';btn.disabled=false;btn.onclick=update}
     holder.append(field);fields.append(holder)
   }
   box.append(fields)
   const btn=button(box,k?'Review handoffs →':s.suggestion?'Try suggested size →':'No available match',()=>k?act('request'):act('offer',s.suggestion),'primary',!k&&!s.suggestion)
 }else if(pending){
   describe('SIMULATED CONSENT',s.approved.length+' of '+k+' agreed','No desks move until every affected household agrees.')
   if(!preview)button(box,'View proposal',()=>{preview=true;render()},'subtle',preview)
 }else if(done){
   describe('DELIVERY COMPLETE','One more workspace',route.map(t=>house(t.from)).concat('Willow').join(' → '))
   if(!shared)button(box,'Try another donation',()=>act('reset'),'primary')
 }else{
   const stop=route[s.stops]
   const pickup=byId(s.homes.find(h=>h.id===stop.to).current)
   describe('VAN · STOP '+(s.stops+1)+' OF '+k,house(stop.from)+' → '+house(stop.to),'Deliver '+byId(stop.item).name+(pickup?' and collect '+pickup.name:' to complete the route')+'.')
   button(box,'Confirm delivery →',()=>act('deliver'),'primary')
 }
}
$('reset').onclick=()=>act('reset')
$('now').onclick=()=>{preview=false;render()}
$('proposed').onclick=()=>{preview=true;render()}
$('method').onclick=()=>$('explain').showModal()

if(shared){
 document.querySelector('.market-link').hidden=true
 $('intro').hidden=$('scene').hidden=$('action').hidden=true
 $('reset').textContent='Exit plan'
 $('reset').setAttribute('aria-label','Exit plan')
 $('reset').onclick=()=>location.assign(location.pathname)
 $('connect').hidden=false
 $('connect').disabled=true
 $('connect').textContent='Opening…'
 $('info').textContent='Private demo link · Expires in 7 days · No transport bookings'
 submit=connect(s=>{
   $('intro').hidden=$('scene').hidden=$('action').hidden=false
   if(s.role==='owner'){
     if(!nodes.length)mount()
     state=remote=s
     preview=['draft','pending'].includes(s.phase)
     render()
     $('info').textContent='Keep this organizer URL private · Save it to reopen the plan'
   }else{
     showHousehold??=householdView(submit)
     showHousehold(s)
   }
 })
}else{
 mount()
 render()
 if(location.protocol!=='file:'){
   $('connect').hidden=false
   $('connect').onclick=async()=>{
     $('connect').disabled=true
     try{
       const {key}=await request({width:state.width,depth:state.depth},true)
       location.replace(address(key))
       location.reload()
     }catch{
       $('connect').disabled=false
       $('live').textContent='Shared plans need a running REHOME server. You can still try the simulation.'
     }
   }
 }
}
