const $=id=>document.getElementById(id)
const status={pending:'Waiting',accepted:'Accepted',withdrawn:'Withdrawn',declined:'Declined',released:'Released'}
function node(parent,tag,text,cls=''){
 const el=document.createElement(tag)
 el.className=cls
 el.textContent=text
 parent.append(el)
 return el
}
function button(parent,title,click,cls=''){
 const el=node(parent,'button',title,cls)
 el.onclick=click
 return el
}
function pair(parent,left,right,cls=''){
 const row=node(parent,'div','','row '+cls)
 node(row,'span',left)
 node(row,'strong',right)
}
export function review(run,update,copy){
 const owner=run.role==='owner',draft=run.phase==='draft'
 const active=!run.cancelled&&run.phase==='review'
 const board=$('reviews'),buttons=$('runActions')
 board.hidden=false
 board.replaceChildren()
 buttons.replaceChildren()
 const title=(heading,detail)=>{
   $('runTitle').textContent=heading
   $('instructions').textContent=detail
 }
 $('mode').textContent=owner?'Coordinator':'Household review'
 if(owner&&!run.cancelled){
   button(buttons,'Copy coordinator link',()=>copy(location.href,'Coordinator'),'subtle')
   button(buttons,'Cancel plan',()=>$('stopDialog').showModal(),'subtle')
 }
 if(draft&&!run.cancelled){
   title('Review this inventory','Save your coordinator link. Anyone who has it can manage this inventory. Share it only with trusted coordinators.')
   const card=node(board,'section','','panel reserve')
   node(card,'div','STEP 1 OF 3   ·   INVENTORY','eyebrow')
   node(card,'h2',run.stock+' available pieces for '+run.homes+' homes')
   node(card,'p','We check other reviews before reserving. Pieces already reserved or delivered in this inventory will be skipped.')
   button(card,'Reserve matches',()=>update('reserve'),'primary')
   return
 }
 const offers=owner?run.offers:[run.offer]
 if(run.cancelled)title('Plan cancelled','This plan is closed. No more deliveries will be made.')
 else if(owner){
   const accepted=offers.filter(o=>o.status==='accepted').length
   const waiting=offers.filter(o=>o.status==='pending').length
   title('Household decisions','Send each household its own link. When someone declines, we check who else can use the pieces. Accepted offers stay put.')
   if(run.excluded)node(board,'p',run.excluded+(run.excluded===1?' piece skipped':' pieces skipped')+' at last match. Reserved, delivered or reported unavailable in another review.','changed')
   for(const home of run.unfilled??[])node(board,'p',home+' has no replacement. Contact the household before continuing.','changed')
   const bar=node(board,'section','','reviewBar')
   node(bar,'h2',accepted+' accepted · '+waiting+' waiting')
   node(bar,'span',waiting?'Waiting for replies':accepted?'Ready for a driver':'No accepted pieces')
   button(bar,'Create approved route',()=>update('dispatch')).disabled=!!waiting||!accepted
 }else{
   const msg=active?{pending:'Check the sizes and total before deciding. You can withdraw until the route is created.',
     accepted:'Your pieces are reserved. You can withdraw until the route is created.',
     declined:'You declined this offer. The pieces are available for other homes.',
     withdrawn:'You withdrew. The pieces are available for other homes.'}[run.offer.status]:
     run.offer.status==='accepted'?'The route is locked. Contact your coordinator for any changes.':'Your offer is closed.'
   title('Your furniture offer',msg)
 }
 const grid=node(board,'div','',owner?'requestGrid':'oneOffer')
 for(const offer of offers){
   const card=node(grid,'section','','panel receipt')
   const header=node(card,'div','','row')
   node(header,'h2',offer.name)
   node(header,'b',status[offer.status],'badge '+offer.status)
   const list=node(card,'div','','pieces')
   for(const item of offer.items){
     const row=node(list,'div','','row')
     const name=node(row,'div','')
     node(name,'b',item.name)
     node(name,'small',[item.width,item.depth,item.height].join(' × ')+' cm')
     if(owner&&active&&['pending','accepted'].includes(offer.status)){
       const report=button(name,'Report unavailable',()=>{
         if(window.confirm('Remove '+item.name+' from this review? '+offer.name+' will need to approve any new offer. Linked reviews will skip this piece until this review expires.')){
           update('unavailable',item.id)
         }
       },'subtle reportLoss')
       report.setAttribute('aria-label','Report '+item.name+' unavailable for '+offer.name)
     }
     node(row,'b',item.price?'$'+item.price:'Donated')
   }
   pair(card,'Furniture','$'+offer.subtotal)
   pair(card,'Delivery · '+offer.items.length+(offer.items.length===1?' piece':' pieces'),'$'+offer.delivery)
   pair(card,'Total','$'+offer.total,'offerTotal')
   if(!active)continue
   const tools=node(card,'div','','actions04')
   if(owner&&['pending','accepted'].includes(offer.status)){
     if(offer.changed&&offer.status==='pending')node(card,'p','New offer after rematching. Send the current link.','changed')
     button(tools,'Copy '+offer.name+' link',()=>copy(location.origin+location.pathname+'?run#'+offer.link,offer.name))
   }else if(!owner&&offer.status==='pending'){
     button(tools,'Accept offer',()=>update('accept'),'primary')
     button(tools,'Decline',()=>update('decline'),'subtle')
   }else if(!owner&&offer.status==='accepted'){
     button(tools,'Withdraw offer',()=>update('withdraw'),'subtle')
   }
 }
}
