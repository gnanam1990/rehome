import test from 'node:test'
import assert from 'node:assert/strict'
import {match, makeTrips, sample, vehicles} from '../src/market.mjs'
import {shortestLoop} from '../src/route.mjs'

const desk=(id,price=0,weight=20)=>({id,name:id,kind:'desk',width:100,depth:50,height:70,weight,price,available:true})
const home=(id,budget=100,needs=['desk'])=>({id,name:id,budget,needs,width:100,depth:50,x:2,y:1})
const plan=(homes,items,extra={})=>({homes,items,vehicle:'van',fee:0,...extra})

test('the grid route includes the depot return and is stable on ties',()=>{
 const stops=[{id:'Z',x:2,y:0},{id:'A',x:1,y:0}]
 assert.deepEqual(shortestLoop(stops),{order:['A','Z'],blocks:4})
 assert.deepEqual(shortestLoop([]),{order:[],blocks:0})
 assert.throws(()=>shortestLoop([...stops,...stops]))
 assert.throws(()=>shortestLoop([{id:'X',x:101,y:1}]))
 assert.throws(()=>shortestLoop([{id:' ',x:1,y:1}]))
})
test('an exact delivered budget is allowed, a dollar short is not',()=>{
 const offer=desk('O',20)
 assert.equal(match(plan([home('A',25)],[offer],{fee:5})).total,25)
 assert.equal(match(plan([home('A',24)],[offer],{fee:5})).matches.length,0)
})
test('scarce desks go to the only household without another option',()=>{
 const households=[home('A',100,['desk','lamp']),home('B')]
 const s=plan(households,[desk('X'),{...desk('Y'),kind:'lamp'}])
 const copy=structuredClone(s)
 const result=match(s)
 assert.equal(result.matches.find(m=>m.item.id==='X').home.id,'B')
 assert.equal(result.served,2)
 assert.deepEqual(s,copy)
})
test('stay within a shared household budget and prefer the cheaper equally fair assignment',()=>{
 const s=plan([home('A',40,['desk','shelf'])],[desk('A',33),desk('B',25),{...desk('C',20),kind:'shelf'}])
 const r=match(s)
 assert.equal(r.matches.length,1)
 assert.equal(r.total,20)
})
test('explain unavailable, size, load, and budget issues separately',()=>{
 for(const [d,why] of [[{available:false},'stock'],[{width:101},'space'],[{depth:51},'space'],[{weight:499},'van'],[{price:101},'budget']]){
   const r=match(plan([home('A')],[{...desk('D'),...d}]))
   assert.equal(r.missing[0].reason,why)
 }
})
test('reject invalid inputs and duplicate identifiers',()=>{
 for(const s of [plan([home('A'),home('A')],[]),plan([home('A')],[desk('D'),desk('D')]),plan([home('A',-1)],[]),plan([home('A')],[desk('O',Infinity)]),plan([home('A')],[],{fee:1.1}),plan([home('A',8,['desk','desk'])],[]),plan([],[],{vehicle:'toString'})])assert.throws(()=>match(s))
})
test('two items that exceed a van together travel separately',()=>{
 const {matches}=match(plan([home('A'),home('B')],[desk('X',0,180),desk('Y',0,180)]))
 assert.equal(matches.length,2)
 const trips=makeTrips(matches,'van')
 assert.equal(trips.length,2)
 assert.equal(trips.reduce((a,b)=>a+b.blocks,0),12)
 assert.deepEqual(makeTrips([],'van'),[])
})
test('sample inventory never duplicates items and trips respect payload and volume',()=>{
 for(const vehicle of Object.keys(vehicles)){
   const s={...sample(),vehicle},result=match(s)
   const trips=makeTrips(result.matches,vehicle)
   const ids=trips.flatMap(t=>t.load.map(m=>m.item.id))
   assert.equal(ids.length,result.matches.length)
   assert.equal(new Set(ids).size,ids.length)
   for(const t of trips){
     assert.ok(t.weight<=vehicles[vehicle].weight)
     assert.ok(t.litres<=vehicles[vehicle].litres)
     assert.equal(t.order.length,new Set(t.load.map(m=>m.home.id)).size)
   }
 }
})

test('Oak Park baseline has 9 one-item deliveries, two grouped trips or one truck',()=>{
 const s=sample()
 const r=match(s)
 assert.equal(r.total,134)
 assert.equal(r.served,4)
 assert.equal(r.matches.length,9)
 const direct=r.matches.reduce((a,{home:h})=>a+2*(Math.abs(h.x)+Math.abs(h.y)),0)
 assert.equal(direct,90)
 for(const [id,n,blocks] of [['van',2,32],['truck',1,28]]){
   const trips=makeTrips(r.matches,id)
   assert.equal(trips.length,n)
   assert.equal(trips.reduce((a,t)=>a+t.blocks,0),blocks)
 }
 assert.equal(match({...s,vehicle:'bike'}).matches.length,6)
})
test('the full board can assign all twelve items and never exceed delivered budgets',()=>{
 const s=sample()
 for(const h of s.homes)Object.assign(h,{needs:['desk','chair','lamp','shelf'],budget:500,width:200,depth:100})
 s.items.push(...[0,1,3].map(i=>({...s.items[i],id:'X'+i})))
 const result=match(s)
 assert.equal(result.matches.length,12)
 assert.equal(makeTrips(result.matches,s.vehicle).length,3)
 for(const h of s.homes){
   const row=result.matches.filter(m=>m.home.id===h.id)
   assert.equal(row.length,3)
   assert.equal(new Set(row.map(m=>m.item.kind)).size,3)
   assert.ok(row.reduce((n,m)=>n+m.item.price+s.fee,0)<=h.budget)
 }
})
