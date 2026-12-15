import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createApp} from '../src/server.mjs'
import {sample} from '../src/market.mjs'

test('driver sees only a frozen load list, not budgets, and cannot cancel or replay a stop',async t=>{
 const server=createApp(':memory:')
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const base='http://127.0.0.1:'+server.address().port
 const call=async(key,body,status=200)=>{
   const res=await fetch(base+(key?'/api/run':'/api/runs'),{method:body?'POST':'GET',
    headers:{authorization:'Bearer '+key,'content-type':'application/json'},
    body:body&&JSON.stringify(body)})
   const r=await res.json()
   assert.equal(res.status,status,r.error)
   return r
 }
 const s=sample()
 await call(null,{...s,items:[]},400)
 await call(null,{...s,homes:[...s.homes,...s.homes]},400)
 await call(null,{...s,items:[null]},400)
 s.items[0].private='never share'
 const {key}=await call(null,s,201)
 const owner=await call(key)
 assert.equal(owner.trips.length,2)
 assert.notEqual(key,owner.driver)
 const view=await call(owner.driver)
 assert.equal(view.driver,undefined)
 assert.equal(view.role,'driver')
 assert.equal(view.stops.length,4)
 assert.doesNotMatch(JSON.stringify(view),/budget|price|never share|needs/)
 await call(key,{action:'confirm',rev:0},403)
 await call(owner.driver,{action:'cancel',rev:0},403)
 const one=await call(owner.driver,{action:'confirm',rev:0})
 assert.equal(one.completed,1)
 await call(owner.driver,{action:'confirm',rev:0},409)
 assert.equal((await call(key)).completed,1)
 const end=await call(key,{action:'cancel',rev:1})
 assert.equal(end.cancelled,true)
 assert.equal(end.completed,1)
 await call(owner.driver,{action:'confirm',rev:2},409)
 const other=await call(null,s,201)
 const run=await call(other.key)
 for(let rev=0;rev<run.stops.length;rev++)await call(run.driver,{action:'confirm',rev})
 assert.equal((await call(other.key)).completed,4)
 await call(run.driver,{action:'confirm',rev:4},409)
 await call(other.key,{action:'cancel',rev:4},409)
})

test('run expires for coordinator and driver, and cannot receive late updates',async()=>{
 const {DatabaseSync}=await import('node:sqlite')
 const {runs}=await import('../src/dispatch.mjs')
 const db=new DatabaseSync(':memory:')
 try{
   const store=runs(db)
   const {key}=store.create(sample())
   const {driver}=store.view(key)
   db.exec('UPDATE runs SET expires=0')
   assert.throws(()=>store.view(key),e=>e.status===404)
   assert.throws(()=>store.view(driver,{action:'confirm',rev:0}),e=>e.status===404)
   store.create(sample())
   assert.equal(db.prepare('SELECT count(*) AS n FROM runs').get().n,1)
 }finally{db.close()}
})
