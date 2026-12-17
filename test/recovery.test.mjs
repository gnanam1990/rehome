import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {runs} from '../src/dispatch.mjs'
import {sample} from '../src/market.mjs'
import * as pickup from '../src/pickup.mjs'

const window={start:'09:00',end:'10:00',collected:false}
test('promote the backup once without mutating the original or releasing a hold',()=>{
 const item={id:'D2',available:false,pickup:{...window,backupStart:'13:00',backupEnd:'14:00'}}
 const before=structuredClone(item)
 const backup=pickup.missPickup(item)
 assert.deepEqual(backup,{...item,pickup:{start:'13:00',end:'14:00',collected:false}})
 const missed=pickup.missPickup(backup)
 assert.equal(missed.pickup.missed,true)
 assert.equal(pickup.isReady({...missed,available:true}),false)
 assert.throws(()=>pickup.missPickup(missed),/missed/)
 assert.throws(()=>pickup.missPickup({...item,pickup:{...window,collected:true}}),/collected/)
 assert.deepEqual(before,item)
})
test('missed windows cannot claim a collection or keep a backup',()=>{
 for(const attrs of [{missed:'true'},{missed:true,collected:true},{missed:true,backupStart:'12:00',backupEnd:'12:30'}]){
  assert.throws(()=>pickup.validatePickup({...window,...attrs}))
 }
 pickup.validatePickup({...window,missed:true})
})

function fixture(t,count=3){
 const data=sample()
 data.homes=data.homes.slice(0,2)
 for(const h of data.homes)h.needs=['lamp']
 const item=data.items.find(i=>i.kind==='lamp')
 data.items=Array.from({length:count},(_,i)=>({...item,id:'L'+i,name:'Lamp '+i,price:i}))
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 const store=runs(db)
 const stock='f'.repeat(64)
 const owner=store.create({...data,stock}).key
 const act=(key,action,itemId)=>store.view(key,{action,itemId,rev:store.view(key).rev})
 const [a,b]=act(owner,'reserve').offers
 act(a.link,'accept')
 act(b.link,'accept')
 return {db,owner,a,b,act,store,stock,data}
}
test('lost piece retires consent, locks out stale links, and protects the other approval',t=>{
 const {owner,a,b,act,store,db,stock,data}=fixture(t,4)
 const id=a.items[0].id
 assert.ok(id)
 assert.equal(store.view(a.link).offer.items[0].id,undefined)
 assert.throws(()=>act(a.link,'unavailable',id),e=>e.status===403)
 assert.throws(()=>act(owner,'unavailable','not-an-item'),e=>e.status===409)
 assert.throws(()=>store.view(owner,{action:'unavailable',itemId:id,rev:0}),e=>e.status===409)
 const changed=act(owner,'unavailable',id)
 const current=changed.offers.find(o=>o.name===a.name)
 assert.equal(current.status,'pending')
 assert.equal(current.items[0].name,'Lamp 2')
 assert.notEqual(current.link,a.link)
 assert.equal(store.view(b.link).offer.status,'accepted')
 assert.throws(()=>store.view(a.link),e=>e.status===404)
 assert.throws(()=>act(owner,'dispatch'),e=>e.status===409)
 const next=act(owner,'unavailable',current.items[0].id).offers.find(o=>o.name===a.name)
 assert.throws(()=>store.view(current.link),e=>e.status===404)
 assert.equal(runs(db).view(next.link).offer.items[0].name,'Lamp 3')
 const linked=store.create({...data,stock,linked:true}).key
 assert.throws(()=>act(linked,'reserve'),e=>e.status===409)
 act(next.link,'accept')
 const route=act(owner,'dispatch')
 assert.equal(route.stops.length,2)
 act(route.driver,'confirm')
 assert.throws(()=>act(owner,'unavailable',b.items[0].id),e=>e.status===409)
 assert.equal(store.view(owner).completed,1)
})
test('no spare leaves a visible gap and only confirmed stock on the route',t=>{
 const {owner,a,b,act,store}=fixture(t,2)
 const view=act(owner,'unavailable',a.items[0].id)
 assert.deepEqual(view.unfilled,[a.name])
 assert.throws(()=>store.view(a.link),e=>e.status===404)
 assert.equal(store.view(b.link).unfilled,undefined)
 const route=act(owner,'dispatch')
 assert.deepEqual(route.stops.map(s=>s.name),[b.name])
})

test('cancelling a review frees good stock but not a reported loss',t=>{
 const {owner,a,b,act,store,stock,data}=fixture(t,2)
 act(owner,'unavailable',a.items[0].id)
 act(owner,'cancel')
 const linked=store.create({...data,stock,linked:true}).key
 const next=act(linked,'reserve')
 assert.deepEqual(next.offers.flatMap(o=>o.items.map(i=>i.id)),[b.items[0].id])
 assert.equal(next.excluded,1)
})
