import './privateRenderer.mjs'
import {createContext,createElement as h,Fragment,useContext} from 'react'
import {createLibrary,defineComponent,useTriggerAction} from '@openuidev/react-lang'
import {ASK_ACTIONS,DESCRIPTIONS,SCREENS,VEHICLES,answerProps,noteProps,itemCardProps,matchListProps,missingReasonsProps,tripPlanProps,vehicleCompareProps,receiptCardProps} from '../../src/openui/spec.mjs'
import {picture,streetMap} from '../art.js'

/*
 * React renderers for the Ask spec (src/openui/spec.mjs). Programs carry ids only. Every component
 * looks its names and numbers up in FactsContext, which src/openui/facts.mjs computed with the
 * existing solver, route planner and receipt builder. Pictures and the street map reuse public/art.js.
 * Written without JSX so Node tests can render it as it is.
 */

export const FactsContext=createContext(null)
const useFacts=()=>useContext(FactsContext)
const cash=n=>'$'+n.toLocaleString('en-US')
const size=d=>[d.width,d.depth,d.height].filter(n=>n!=null).join(' × ')+' cm'
const cap=s=>s[0].toUpperCase()+s.slice(1)
const byId=(list,id)=>list.find(x=>x.id===id)
const vehicleName=(f,id)=>byId(f.vehicles,id)?.name??id

const VERDICT={
 assigned:()=>'Gets it in this plan',
 other:d=>'Gets another '+d.kind,
 'no-need':d=>'Does not need a '+d.kind,
 stock:()=>'Not available',
 pickup:()=>'Awaiting donor pickup',
 space:()=>'Too wide or deep',
 van:(d,v)=>'Too large for the '+v.toLowerCase(),
 budget:()=>'Over budget',
 taken:()=>'Assigned to another home',
 open:()=>'Could take it'
}
// The same wording as the furniture market (public/market.js).
const REASONS={pickup:'Awaiting donor pickup',stock:'No available listing',space:'Too wide or deep',van:'Too large for vehicle',budget:'Over remaining budget',allocated:'Assigned to another home'}

/** Generated actions only navigate to a fixed market screen. Anything else is ignored. */
export function actionTarget(event){
 const screen=event?.params?.screen
 return event?.type==='OpenMarket'&&SCREENS.includes(screen)?'?market#'+screen:null
}

function OpenButton({action,label}){
 const trigger=useTriggerAction()
 if(!action)return null
 return h('div',{className:'askActions'},h('button',{type:'button',className:'askOpen',onClick:()=>trigger(label,undefined,action)},label+' →'))
}
const Card=(label,...children)=>h('article',{className:'askCard','aria-label':label},...children)
const CardOf=(cls,label,...children)=>h('article',{className:'askCard '+cls,'aria-label':label},...children)
const dim=(label,width)=>h('span',{className:'dim','aria-hidden':'true',style:width?{'--w':width+'%'}:undefined},h('i'),h('b',null,label),h('i'))

/** The plan figures for one vehicle, straight from compareVehicles in the solver facts. */
export function planFigures(f,vehicle){
 const r=f?.compare?.find(x=>x.id===vehicle)
 if(!r)return null
 return [['Homes served',r.served+' / '+r.homes],['Items matched',r.matched+' / '+r.requested],['Depot trips',String(r.trips)],['Delivered cost',cash(r.total)]]
}
const blockVehicle=b=>{const v=b?.props?.vehicle??b?.props?.focus;return VEHICLES.includes(v)?v:null}

/*
 * The answer layout is fixed by code, whatever order the program lists its blocks in:
 * verdict (the title) → notes → plan figures → the first block as the main panel, the rest beside it.
 * A wide table or a single block takes the full width.
 */
