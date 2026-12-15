import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createApp} from '../src/server.mjs'
import {sample} from '../src/market.mjs'
import {runs} from '../src/dispatch.mjs'
import {receipt} from '../src/receipt.mjs'

const status=code=>e=>e.status===code
function setup(t,s=sample()){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 const store=runs(db)
 const {key}=store.create(s)
 const get=(k=key)=>store.view(k)
 const act=(k,action,rev=get(k).rev)=>store.view(k,{action,rev})
 return {db,key,store,get,act}
}
test('receipt includes delivery on donations and strips private fields',()=>{
 const item={...sample().items[1],secret:'x'}
 const r=receipt({name:'Fern',status:'pending',items:[item]},4)
 assert.equal(r.total,4)
 assert.equal(r.delivery,4)
 assert.equal(r.subtotal,0)
 assert.deepEqual(Object.keys(r.items[0]).sort(),['depth','height','name','price','width'])
 assert.equal(item.secret,'x')
})
test('two coordinators cannot reserve the same stock twice, no premature dispatch',t=>{
 const {get,act,key}=setup(t)
 assert.equal(get().phase,'draft')
 assert.equal(get().driver,undefined)
 const {offers}=act(key,'reserve',0)
 assert.equal(offers.length,4)
 assert.throws(()=>act(key,'reserve',0),status(409))
 assert.throws(()=>act(key,'reserve'),status(409))
 assert.throws(()=>act(key,'dispatch'),status(409))
 assert.throws(()=>act(key,'accept'),status(403))
 const a=offers[0].link
 assert.throws(()=>act(a,'dispatch'),status(403))
 assert.throws(()=>act(a,'cancel'),status(403))
 assert.equal(get(a).role,'household')
 assert.doesNotMatch(JSON.stringify(get(a)),/budget|link|Birch table|Cedar|needs|driver|weight/)
 act(a,'accept')
 assert.throws(()=>act(a,'accept'),status(409))
 assert.equal(act(a,'withdraw').offer.status,'withdrawn')
 assert.equal(get().driver,undefined)
})
test('on decline rematch released stock, retire changed links and keep accepted offers',t=>{
 const s=sample()
 s.homes.forEach(h=>{h.budget=100;h.needs=['lamp'];h.width=100;h.depth=65})
 s.items=s.items.filter(i=>i.kind==='lamp')
 const {key,act,get}=setup(t,s)
 const [a,b]=act(key,'reserve').offers
 act(a.link,'accept')
 act(b.link,'decline')
 const next=get().offers
 assert.equal(next.length,3)
 assert.deepEqual(next.find(x=>x.link===a.link),{...a,status:'accepted'})
 const c=next.find(o=>o.status==='pending')
 assert.notEqual(c.name,b.name)
 assert.deepEqual(c.items,b.items)
 assert.throws(()=>act(b.link,'accept'),status(409))
 act(c.link,'accept')
 const plan=act(key,'dispatch')
 assert.equal(plan.stops.length,2)
 assert.ok(plan.stops.every(s=>s.name!==b.name))
 assert.throws(()=>act(c.link,'withdraw'),status(409))
})
test('unchanged agreement survives a reassignment and changed offer gets a fresh link',t=>{
 const s=sample()
 s.homes=s.homes.slice(0,2)
 s.homes[0].needs=['lamp']
 s.homes[1].needs=['lamp','chair']
 s.items=s.items.filter(d=>['C1','L1'].includes(d.id))
 const {key,act,get}=setup(t,s)
 const [a,b]=act(key,'reserve').offers
 act(a.link,'decline')
 assert.throws(()=>get(b.link),status(404))
 assert.equal(get().offers.find(o=>o.name===b.name).items.length,2)
})
test('approved load only, driver privacy, replay protection, missed and retried stop',t=>{
 const {get,key,act,db}=setup(t)
 const {offers}=act(key,'reserve')
 for(const o of offers)act(o.link,'accept')
 const {driver,stops,trips}=act(key,'dispatch')
 assert.equal(stops.length,4)
 assert.equal(trips.length,2)
 const first=get(driver)
 assert.doesNotMatch(JSON.stringify(first),/price|budget|needs|offers|link|weightLimit/)
 assert.equal(first.driver,undefined)
 assert.throws(()=>act(key,'confirm'),status(403))
 assert.throws(()=>act(driver,'cancel'),status(403))
 act(driver,'confirm')
 assert.throws(()=>act(driver,'confirm',first.rev),status(409))
 act(driver,'miss')
 assert.throws(()=>act(key,'retry'),status(409))
 act(driver,'confirm')
 act(driver,'confirm')
 assert.equal(get().delivered,3)
 assert.equal(get().missed,1)
 assert.equal(runs(db).view(key).delivered,3)
 const retry=act(key,'retry')
 assert.equal(retry.stops.length,1)
 assert.equal(retry.stops[0].name,stops[1].name)
 assert.equal(retry.delivered,3)
 assert.equal(act(driver,'confirm').delivered,4)
 assert.throws(()=>act(driver,'confirm'),status(409))
 assert.throws(()=>act(key,'retry'),status(409))
})
test('cancellation preserves completed drops, expiry rejects owner and invitations',t=>{
 const {get,key,act,db,store}=setup(t)
 const {offers}=act(key,'reserve')
 for(const o of offers)act(o.link,'accept')
 const {driver}=act(key,'dispatch')
 act(driver,'confirm')
 assert.equal(act(key,'cancel').delivered,1)
 assert.equal(get(driver).cancelled,true)
 assert.throws(()=>act(driver,'confirm'),status(409))
 db.exec('UPDATE runs SET expires=0')
 for(const link of [key,driver,offers[0].link])assert.throws(()=>get(link),status(404))
 store.create(sample())
 assert.equal(db.prepare('SELECT count(*) AS n FROM runs').get().n,1)
})
test('HTTP rejects malformed stock and never trusts client approval fields',async t=>{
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
 const {key}=await call(null,{...s,phase:'out',driver:'x'},201)
 const {offers}=await call(key,{action:'reserve',rev:0})
 await call(key,{action:'dispatch',rev:1,approved:true},409)
 await call(offers[0].link,{action:'accept',rev:1})
 assert.equal((await call(key)).offers[0].status,'accepted')
})
test('the same shared inventory cannot be opened twice even after local edits',t=>{
 const stock='d'.repeat(64)
 const {store,db,key,act}=setup(t,{...sample(),stock})
 assert.throws(()=>store.create({...sample(),stock,fee:0}),status(409))
 assert.throws(()=>store.create({...sample(),stock:'a'}),status(400))
 act(key,'reserve')
 assert.throws(()=>runs(db).view(key,{action:'reserve',rev:0}),status(409))
 db.exec('UPDATE runs SET expires=0')
 assert.ok(store.create({...sample(),stock}).key)
})

