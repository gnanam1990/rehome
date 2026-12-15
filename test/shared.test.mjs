import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createApp} from '../src/server.mjs'

test('private links, scoped votes, persistence, refreshed offers and ordered delivery',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'rehome-'))
 let base,server
 async function start(){
   server=createApp(join(dir,'plans.sqlite'))
   await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
   base='http://127.0.0.1:'+server.address().port
 }
 const stop=()=>new Promise(resolve=>server.close(resolve))
 t.after(async()=>{await stop();rmSync(dir,{recursive:true})})
 await start()
 async function api(key,data,status=200){
   const res=await fetch(base+(key?'/api/plan':'/api/new'),{
     headers:{'content-type':'application/json',...(key?{authorization:'Bearer '+key}:{})},
     method:data?'POST':'GET',body:data&&JSON.stringify(data)})
   const b=await res.json()
   assert.equal(res.status,status,b.error)
   return b
 }
 const {key}=await api(null,{width:140,depth:60},201)
 assert.match(key,/^[a-f0-9]{64}$/)
 await api('c'.repeat(64),null,404)
 let p=await api(key)
 assert.equal(p.role,'owner')
 const send=(k,action,rev,extra={},status=200)=>api(k,{rev,action,...extra},status)
 p=await send(key,'request',p.rev)
 const {A,B,C}=p.invites
 assert.ok(A&&B&&C&&A!==B)
 const a=await api(A)
 assert.equal(a.name,'Maple')
 assert.equal(a.status,'waiting')
 assert.equal(a.incoming.width,140)
 assert.equal(a.outgoing.width,120)
 for(const f of ['homes','route','allocation','invites','locked','approved','key'])assert.ok(!(f in a))
 await send(A,'yes',p.rev,{home:'B'},403)
 await send(A,'deliver',p.rev,{},403)
 await send(key,'yes',p.rev,{home:'B'},403)
 await send(key,'deliver',p.rev,{},409)
 await send(A,'yes',p.rev)
 await send(B,'yes',p.rev,{},409)
 await stop();await start()
 p=await api(key)
 assert.deepEqual(p.approved,['A'])
 await send(B,'no',p.rev)
 p=await api(key)
 assert.deepEqual(p.approved,[])
 assert.deepEqual(p.actual,['M','S',null])
 assert.deepEqual(p.locked,['B'])
 p=await send(key,'offer',p.rev,{width:95,depth:50})
 p=await send(key,'request',p.rev)
 assert.notEqual(p.invites.C,C)
 await api(C,null,404)
 assert.deepEqual(Object.keys(p.invites),['C'])
 await send(p.invites.C,'yes',p.rev)
 p=await api(key)
 assert.equal(p.phase,'ready')
 p=await send(key,'deliver',p.rev)
 assert.equal(p.phase,'complete')
 assert.equal((await api(p.invites.C)).status,'delivered')
 await send(key,'deliver',p.rev,{},409)
 await api(null,{width:401,depth:35},400)
})

test('an invite can withdraw only its own approval and only before dispatch',async()=>{
 const server=createApp(':memory:')
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try{
   const base='http://127.0.0.1:'+server.address().port
   const post=(key,data)=>fetch(base+(key?'/api/plan':'/api/new'),{method:'POST',
     headers:{'content-type':'application/json',authorization:'Bearer '+key},
     body:JSON.stringify(data)})
   const {key}=await (await post('',{width:95,depth:55})).json()
   const {invites,rev}=await (await post(key,{action:'request',rev:1})).json()
   const ok=await (await post(invites.C,{rev,action:'yes'})).json()
   assert.equal(ok.phase,'ready')
   assert.equal((await post(key,{rev:ok.rev,action:'withdraw'})).status,403)
   const result=await (await post(invites.C,{rev:ok.rev,action:'withdraw'})).json()
   assert.equal(result.status,'declined')
   assert.equal((await post(key,{rev:ok.rev,action:'deliver'})).status,409)
 }finally{await new Promise(resolve=>server.close(resolve))}
})
