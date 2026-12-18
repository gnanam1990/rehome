import {action,createLibrary,defineAction,defineComponent} from '@openuidev/lang-core'
import {z} from 'zod/v4'

/*
 * The Ask desk vocabulary without renderers. The server (prompt, parser, validator) imports this file
 * and the browser library in public/ask/library.mjs reuses the same schemas, so the model, the
 * validator and the page agree on one set of components. Props hold ids only; the host looks up
 * every name and number.
 */

export const VEHICLES=['bike','van','truck']
export const SCREENS=['inventory','households','delivery']
export const NOTE_TONES=['info','warn','ok']
export const MAX_BLOCKS=4
export const MAX_TITLE_CHARS=80
export const MAX_NOTE_CHARS=160

const vehicle=z.enum(VEHICLES)

export const openMarketAction=defineAction({
 name:'OpenMarket',
 description:'Open one fixed screen of the furniture market. It only navigates: it never matches, reserves, books or saves anything.',
 params:z.object({screen:z.enum(SCREENS).describe('inventory, households or delivery')})
})
export const ASK_ACTIONS=[openMarketAction]

export const noteProps=z.object({
 text:z.string().describe('One plain sentence of guidance, no digits, amounts, names or links'),
 tone:z.enum(NOTE_TONES).optional().describe('info, warn or ok')
})
export const itemCardProps=z.object({
 itemId:z.string().describe('An item reference from the request'),
 vehicle:vehicle.optional().describe('The vehicle the verdicts assume; defaults to the selected one'),
 onOpen:action().optional().describe('@OpenMarket("inventory")')
})
export const matchListProps=z.object({
 vehicle:vehicle.describe('The vehicle whose plan to show'),
 homeIds:z.array(z.string()).describe('Household references to show, in reading order'),
 onOpen:action().optional().describe('@OpenMarket("households")')
})
export const missingReasonsProps=z.object({
 vehicle:vehicle.describe('The vehicle whose unfilled requests to explain'),
 gapIds:z.array(z.string()).describe('Unfilled request references for that vehicle; the host supplies each reason')
})
export const tripPlanProps=z.object({
 vehicle:vehicle.describe('The vehicle whose trips to show'),
 tripIds:z.array(z.string()).describe('Trip references for that vehicle, in order'),
 onOpen:action().optional().describe('@OpenMarket("delivery")')
})
export const vehicleCompareProps=z.object({
 focus:vehicle.describe('The vehicle the question is about'),
 onOpen:action().optional().describe('@OpenMarket("delivery")')
})
export const receiptCardProps=z.object({
 homeId:z.string().describe('A household reference from the request'),
 vehicle:vehicle.describe('The vehicle the proposal assumes')
})

export const DESCRIPTIONS={
 Answer:'The single root of an answer. Holds one to four blocks in reading order, the most useful first.',
 Note:'A short sentence that says what matters for this question. Never repeats figures or names.',
 ItemCard:'One listing: its size, weight, price and, for each household, whether it can take it and why not.',
 MatchList:'Who gets what under one vehicle, with each household\'s spend against its budget.',
 MissingReasons:'Requests that stay unfilled under one vehicle, with the solver\'s reason for each.',
 TripPlan:'The depot trips for one vehicle on the street grid, with stop order, load and blocks.',
 VehicleCompare:'Cargo bike, van and truck side by side: homes served, items matched, trips and cost.',
 ReceiptCard:'The proposed items and delivered cost for one household. A proposal, not a booking.'
}

const spec=(name,props)=>defineComponent({name,description:DESCRIPTIONS[name],props,component:null})
const NoteSpec=spec('Note',noteProps)
const ItemCardSpec=spec('ItemCard',itemCardProps)
const MatchListSpec=spec('MatchList',matchListProps)
const MissingReasonsSpec=spec('MissingReasons',missingReasonsProps)
const TripPlanSpec=spec('TripPlan',tripPlanProps)
const VehicleCompareSpec=spec('VehicleCompare',vehicleCompareProps)
const ReceiptCardSpec=spec('ReceiptCard',receiptCardProps)
const BLOCK_SPECS=[NoteSpec,ItemCardSpec,MatchListSpec,MissingReasonsSpec,TripPlanSpec,VehicleCompareSpec,ReceiptCardSpec]

export const answerProps=z.object({
 title:z.string().describe('Short heading for the answer, no digits, amounts or names'),
 blocks:z.array(z.union(BLOCK_SPECS.map(s=>s.ref))).describe('One to four blocks in reading order')
})
const AnswerSpec=spec('Answer',answerProps)

export const COMPONENT_NAMES=['Answer',...BLOCK_SPECS.map(s=>s.name)]
export const ACTION_NAMES=ASK_ACTIONS.map(a=>a.name)

export const askSpec=createLibrary({root:'Answer',components:[AnswerSpec,...BLOCK_SPECS],actions:ASK_ACTIONS})
