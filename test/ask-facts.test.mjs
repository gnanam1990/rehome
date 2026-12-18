import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sample,match,makeTrips} from '../src/market.mjs'
import {receipt} from '../src/receipt.mjs'
import {askFacts,factsDigest,findHomesForItem,getMatches,getTrips,compareVehicles,getReceipt} from '../src/openui/facts.mjs'

const at=v=>({...sample(),vehicle:v})

test('getMatches returns the same pairs, gaps and cost as the market solver',()=>{
 for(const v of ['bike','van','truck']){
   const plan=match(at(v)),facts=getMatches(sample(),v)
   assert.deepEqual(facts.matches,plan.matches.map(m=>({homeId:m.home.id,itemId:m.item.id})))
   assert.deepEqual(facts.missing,plan.missing.map(m=>({id:m.home.id+':'+m.kind,homeId:m.home.id,kind:m.kind,reason:m.reason})))
   assert.equal(facts.total,plan.total)
   assert.equal(facts.served,plan.served)
 }
})

test('getTrips returns the delivery planner trips with stable ids',()=>{
 const expected=makeTrips(match(at('van')).matches,'van')
 const trips=getTrips(sample(),'van')
 assert.deepEqual(trips.map(t=>t.id),['van-1','van-2'])
 assert.deepEqual(trips.map(t=>t.order),expected.map(t=>t.order))
 assert.deepEqual(trips.map(t=>t.blocks),expected.map(t=>t.blocks))
 assert.deepEqual(trips.map(t=>t.weight),expected.map(t=>t.weight))
 assert.deepEqual(trips[0].load,expected[0].load.map(m=>({homeId:m.home.id,itemId:m.item.id})))
})

test('compareVehicles matches the market summary for each vehicle',()=>{
 const rows=compareVehicles(sample())
 assert.deepEqual(rows.map(r=>r.id),['bike','van','truck'])
 const bike=rows[0]
 assert.deepEqual({served:bike.served,matched:bike.matched,requested:bike.requested,trips:bike.trips,blocks:bike.blocks,total:bike.total},
  {served:4,matched:6,requested:9,trips:3,blocks:46,total:42})
 const van=rows[1]
 assert.deepEqual({matched:van.matched,trips:van.trips,blocks:van.blocks,total:van.total},{matched:9,trips:2,blocks:32,total:134})
})

test('findHomesForItem explains each household with the solver rules',()=>{
 const rows=findHomesForItem(sample(),'D1','van')
 assert.deepEqual(rows.map(r=>[r.homeId,r.status]),[['A','assigned'],['B','space'],['C','space'],['D','no-need']])
 const lamp=findHomesForItem(sample(),'L2','van')
 assert.deepEqual(lamp.map(r=>[r.homeId,r.status]),[['A','other'],['B','no-need'],['C','no-need'],['D','assigned']])
 assert.throws(()=>findHomesForItem(sample(),'ZZ','van'))
})

test('getReceipt uses the existing receipt builder',()=>{
 const s=sample(),plan=match(s)
 const items=plan.matches.filter(m=>m.home.id==='A').map(m=>m.item)
 const expected=receipt({name:'Maple',status:'proposed',items},s.fee)
 const r=getReceipt(s,'A','van')
 assert.equal(r.total,expected.total)
 assert.equal(r.total,58)
 assert.equal(r.delivery,12)
 assert.deepEqual(r.itemIds,['D1','C1','L1'])
})

test('askFacts bundles every vehicle and a digest that changes with the inputs',()=>{
 const f=askFacts()
 assert.equal(f.scenario,'oak-park-sample')
 assert.equal(f.vehicle,'van')
 assert.deepEqual(Object.keys(f.plans),['bike','van','truck'])
 assert.equal(f.items.length,9)
 assert.equal(f.homes.length,4)
 assert.equal(factsDigest(f),factsDigest(askFacts()))
 assert.notEqual(factsDigest(f),factsDigest(askFacts('bike')))
 assert.match(factsDigest(f),/^[0-9a-f]{8}$/)
 assert.throws(()=>askFacts('rocket'))
})

test('askFacts is computed once per vehicle and cannot be changed by a caller',()=>{
 assert.equal(askFacts('bike'),askFacts('bike'))
 assert.ok(Object.isFrozen(askFacts().plans.van.matches[0]))
 assert.throws(()=>{'use strict';askFacts().items[0].price=0})
})
