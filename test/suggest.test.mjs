import {test} from 'node:test'
import assert from 'node:assert/strict'
import {snapshot,initial} from '../src/plan.mjs'
test('suggests a replacement when a desk is too wide or deep, respecting opt-outs',()=>{
 const state={...initial(),width:150,depth:70}
 assert.deepEqual(snapshot(state).suggestion,{width:140,depth:65})
 assert.deepEqual(snapshot({...state,locked:['B']}).suggestion,{width:100,depth:60})
 assert.deepEqual(snapshot({...state,locked:['A']}).suggestion,{width:120,depth:60})
 assert.equal(snapshot({...state,locked:['C']}).suggestion,null)
 assert.equal(snapshot(initial()).suggestion,null)
})
