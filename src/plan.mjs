import {suggest} from './suggest.mjs'
import {solve} from './solver.mjs'
export const homes=[
 {id:'A',name:'Maple',width:140,depth:65,current:'M'},
 {id:'B',name:'Birch',width:120,depth:60,current:'S'},
 {id:'C',name:'Willow',width:100,depth:60,current:null}
]
export const initial=()=>({rev:0,width:140,depth:60,phase:'draft',locked:[],approved:[],stops:0})
function inventory(s){
 return [{id:'L',name:'Walnut',width:s.width,depth:s.depth},
   {id:'M',name:'Oak',width:120,depth:60},
   {id:'S',name:'Pine',width:100,depth:55}]
}
export function snapshot(s){
 const items=inventory(s)
 const plan=solve(homes,items,s.locked)
 const route=[]
 let cargo='L'
 let from='Donor'
 while(cargo!==null){
   const idx=plan.allocation.indexOf(cargo)
   if(idx<0)break
   const home=homes[idx]
   route.push({from,to:home.id,item:cargo})
   cargo=home.current
   from=home.id
 }
 const actual=homes.map(h=>h.current)
 for(const stop of route.slice(0,s.stops))actual[homes.findIndex(h=>h.id===stop.to)]=stop.item
 const suggestion=route.length?null:suggest(homes,[items[1],items[2],items[0]],s.locked)
 return {...s,items,homes,plan,route,actual,suggestion}
}
export function transition(s,msg){
 if(msg?.rev!==s.rev)throw Error('Plan changed. Please review the latest version.')
 const next={...s,rev:s.rev+1}
 const {action,home,width,depth}=msg
 const {route}=snapshot(s)
 if(action==='reset'&&s.phase!=='delivering')return {...initial(),rev:next.rev}
 if(action==='offer'&&s.phase==='draft'){
   if(![width,depth].every(n=>Number.isInteger(n)&&n>=30&&n<=250))throw Error('Use whole centimetres from 30 to 250.')
   return {...next,width,depth}
 }
 if(action==='request'&&s.phase==='draft'&&route.length)return {...next,phase:'pending'}
 if(action==='withdraw'&&['pending','ready'].includes(s.phase)&&s.approved.includes(home)){
   return {...next,phase:'draft',locked:[...s.locked,home],approved:[]}
 }
 if(s.phase==='pending'&&route.some(t=>t.to===home)&&!s.approved.includes(home)){
   if(action==='no')return {...next,phase:'draft',locked:[...s.locked,home],approved:[]}
   if(action==='yes'){
     const approved=[...s.approved,home]
     return {...next,approved,phase:approved.length===route.length?'ready':'pending'}
   }
 }
 if(action==='deliver'&&['ready','delivering'].includes(s.phase)){
   const stops=s.stops+1
   return {...next,stops,phase:stops===route.length?'complete':'delivering'}
 }
 throw Error('Action unavailable for the current plan.')
}