const Answer=defineComponent({name:'Answer',description:DESCRIPTIONS.Answer,props:answerProps,
 component:function AnswerView({props,renderNode}){
   const f=useFacts()
   const blocks=Array.isArray(props.blocks)?props.blocks:[]
   const notes=blocks.filter(b=>b?.typeName==='Note'),rest=blocks.filter(b=>b?.typeName!=='Note')
   const vehicle=rest.map(blockVehicle).find(Boolean)??f?.vehicle
   const figures=planFigures(f,vehicle)
   const [main,...side]=rest
   const wide=!side.length||main?.typeName==='VehicleCompare'
   return h('section',{className:'askAnswer','aria-label':props.title},
    h('header',{className:'askHero'},
     h('p',{className:'askKicker'},'Answer'+(f&&vehicle?' · '+vehicleName(f,vehicle)+' plan':'')),
     h('h2',null,props.title),
     dim('Figures from the solver')),
    notes.length?h('div',{className:'askNotes'},...notes.map((n,i)=>h(Fragment,{key:'note'+i},renderNode(n)))):null,
    figures&&h('dl',{className:'askKpis','aria-label':'The whole plan with the '+vehicleName(f,vehicle).toLowerCase()},
     ...figures.map(([label,value])=>h('div',{key:label},h('dt',null,label),h('dd',null,value)))),
    main?h('div',{className:'askGrid'+(wide?' wide':'')},
     h('div',{className:'askMain'},renderNode(main)),
     side.length?h('div',{className:'askSide'},...side.map((b,i)=>h(Fragment,{key:'side'+i},renderNode(b)))):null):null)
 }})

const NOTE_TAG={info:['i','Note'],warn:['!','Check'],ok:['✓','All set']}
const Note=defineComponent({name:'Note',description:DESCRIPTIONS.Note,props:noteProps,
 component:function NoteView({props}){
   const tone=NOTE_TAG[props.tone]?props.tone:'info'
   const [icon,word]=NOTE_TAG[tone]
   return h('p',{className:'askNote '+tone},h('span',{className:'askNoteTag'},h('span',{className:'askNoteIcon','aria-hidden':'true'},icon),word),h('span',null,props.text))
 }})

const ItemCard=defineComponent({name:'ItemCard',description:DESCRIPTIONS.ItemCard,props:itemCardProps,
 component:function ItemCardView({props}){
   const f=useFacts(),item=f&&byId(f.items,props.itemId)
   if(!item)return null
   const vehicle=props.vehicle??f.vehicle
   const rows=f.itemHomes[vehicle][item.id]
   return Card(item.name,
    h('div',{className:'askItem'},
     h('div',{className:'askArt'},h('div',{className:'art',dangerouslySetInnerHTML:{__html:picture(item)}}),dim(item.width+' cm wide',Math.max(45,Math.min(100,Math.round(item.width/1.6))))),
     h('div',null,h('h3',null,item.name),
      h('p',null,size(item)+' · '+item.weight+' kg · '+item.litres+' L'),
      h('p',null,(item.price?cash(item.price):'Free')+' + '+cash(f.fee)+' delivery · '+(item.ready?'Ready at the depot':item.available?'Awaiting donor pickup':'On hold')))),
    h('table',{className:'askTable'},
     h('caption',null,'Households with the '+vehicleName(f,vehicle).toLowerCase()),
     h('tbody',null,...rows.map(r=>h('tr',{key:r.homeId,className:r.status},
      h('th',{scope:'row'},byId(f.homes,r.homeId).name),h('td',null,VERDICT[r.status](item,vehicleName(f,vehicle))))))),
    h(OpenButton,{action:props.onOpen,label:'Open furniture'}))
 }})

const MatchList=defineComponent({name:'MatchList',description:DESCRIPTIONS.MatchList,props:matchListProps,
 component:function MatchListView({props}){
   const f=useFacts()
   if(!f)return null
   const plan=f.plans[props.vehicle]
   const homes=props.homeIds.map(id=>byId(f.homes,id)).filter(Boolean)
   return Card('Who gets what',
    h('h3',null,'Who gets what · '+vehicleName(f,props.vehicle)),
    h('ul',{className:'askHomes'},...homes.map(home=>{
      const got=plan.matches.filter(m=>m.homeId===home.id).map(m=>byId(f.items,m.itemId))
      const r=f.receipts[props.vehicle][home.id]
      return h('li',{key:home.id},
       h('div',{className:'row'},h('b',null,home.name),h('span',{className:'pill'+(got.length<home.needs.length?' warm':'')},got.length+' / '+home.needs.length+' matched')),
       h('p',null,got.map(d=>d.name).join(' · ')||'No items assigned'),
       h('p',{className:'muted'},cash(r.total)+' of '+cash(home.budget)+' budget, delivery included'))
    })),
    h(OpenButton,{action:props.onOpen,label:'Open households'}))
 }})

