import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,match,makeTrips} from '../src/market.mjs'

// Independent oracle: assign each item to one household or leave it unclaimed.
function ranks(s){
 const spent=s.homes.map(()=>0),got=s.homes.map(()=>new Set())
 let best
 function visit(i){
   if(i===s.items.length){
     const fractions=got.map((g,j)=>g.size/s.homes[j].needs.length).sort((a,b)=>a-b)
     const r=[...fractions,got.reduce((n,g)=>n+g.size,0),-spent.reduce((n,v)=>n+v,0)]
     const first=best?r.findIndex((v,k)=>v!==best[k]):-1
     if(!best||(first>=0&&r[first]>best[first]))best=r
     return
   }
   visit(i+1)
   const d=s.items[i]
   if(!d.available)return
   for(const [j,h] of s.homes.entries()){
     if(got[j].has(d.kind)||!h.needs.includes(d.kind)||d.depth>h.depth||d.width>h.width)continue
     if(spent[j]+d.price+s.fee>h.budget)continue
     spent[j]+=d.price+s.fee;got[j].add(d.kind)
     visit(i+1)
     spent[j]-=d.price+s.fee;got[j].delete(d.kind)
   }
 }
 visit(0)
 return best
}
test('independent brute force confirms fairness and cost on 80 varied plans',()=>{
 let seed=302
 const pick=n=>{seed=(seed*16807)%2147483647;return seed%n}
 for(let i=0;i<80;i++){
   const s=sample()
   s.vehicle='truck';s.fee=pick(8)
   s.homes=s.homes.slice(0,3).map(h=>({...h,budget:pick(70),needs:h.needs.slice(0,1+pick(h.needs.length))}))
   s.items=s.items.slice(0,6).map(d=>({...d,width:40+pick(103),price:pick(40),available:!!pick(5)}))
   const r=match(s)
   const profile=s.homes.map(h=>r.matches.filter(m=>m.home===h).length/h.needs.length).sort((a,b)=>a-b)
   assert.deepEqual([...profile,r.matches.length,-r.total],ranks(s))
 }
})
test('volume can require another trip even when weight is low',()=>{
 const s=sample()
 const loads=s.homes.slice(0,3).map((home,i)=>({home,item:{...s.items[0],id:String(i),weight:1}}))
 assert.equal(makeTrips(loads,'van').length,2)
 assert.equal(makeTrips(loads,'truck').length,1)
})