test('all households can opt out and no empty route is created',t=>{
 const {key,act,get}=setup(t)
 act(key,'reserve')
 for(let i=0;i<4;i++){
   const pending=get().offers.find(o=>o.status==='pending')
   act(pending.link,'decline')
 }
 assert.throws(()=>act(key,'dispatch'),status(409))
 assert.equal(get().driver,undefined)
})

test('existing 0.3 run remains usable until it expires',t=>{
 const {db,key,get,act}=setup(t)
 const legacy={vehicle:'Van',trips:[{blocks:1}],stops:[{name:'Oak',items:[],trip:0}]}
 db.prepare('UPDATE runs SET manifest=?').run(JSON.stringify(legacy))
 const owner=get()
 assert.ok(owner.legacy)
 assert.equal(act(owner.driver,'confirm').phase,'done')
 assert.equal(get().delivered,1)
})

test('approved offers and missed stops survive closing and reopening SQLite',async t=>{
 const {mkdtempSync,rmSync}=await import('node:fs')
 const {tmpdir}=await import('node:os')
 const {join}=await import('node:path')
 const dir=mkdtempSync(join(tmpdir(),'rehome-test-'))
 const file=join(dir,'stock.db')
 let db=new DatabaseSync(file)
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})})
 let store=runs(db)
 const {key}=store.create(sample())
 const step=(k,action)=>store.view(k,{action,rev:store.view(k).rev})
 const {offers}=step(key,'reserve')
 for(const o of offers)step(o.link,'accept')
 db.close()
 db=new DatabaseSync(file)
 store=runs(db)
 const {driver}=step(key,'dispatch')
 step(driver,'confirm')
 step(driver,'miss')
 db.close()
 db=new DatabaseSync(file)
 const resumed=runs(db).view(driver)
 assert.equal(resumed.completed,2)
 assert.equal(resumed.missed,1)
 assert.equal(resumed.delivered,1)
})
