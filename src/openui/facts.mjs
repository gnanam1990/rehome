import {sample,match,makeTrips,vehicles,volume,fits,loadable} from '../market.mjs'
import {isReady} from '../pickup.mjs'
import {receipt} from '../receipt.mjs'

/*
 * The Ask desk's Query tools. Each one is a thin call into the existing solver, route planner and
 * receipt builder and returns plain JSON with ids. Generated screens carry only these ids; every name,
 * size, price and distance on screen is looked up here. This file has no Node imports so the browser
 * computes exactly the same facts for the offline single-file build.
 */

export const SCENARIO='oak-park-sample'
export const VEHICLE_IDS=Object.freeze(Object.keys(vehicles))

function checkVehicle(vehicle){
 if(!VEHICLE_IDS.includes(vehicle))throw new TypeError('Unknown vehicle.')
 return vehicle
}

export function getMatches(s,vehicle){
 const plan=match({...s,vehicle:checkVehicle(vehicle)})
 return {
  vehicle,
  matches:plan.matches.map(m=>({homeId:m.home.id,itemId:m.item.id})),
  missing:plan.missing.map(m=>({id:m.home.id+':'+m.kind,homeId:m.home.id,kind:m.kind,reason:m.reason})),
  total:plan.total,
  served:plan.served,
  requested:plan.matches.length+plan.missing.length
 }
}

export function getTrips(s,vehicle){
 const plan=match({...s,vehicle:checkVehicle(vehicle)})
 return makeTrips(plan.matches,vehicle).map((t,i)=>({
  id:vehicle+'-'+(i+1),
  order:t.order,
  blocks:t.blocks,
  weight:t.weight,
  litres:t.litres,
  load:t.load.map(m=>({homeId:m.home.id,itemId:m.item.id}))
 }))
}

// Why each household can or cannot take one listing, using the solver's own rules in its own order.
export function findHomesForItem(s,itemId,vehicle){
 const item=s.items.find(d=>d.id===itemId)
 if(!item)throw new TypeError('Unknown item.')
 const plan=match({...s,vehicle:checkVehicle(vehicle)})
 const gets=(h,test)=>plan.matches.some(m=>m.home.id===h.id&&test(m.item))
 return s.homes.map(h=>{
   let status='open'
   if(!h.needs.includes(item.kind))status='no-need'
   else if(gets(h,d=>d.id===item.id))status='assigned'
   else if(!item.available)status='stock'
   else if(!isReady(item))status='pickup'
   else if(!fits(item,h))status='space'
   else if(!loadable(item,vehicles[vehicle]))status='van'
   else if(item.price+s.fee>h.budget)status='budget'
   else if(gets(h,d=>d.kind===item.kind))status='other'
   else if(plan.matches.some(m=>m.item.id===item.id))status='taken'
   return {homeId:h.id,status}
 })
}

export function getReceipt(s,homeId,vehicle){
 const home=s.homes.find(h=>h.id===homeId)
 if(!home)throw new TypeError('Unknown household.')
 const plan=match({...s,vehicle:checkVehicle(vehicle)})
 const items=plan.matches.filter(m=>m.home.id===homeId).map(m=>m.item)
 const r=receipt({name:home.name,status:'proposed',items},s.fee)
 return {homeId,vehicle,itemIds:items.map(d=>d.id),subtotal:r.subtotal,delivery:r.delivery,total:r.total,budget:home.budget}
}

export function compareVehicles(s){
 return VEHICLE_IDS.map(id=>{
   const plan=getMatches(s,id),trips=getTrips(s,id)
   return {id,served:plan.served,homes:s.homes.length,matched:plan.matches.length,requested:plan.requested,
     trips:trips.length,blocks:trips.reduce((n,t)=>n+t.blocks,0),total:plan.total,unfilled:plan.missing.length}
 })
}

function deepFreeze(value){
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
   Object.freeze(value)
   for(const child of Object.values(value))deepFreeze(child)
 }
 return value
}
// The sample never changes, so the facts for each vehicle are computed once (the solver runs
// about a dozen times per call) and frozen so no caller can change what another one sees.
const cache=new Map()

/** Everything one Ask answer may show, for the fictional Oak Park sample and the chosen vehicle. */
export function askFacts(vehicle='van'){
 checkVehicle(vehicle)
 if(!cache.has(vehicle))cache.set(vehicle,deepFreeze(buildFacts(vehicle)))
 return cache.get(vehicle)
}

function buildFacts(vehicle){
 const s=sample()
 const byVehicle=fn=>Object.fromEntries(VEHICLE_IDS.map(v=>[v,fn(v)]))
 return {
  scenario:SCENARIO,
  vehicle,
  fee:s.fee,
  vehicles:VEHICLE_IDS.map(id=>({id,...vehicles[id]})),
  homes:s.homes.map(h=>({...h,needs:[...h.needs]})),
  items:s.items.map(d=>({...d,ready:isReady(d),litres:volume(d)})),
  plans:byVehicle(v=>({...getMatches(s,v),trips:getTrips(s,v)})),
  itemHomes:byVehicle(v=>Object.fromEntries(s.items.map(d=>[d.id,findHomesForItem(s,d.id,v)]))),
  receipts:byVehicle(v=>Object.fromEntries(s.homes.map(h=>[h.id,getReceipt(s,h.id,v)]))),
  compare:compareVehicles(s)
 }
}

/** A short FNV-1a digest so the browser can check it renders the same facts the server used. */
const digests=new WeakMap()
export function factsDigest(facts){
 if(!digests.has(facts))digests.set(facts,fnv(JSON.stringify(facts)))
 return digests.get(facts)
}
function fnv(text){
 let hash=0x811c9dc5
 for(const ch of text){
   hash^=ch.codePointAt(0)
   hash=Math.imul(hash,0x01000193)>>>0
 }
 return hash.toString(16).padStart(8,'0')
}
