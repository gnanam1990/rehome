import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {runs} from '../src/dispatch.mjs'
import {sample} from '../src/market.mjs'

const stock='a'.repeat(64)
const conflict=e=>e.status===409
function pair(t,inventory=sample()){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 const store=runs(db)
 const first=store.create({...inventory,stock}).key
 const copy=structuredClone(inventory)
 copy.items.reverse()
 for(const item of copy.items)item.name='Edited '+item.name
 const second=store.create({...copy,stock,linked:true}).key
 const act=(key,action)=>store.view(key,{action,rev:store.view(key).rev})
 return {first,second,act,store,db}
}

test('a second draft rechecks the same stock at reservation, even after edits and reopening',t=>{
 const {first,second,act,store,db}=pair(t)
 const original=act(first,'reserve')
 assert.equal(original.offers.length,4)
 assert.throws(()=>runs(db).view(second,{action:'reserve',rev:0}),conflict)
 assert.equal(store.view(second).rev,0)
 assert.equal(store.view(second).phase,'draft')
 act(first,'cancel')
 const next=act(second,'reserve')
 assert.equal(next.offers.flatMap(o=>o.items).length,9)
 assert.ok(next.offers.every(o=>o.items.every(i=>i.name.startsWith('Edited '))))
 const independent=store.create({...sample(),stock:'b'.repeat(64)}).key
 assert.equal(act(independent,'reserve').offers.length,4)
})

test('withdrawal releases a piece, and later rematches respect the other review',t=>{
 const input=sample()
 input.homes=input.homes.slice(0,2)
 for(const h of input.homes){h.needs=['lamp'];h.budget=50}
 input.items=input.items.filter(i=>i.kind==='lamp')
 const {first,second,act,store}=pair(t,input)
 const [a,b]=act(first,'reserve').offers
 act(a.link,'accept')
 assert.throws(()=>act(second,'reserve'),conflict)
 act(a.link,'withdraw')
 const linked=act(second,'reserve')
 assert.equal(linked.offers.length,1)
 assert.equal(linked.offers[0].items[0].name,'Edited '+a.items[0].name)
 assert.equal(linked.excluded,1)
 assert.equal(store.view(linked.offers[0].link).excluded,undefined)
 act(b.link,'decline')
 assert.equal(store.view(first).offers.filter(o=>o.status==='pending').length,0)
})

test('cancelling a retry frees undelivered stock only',t=>{
 const {first,second,act}=pair(t)
 for(const o of act(first,'reserve').offers)act(o.link,'accept')
 const route=act(first,'dispatch')
 act(route.driver,'miss')
 for(const stop of route.stops.slice(1))act(route.driver,'confirm')
 act(first,'retry')
 assert.throws(()=>act(second,'reserve'),conflict)
 act(first,'cancel')
 const remaining=act(second,'reserve').offers.flatMap(o=>o.items.map(i=>i.name))
 assert.deepEqual(remaining.sort(),route.stops[0].items.map(i=>'Edited '+i.name).sort())
})

test('a rematch cannot take a lamp held elsewhere even when another household still needs it',t=>{
 const input=sample()
 input.items=input.items.filter(i=>i.kind==='lamp')
 for(const h of input.homes){h.needs=['lamp'];h.budget=50}
 const {first,second,act,store}=pair(t,input)
 const [a,b]=act(first,'reserve').offers
 act(a.link,'accept')
 act(b.link,'accept')
 const extra=structuredClone(input)
 extra.items.push({...extra.items[0],id:'L3',name:'New lamp'})
 const third=store.create({...extra,stock,linked:true}).key
 const [newOffer]=act(third,'reserve').offers
 assert.deepEqual(newOffer.items.map(i=>i.name),['New lamp'])
 act(newOffer.link,'decline')
 const waiting=store.view(third).offers.filter(o=>o.status==='pending')
 assert.equal(waiting.length,1)
 assert.deepEqual(waiting[0].items.map(i=>i.name),['New lamp'])
 assert.throws(()=>act(second,'reserve'),conflict)
})

test('previous stockrooms migrate and expired holds stop blocking a linked draft',t=>{
 const {first,second,act,db}=pair(t)
 act(first,'reserve')
 db.exec(`INSERT INTO stockrooms(stock,owner)
   SELECT stock,owner FROM snapshots JOIN runs USING(owner) WHERE rev=1;
   DELETE FROM snapshots WHERE owner IN (SELECT owner FROM stockrooms);`)
 const reopened=runs(db)
 assert.throws(()=>reopened.view(second,{action:'reserve',rev:0}),conflict)
 db.exec('UPDATE runs SET expires=0 WHERE rev=1')
 assert.equal(reopened.view(second,{action:'reserve',rev:0}).offers.length,4)
})
