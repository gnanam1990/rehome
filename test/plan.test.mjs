import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initial,transition,snapshot} from '../src/plan.mjs'

const act=(s,action,data={})=>transition(s,{rev:s.rev,action,...data})
test('three homes, two voluntary swaps, no early changes, one delivery at a time',()=>{
 let s=initial()
 assert.deepEqual(snapshot(s).plan.allocation,['L','M','S'])
 assert.equal(snapshot(s).plan.served,3)
 assert.equal(snapshot(s).plan.swaps,2)
 assert.deepEqual(snapshot(s).route.map(d=>d.to),['A','B','C'])
 s=act(s,'request')
 for(const home of ['A','B','C']){
   assert.deepEqual(snapshot(s).actual,['M','S',null])
   s=act(s,'yes',{home})
 }
 assert.equal(s.phase,'ready')
 assert.deepEqual(snapshot(s).actual,['M','S',null])
 s=act(s,'deliver')
 assert.deepEqual(snapshot(s).actual,['L','S',null])
 assert.throws(()=>act(s,'reset'))
 s=act(s,'deliver')
 s=act(s,'deliver')
 assert.deepEqual(snapshot(s).actual,['L','M','S'])
 assert.equal(s.phase,'complete')
 assert.throws(()=>act(s,'deliver'))
})
test('decline protects the current allocation and invalidates previous approvals',()=>{
 let s=act(initial(),'request')
 s=act(s,'yes',{home:'A'})
 s=act(s,'no',{home:'B'})
 assert.equal(s.phase,'draft')
 assert.deepEqual(s.approved,[])
 assert.deepEqual(snapshot(s).plan.allocation,['M','S',null])
 assert.throws(()=>act(s,'request'))
 s=act(s,'offer',{width:95,depth:50})
 assert.deepEqual(snapshot(s).plan.allocation,['M','S','L'])
 assert.deepEqual(snapshot(s).route.map(d=>d.to),['C'])
})
test('no room, unsafe dimensions, duplicate consent and stale edits',()=>{
 const s=initial()
 for(const width of [NaN,Infinity,'120',false,-1,1.2,401]){
  assert.throws(()=>act(s,'offer',{width,depth:60}))
 }
 assert.equal(snapshot(act(s,'offer',{width:120,depth:80})).route.length,0)
 assert.equal(snapshot(act(s,'offer',{width:141,depth:60})).route.length,0)
 const p=act(s,'request')
 assert.throws(()=>act(p,'offer',{width:100,depth:60}))
 assert.throws(()=>transition(p,{action:'yes',home:'A',rev:0}))
 assert.throws(()=>act(p,'yes',{home:'invalid'}))
 const q=act(p,'yes',{home:'A'})
 assert.throws(()=>act(q,'yes',{home:'A'}))
})

test('withdrawal is allowed until the first stop and clears every consent',()=>{
 let s=act(initial(),'request')
 for(const home of ['A','B','C'])s=act(s,'yes',{home})
 const before=act(s,'withdraw',{home:'A'})
 assert.deepEqual(before.locked,['A'])
 assert.deepEqual(before.approved,[])
 assert.equal(before.phase,'draft')
 assert.throws(()=>act(before,'deliver'))
 assert.throws(()=>act(act(s,'deliver'),'withdraw',{home:'C'}))
})
