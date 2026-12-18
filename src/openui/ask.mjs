import {failure} from '../shared.mjs'
import {VEHICLES} from './spec.mjs'
import {askFacts,factsDigest} from './facts.mjs'
import {classify,replayProgram,systemPrompt,modelInput,extractProgram,validateProgram,MAX_PROGRAM_CHARS} from './program.mjs'
import {streamCompletion} from './live.mjs'

/*
 * The Ask route's service. Replay mode is the default and needs no key: it returns the code-built
 * program for the question. Live mode (GENERATION_MODE=live with THESYS_API_KEY and MODEL_NAME) asks
 * the model to arrange the screen, validates the whole program, and falls back to the code-built one
 * with a reason when the program is invalid, the provider fails or the live budget is spent.
 */

export const MAX_QUESTION_CHARS=500
const DEFAULT_BASE_URL='https://api.thesys.dev/v1'
const LIVE_TIMEOUT_MS=20000
const LIVE_CALLS=30
const LIVE_WINDOW_MS=10*60*1000

export function parseAsk(body){
 const question=typeof body?.question==='string'?body.question.trim():''
 if(!question||question.length>MAX_QUESTION_CHARS)throw failure(400,`Ask a question of 1–${MAX_QUESTION_CHARS} characters.`)
 const vehicle=body.vehicle??'van'
 if(!VEHICLES.includes(vehicle))throw failure(400,'Choose the cargo bike, van or truck.')
 return {question,vehicle}
}

/** A process-wide cap on paid model calls in a sliding window. */
export function createBudget(max=LIVE_CALLS,windowMs=LIVE_WINDOW_MS,now=Date.now){
 const stamps=[]
 return {take(){
   const t=now()
   while(stamps.length&&stamps[0]<=t-windowMs)stamps.shift()
   if(stamps.length>=max)return false
   stamps.push(t)
   return true
 }}
}
const sharedBudget=createBudget()

/** Live settings, or null for replay. The key only ever goes to an https endpoint. */
export function liveConfig(env){
 if(env.GENERATION_MODE!=='live'||!env.THESYS_API_KEY||!env.MODEL_NAME)return null
 const baseUrl=env.MODEL_BASE_URL||DEFAULT_BASE_URL
 if(!/^https:\/\//i.test(baseUrl))return null
 return {baseUrl,model:env.MODEL_NAME,apiKey:env.THESYS_API_KEY}
}

export async function answer({question,vehicle='van'},{env=process.env,fetch=globalThis.fetch,budget=sharedBudget,signal}={}){
 const facts=askFacts(vehicle),digest=factsDigest(facts)
 const c=classify(question,facts)
 const replay=reason=>({mode:'replay',reason,program:replayProgram(c,facts),digest})
 const cfg=liveConfig(env)
 if(!cfg)return replay('replay-default')
 if(!budget.take())return replay('live-budget')
 let text=''
 try{
   const stream=streamCompletion({...cfg,timeoutMs:LIVE_TIMEOUT_MS,maxChars:MAX_PROGRAM_CHARS*2,fetch,signal},systemPrompt(),modelInput(question,c,facts))
   for await(const piece of stream)text+=piece
 }catch{
   return replay('provider-error')
 }
 const program=extractProgram(text)
 if(!validateProgram(program,facts).ok)return replay('invalid-program')
 return {mode:'live',reason:'live',program,digest}
}