const MissingReasons=defineComponent({name:'MissingReasons',description:DESCRIPTIONS.MissingReasons,props:missingReasonsProps,
 component:function MissingReasonsView({props}){
   const f=useFacts()
   if(!f)return null
   const gaps=props.gapIds.map(id=>byId(f.plans[props.vehicle].missing,id)).filter(Boolean)
   return Card('Unfilled requests',
    h('h3',null,'Unfilled with the '+vehicleName(f,props.vehicle).toLowerCase()),
    h('ul',{className:'askGaps'},...gaps.map(g=>h('li',{key:g.id},
     h('b',null,byId(f.homes,g.homeId).name+' · '+cap(g.kind)),h('span',null,REASONS[g.reason])))))
 }})

const TripPlan=defineComponent({name:'TripPlan',description:DESCRIPTIONS.TripPlan,props:tripPlanProps,
 component:function TripPlanView({props}){
   const f=useFacts()
   if(!f)return null
   const all=f.plans[props.vehicle].trips
   const trips=props.tripIds.map(id=>byId(all,id)).filter(Boolean)
   const v=byId(f.vehicles,props.vehicle)
   return CardOf('askTrips','Delivery trips',
    h('h3',null,v.name+' · '+all.length+' depot '+(all.length===1?'trip':'trips')),
    h('div',{className:'askMap',dangerouslySetInnerHTML:{__html:streetMap(f.homes,all,all.indexOf(trips[0]))}}),
    ...trips.map(t=>h('div',{key:t.id,className:'askTrip'},
     h('p',null,h('b',null,'Trip '+t.id.split('-')[1]),' · '+t.blocks+' blocks round trip · '+t.weight+' / '+v.weight+' kg · '+t.litres.toLocaleString('en-US')+' / '+v.litres.toLocaleString('en-US')+' L'),
     h('ol',null,...t.order.map(id=>h('li',{key:id},byId(f.homes,id).name+': '+t.load.filter(m=>m.homeId===id).map(m=>byId(f.items,m.itemId).name).join(', ')))))),
    h('p',{className:'muted'},'Illustrative street grid. Every trip starts and ends at the depot.'),
    h(OpenButton,{action:props.onOpen,label:'Open delivery'}))
 }})

const VehicleCompare=defineComponent({name:'VehicleCompare',description:DESCRIPTIONS.VehicleCompare,props:vehicleCompareProps,
 component:function VehicleCompareView({props}){
   const f=useFacts()
   if(!f)return null
   const head=['Vehicle','Homes served','Items matched','Depot trips','Blocks','Delivered cost']
   return Card('Vehicle comparison',
    h('h3',null,'Cargo bike, van and truck'),
    h('table',{className:'askTable compare num',tabIndex:0,'aria-label':'Vehicle comparison'},
     h('thead',null,h('tr',null,...head.map(c=>h('th',{key:c,scope:'col'},c)))),
     h('tbody',null,...f.compare.map(r=>h('tr',{key:r.id,className:r.id===props.focus?'focus':undefined,'aria-current':r.id===props.focus?'true':undefined},
      h('th',{scope:'row'},vehicleName(f,r.id)),h('td',null,r.served+' / '+r.homes),h('td',null,r.matched+' / '+r.requested),
      h('td',null,String(r.trips)),h('td',null,String(r.blocks)),h('td',null,cash(r.total)))))),
    h(OpenButton,{action:props.onOpen,label:'Open delivery'}))
 }})

const ReceiptCard=defineComponent({name:'ReceiptCard',description:DESCRIPTIONS.ReceiptCard,props:receiptCardProps,
 component:function ReceiptCardView({props}){
   const f=useFacts(),home=f&&byId(f.homes,props.homeId)
   if(!home)return null
   const r=f.receipts[props.vehicle][home.id]
   return Card('Proposed receipt',
    h('h3',null,home.name+' · '+vehicleName(f,props.vehicle)),
    h('table',{className:'askTable num'},h('tbody',null,
     ...r.itemIds.map(id=>{const d=byId(f.items,id);return h('tr',{key:id},h('th',{scope:'row'},d.name),h('td',null,d.price?cash(d.price):'Free'))}),
     h('tr',null,h('th',{scope:'row'},'Delivery'),h('td',null,cash(r.delivery))),
     h('tr',{className:'total'},h('th',{scope:'row'},'Total'),h('td',null,cash(r.total)+' of '+cash(r.budget))))),
    h('p',{className:'muted'},'Proposal only. Nothing is reserved or charged until the household accepts.'))
 }})

export const askLibrary=createLibrary({root:'Answer',components:[Answer,Note,ItemCard,MatchList,MissingReasons,TripPlan,VehicleCompare,ReceiptCard],actions:ASK_ACTIONS})
