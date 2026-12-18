import {validatePickup,isReady} from './pickup.mjs'
import {shortestLoop} from './route.mjs'

export const categories=['desk','chair','shelf','lamp']
export const vehicles={
 bike:{name:'Cargo bike',weight:45,litres:420,box:[110,70,90]},
 van:{name:'Small van',weight:300,litres:1700,box:[200,115,180]},
 truck:{name:'Box truck',weight:850,litres:6500,box:[325,200,230]}
}
export const volume=d=>Math.ceil(d.width*d.height*d.depth/1000)
export function sample(){
 const homes=[
  ['A','Maple',140,70,70,['desk','chair','lamp'],-3,2],
  ['B','Birch',120,65,52,['desk','shelf'],2,3],
  ['C','Willow',100,55,24,['desk','chair'],4,-1],
  ['D','Cedar',90,65,20,['shelf','lamp'],-2,-3]
 ].map(([id,name,width,depth,budget,needs,x,y])=>({id,name,width,depth,budget,needs,x,y}))
 const items=[
  ['D1','Walnut writing desk','desk',140,65,74,38,40],
  ['C1','Oak spindle chair','chair',48,46,85,8,0],
  ['S1','Forest bookcase','shelf',90,34,145,27,22],
  ['L1','Amber lamp','lamp',25,25,38,2,6],
  ['D2','Pine study desk','desk',100,50,74,18,0],
  ['C2','Blue dining chair','chair',50,51,86,9,12],
  ['S2','Low oak shelf','shelf',80,35,76,16,0],
  ['D3','Birch table','desk',120,60,75,21,18],
  ['L2','Moss reading lamp','lamp',26,23,44,3,0]
 ].map(([id,name,kind,width,depth,height,weight,price])=>({id,name,kind,width,depth,height,weight,price,available:true}))
 return {homes,items,vehicle:'van',fee:4}
}

function valid(value,message){if(!value)throw new TypeError(message)}
const whole=(n,lo=0,hi=10000)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi
export function validate({homes,items,vehicle,fee}){
 valid(whole(fee,0,100)&&typeof vehicle==='string'&&Object.hasOwn(vehicles,vehicle),'Check the vehicle or delivery fee.')
 for(const [list,max] of [[homes,4],[items,12]]){
   valid(Array.isArray(list)&&list.length<=max,'Too many entries.')
   const ids=new Set()
   for(const d of list){
     valid(typeof d.id==='string'&&/^[A-Za-z0-9_-]{1,36}$/.test(d.id)&&!ids.has(d.id),'Duplicate or invalid ID.')
     ids.add(d.id)
     valid(typeof d.name==='string'&&d.name.trim()&&d.name.length<=36,'Use a name of 1–36 characters.')
     valid(whole(d.width,1,400)&&whole(d.depth,1,400),'Width and depth must be 1–400 cm.')
   }
 }
 for(const h of homes){
   valid(whole(h.budget)&&whole(h.x,-5,5)&&whole(h.y,-4,4),'Invalid budget or address.')
   valid(Array.isArray(h.needs)&&new Set(h.needs).size===h.needs.length&&h.needs.every(n=>categories.includes(n)),'Check requested items.')
 }
 for(const d of items){
   if(Object.hasOwn(d,'pickup'))validatePickup(d.pickup)
   valid(whole(d.weight,1,1000)&&whole(d.height,1,400)&&whole(d.price),'Invalid weight, height or price.')
   valid(typeof d.available==='boolean'&&categories.includes(d.kind),'Invalid stock or category.')
 }
}
export function loadable(d,v){
 return d.weight<=v.weight&&volume(d)<=v.litres&&d.width<=v.box[0]&&d.depth<=v.box[1]&&d.height<=v.box[2]
}
export const fits=(d,h)=>d.width<=h.width&&d.depth<=h.depth

// A household can request one item per category. Enumerate its affordable bundles.
function bundles(h,s){
 const choices=[{mask:0,cost:0,count:0}]
 for(const kind of h.needs){
   const n=choices.length
   s.items.forEach((d,i)=>{
     if(d.kind!==kind||!isReady(d)||!fits(d,h)||!loadable(d,vehicles[s.vehicle]))return
     for(let j=0;j<n;j++){
       const b=choices[j],cost=b.cost+d.price+s.fee
       if(cost<=h.budget)choices.push({mask:b.mask|(1<<i),cost,count:b.count+1})
     }
   })
 }
 return choices
}

