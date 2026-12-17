import {match,makeTrips,vehicles} from './market.mjs'
import {isReady} from './pickup.mjs'
import {failure} from './shared.mjs'

const check=(ok,message='This plan has changed. Refresh and try again.')=>{
 if(!ok)throw failure(409,message)
}
const choose=(o,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,o[k]]))

// Retain only simulation fields, even if the browser sends extra properties.
export function draft(input){
 const {homes,items,vehicle,fee}=input
 if(!match(input).matches.length)throw failure(400,'Match at least one piece.')
 return {phase:'draft',vehicle,fee,offers:[],completed:0,delivered:0,missed:0,
  homes:homes.map(h=>choose(h,'id name needs x y width depth budget')),
  // Snapshot readiness without disclosing the donor's schedule.
  items:items.map(i=>({...choose(i,'id name kind price width depth height weight'),available:isReady(i)}))}
}

// Keep accepted bundles intact. Retire a pending link if its contents change.
function rematch(s,held){
 const fixed=s.offers.filter(o=>o.status!=='pending')
 const taken=new Set(fixed.filter(o=>o.status==='accepted').flatMap(o=>o.items.map(i=>i.id)))
 const homes=s.homes.filter(h=>!fixed.some(o=>o.id===h.id))
 const items=s.items.filter(i=>!taken.has(i.id)&&!held.has(i.id))
 s.excluded=s.items.filter(i=>i.available&&held.has(i.id)).length
 const {matches}=match({...s,homes,items})
 const next=[...fixed]
 for(const home of homes){
   const pieces=matches.filter(m=>m.home.id===home.id).map(m=>m.item)
   if(!pieces.length)continue
   const prior=s.offers.find(o=>o.id===home.id)
   const same=prior&&prior.items.length===pieces.length&&prior.items.every((p,i)=>p.id===pieces[i].id)
   next.push(same?prior:{id:home.id,name:home.name,status:'pending',items:pieces,
    round:(s.losses?.length??0)+fixed.filter(o=>o.status!=='accepted').length})
 }
 s.offers=next
}

function dispatch(s,ids){
 const cargo=s.offers.filter(o=>o.status==='accepted').flatMap(o=>
  o.items.filter(i=>!ids||ids.has(i.id)).map(item=>({item,home:s.homes.find(h=>h.id===o.id)})))
 check(cargo.length,'At least one household needs to accept.')
 const trips=makeTrips(cargo,s.vehicle)
 s.trips=trips.map(t=>choose(t,'blocks weight litres'))
 s.stops=trips.flatMap((t,trip)=>t.order.map(id=>{
   const group=t.load.filter(m=>m.home.id===id)
   return {trip,...choose(group[0].home,'name x y'),items:group.map(m=>choose(m.item,'id name width depth height weight'))}
 }))
 s.phase='out'
 s.completed=0
 s.missed=0
}

export function act(s,role,action,offer,held=new Set(),itemId){
 const allowed={owner:['reserve','dispatch','retry','cancel','unavailable'],household:['accept','decline','withdraw'],driver:['confirm','miss']}
 if(!allowed[role].includes(action))throw failure(403,'Wrong role for this action.')
 check(!s.cancelled&&s.phase!=='done')
 if(action==='cancel'){
   s.cancelled=true
   for(const o of s.offers)if(s.phase==='review'&&['pending','accepted'].includes(o.status))o.status='released'
 }else if(action==='reserve'){
   check(s.phase==='draft')
   s.phase='review'
   rematch(s,held)
   check(s.offers.length,'Matching pieces are already reserved or delivered in another review. Try again after a release.')
 }else if(action==='unavailable'){
   check(s.phase==='review','Only a review can be changed. A route is already locked or not yet planned.')
   const target=s.offers.find(o=>['accepted','pending'].includes(o.status)&&o.items.some(i=>i.id===itemId))
   check(target,'Select a piece from a current offer.')
   const item=s.items.find(i=>i.id===itemId)
   item.available=false
   s.losses??=[]
   s.losses.push({id:itemId,home:target.id})
   // Only the affected acceptance is reopened. A replacement requires fresh consent.
   target.status='pending'
   rematch(s,held)
 }else if(role==='household'){
   check(s.phase==='review','The review period has closed.')
   check(offer.status===(action==='withdraw'?'accepted':'pending'))
   offer.status={accept:'accepted',decline:'declined',withdraw:'withdrawn'}[action]
   if(action!=='accept')rematch(s,held)
 }else if(action==='dispatch'){
   check(s.phase==='review'&&!s.offers.some(o=>o.status==='pending'),'Wait for every household to respond.')
   s.deliveredIds=[]
   dispatch(s)
 }else if(action==='retry'){
   check(s.phase==='missed')
   dispatch(s,new Set(s.stops.filter(t=>t.missed).flatMap(t=>t.items.map(i=>i.id))))
 }else{
   check(s.phase==='out')
   const stop=s.stops[s.completed++]
   stop.missed=action==='miss'
   if(stop.missed)s.missed++
   else{
     s.delivered++
     s.deliveredIds?.push(...stop.items.map(i=>i.id))
   }
   if(s.completed===s.stops.length)s.phase=s.missed?'missed':'done'
 }
}

export function routeView(s){
 return {vehicle:vehicles[s.vehicle].name,trips:s.trips,completed:s.completed,
   stops:s.stops.map(stop=>({...stop,items:stop.items.map(({id,...piece})=>piece)})),
   delivered:s.delivered,missed:s.missed}
}
