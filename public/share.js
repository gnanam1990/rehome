import {roomView} from './rooms.js'

const $=id=>document.getElementById(id)
const key=location.hash.slice(1)
export const shared=key.length>0
export const address=token=>location.origin+location.pathname+'#'+token
export async function request(data,create=false){
 const r=await fetch(create?'/api/new':'/api/plan',{
   method:data?'POST':'GET',cache:'no-store',credentials:'same-origin',
   headers:{'content-type':'application/json',...create?{}:{authorization:'Bearer '+key}},
   body:data?JSON.stringify(data):undefined
 })
 const value=await r.json()
 if(!r.ok)throw Object.assign(Error(value.error),{status:r.status})
 return value
}

export async function copyLink(token){
 const url=address(token)
 try{await navigator.clipboard.writeText(url);$('live').textContent='Private link copied. Share it only with the intended recipient.'}
 catch{window.prompt('Copy this private link',url)}
}

export function connect(apply){
 let rev=-1,busy=false,ended=false
 function display(s){
   if(s.rev<=rev)return
   apply(s)
   rev=s.rev
 }
 async function refresh(msg){
   if(busy||ended)return
   busy=true
   try{
     display(await request(msg))
     $('connect').textContent='Shared plan'
   }catch(e){
     $('live').textContent=e.message
     if(e.status===404||e.status===401){
       ended=true
       $('intro').hidden=$('scene').hidden=$('action').hidden=true
       $('connect').textContent='Link closed'
     }else if(e.status===409){
       $('connect').textContent='Plan updated · Review again'
       try{display(await request())}catch{}
     }else $('connect').textContent='Reconnecting…'
   }finally{busy=false}
 }
 window.addEventListener('hashchange',()=>location.reload())
 // Keep user actions available even while a periodic read is pending.
 async function submit(action,data={}){
   if(ended)return
   const v=rev
   while(busy)await new Promise(resolve=>setTimeout(resolve,50))
   if(v!==rev){$('live').textContent='The plan changed. Review it and try again.';return}
   await refresh({...data,action,rev:v})
 }
 refresh()
 setInterval(()=>{if(!document.hidden)refresh()},2400)
 window.addEventListener('focus',()=>refresh())
 return submit
}

export function householdView(submit){
 $('steps').hidden=$('switch').hidden=$('method').hidden=true
 $('houses').className='single'
 $('houses').innerHTML='<article class="house"><div class="meta"></div><canvas></canvas><div class="caption"></div></article>'
 const box=$('houses').firstChild
 let view
 $('action').className='response'
 const name=d=>d?d.name+' desk · '+d.width+' × '+d.depth+' cm':'No desk'
 return s=>{
   $('headline').textContent=s.name+' household'
   $('summary').textContent='Private invitation · Only your part of this furniture exchange is shown.'
   $('live').textContent=''
   const titles={waiting:'Would this work for you?',declined:'You declined',accepted:'You agreed',inactive:'This proposal has changed',delivered:'Delivery recorded'}
   const notes={
     waiting:'Your desk stays with you until its replacement arrives. You can decline.',
     accepted:s.phase==='pending'?'Waiting for the other households.':'The delivery plan is ready.',
     declined:'Your setup stays the same. No new approval is needed.',
     inactive:'Previous approvals no longer apply. Ask the organizer for a new link.',
     delivered:'The organizer has recorded your stop as complete.'
   }
   const slot=['Maple','Birch','Willow'].indexOf(s.name)
   box.hidden=!s.incoming
   if(s.incoming){
     if(!view)try{view=roomView(box.querySelector('canvas'),slot)}catch{box.querySelector('canvas').hidden=true}
     box.querySelector('.meta').textContent='Your space · '+[140,120,100][slot]+' × '+[65,60,60][slot]+' cm'
     box.querySelector('.caption').textContent=(s.status==='delivered'?'Received: ':'Receive: ')+name(s.incoming)
     view?.show(s.incoming)
   }
   const controls=$('action')
   controls.innerHTML='<div><div class="eyebrow">YOUR RESPONSE</div><h2></h2><p></p><p></p></div>'
   controls.querySelector('h2').textContent=titles[s.status]
   const [first,second]=controls.querySelectorAll('p')
   first.textContent=s.outgoing?'Pass on: '+name(s.outgoing):s.incoming?'No desk to pass on.':''
   second.textContent=s.status==='waiting'&&!s.outgoing?'You can accept or decline this desk.':notes[s.status]
   if(s.status==='accepted'&&['pending','ready'].includes(s.phase)){
     const withdraw=document.createElement('button')
     withdraw.textContent='Withdraw agreement'
     withdraw.onclick=()=>submit('withdraw')
     controls.append(withdraw)
   }
   if(s.status==='waiting'){
     const group=document.createElement('div')
     group.className='buttons'
     for(const [label,action] of [['Accept offer','yes'],['Decline','no']]){
       const b=document.createElement('button')
       b.textContent=label
       b.className=action==='no'?'alt':'primary'
       b.onclick=()=>submit(action)
       group.append(b)
     }
     controls.append(group)
   }
 }
}