function reason(h,kind,s,chosen){
 let pool=s.items.filter(d=>d.available&&d.kind===kind)
 if(pool.length&&!pool.some(isReady))return 'pickup'
 pool=pool.filter(isReady)
 if(!pool.length)return 'stock'
 pool=pool.filter(d=>fits(d,h))
 if(!pool.length)return 'space'
 pool=pool.filter(d=>loadable(d,vehicles[s.vehicle]))
 if(!pool.length)return 'van'
 if(!pool.some(d=>d.price+s.fee<=h.budget-chosen.cost))return 'budget'
 return 'allocated'
}

// Max-min coverage: prefer a better fraction for the worst-served household first.
// Fractions have denominators 1..4, so twelfths represent them exactly.
// A base-five histogram (at most four households) compares profiles without rounding.
export function match(s){
 validate(s)
 const choices=s.homes.map(h=>bundles(h,s))
 const memo=new Map()
 function best(index,taken){
   if(index===s.homes.length)return {score:0,count:0,cost:0}
   const key=index*4096+taken
   if(memo.has(key))return memo.get(key)
   let winner
   const needs=s.homes[index].needs.length
   for(const option of choices[index]){
     if(taken&option.mask)continue
     const tail=best(index+1,taken|option.mask)
     const score=tail.score+(needs?5**(12-12*option.count/needs):0)
     const count=option.count+tail.count,cost=option.cost+tail.cost
     if(!winner||score<winner.score||(score===winner.score&&
         (count>winner.count||(count===winner.count&&cost<winner.cost)))){
       winner={score,count,cost,option,tail}
     }
   }
   memo.set(key,winner)
   return winner
 }
 let node=best(0,0)
 const total=node.cost, matches=[],missing=[],served=new Set()
 for(const home of s.homes){
   const {option}=node
   const needs=new Set(home.needs)
   s.items.forEach((item,j)=>{
     if((option.mask&(1<<j))===0)return
     matches.push({home,item})
     served.add(home.id)
     needs.delete(item.kind)
   })
   for(const kind of needs)missing.push({home,kind,reason:reason(home,kind,s,option)})
   node=node.tail
 }
 return {matches,missing,total,served:served.size}
}

// For the chosen matches, minimize trips, then summed distance. All cargo
// starts at one depot. This is a volume and payload model, not 3D packing.
export function makeTrips(matches,vehicle){
 valid(Object.hasOwn(vehicles,vehicle)&&Array.isArray(matches)&&matches.length<=12,'Invalid delivery plan.')
 const v=vehicles[vehicle], tours=new Map(), loads=[], memo=new Map()
 const all=(1<<matches.length)-1
 for(const {item} of matches)valid(loadable(item,v),'Oversized delivery.')
 for(let bits=1;bits<=all;bits++){
   const load=matches.filter((_,i)=>bits&(1<<i))
   const weight=load.reduce((n,m)=>n+m.item.weight,0)
   const litres=load.reduce((n,m)=>n+volume(m.item),0)
   if(weight>v.weight||litres>v.litres)continue
   const stops=new Map(load.map(m=>[m.home.id,m.home]))
   const key=[...stops.keys()].sort().join(',')
   if(!tours.has(key))tours.set(key,shortestLoop([...stops.values()]))
   const {order,blocks}=tours.get(key)
   loads[bits]={load,weight,litres,order,blocks}
 }
 function dispatch(bits){
   if(!bits)return {count:0,blocks:0}
   if(memo.has(bits))return memo.get(bits)
   const anchor=bits&-bits
   let best
   for(let mask=bits;mask;mask=(mask-1)&bits){
     if(!(mask&anchor)||!loads[mask])continue
     const trip=loads[mask],next=dispatch(bits^mask)
     const count=next.count+1,blocks=trip.blocks+next.blocks
     if(!best||count<best.count||(count===best.count&&blocks<best.blocks))best={count,blocks,trip,next}
     if(count===1)break
   }
   memo.set(bits,best)
   return best
 }
 const trips=[]
 for(let node=dispatch(all);node.count;node=node.next)trips.push(node.trip)
 return trips
}
