import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createElement as h} from 'react'
import {renderToString} from 'react-dom/server'
import {Renderer} from '@openuidev/react-lang'
import {askLibrary,FactsContext,planFigures} from '../public/ask/library.mjs'
import {askFacts} from '../src/openui/facts.mjs'
import {classify,replayProgram} from '../src/openui/program.mjs'

/*
 * The answer layout is fixed by code: verdict → notes → plan figures → main panel | side column.
 * Replay programs list their Note last, so these tests also prove the order does not follow the program.
 */

const QUESTIONS=['Who can take the Walnut writing desk?','Plan deliveries with the van','What if we only have the cargo bike?',"Why didn't Birch get a shelf on the cargo bike?","Show Maple's receipt"]
const render=(program,facts=askFacts())=>renderToString(
 h(FactsContext.Provider,{value:facts},h(Renderer,{response:program,library:askLibrary,isStreaming:false}))
)
const at=(html,marker)=>{const i=html.indexOf(marker);assert.ok(i>=0,'missing '+marker);return i}

for(const question of QUESTIONS){
 test('layout order for: '+question,()=>{
   const facts=askFacts()
   const html=render(replayProgram(classify(question,facts),facts),facts)
   const hero=at(html,'class="askHero"'),notes=at(html,'class="askNotes"'),kpis=at(html,'class="askKpis"'),grid=at(html,'class="askGrid')
   assert.ok(hero<notes&&notes<kpis&&kpis<grid,'verdict, notes, figures, then the panels')
   assert.equal((html.match(/class="askHero"/g)||[]).length,1,'exactly one hero block')
   assert.match(html,/class="askNoteTag"/,'a note carries a word, not colour alone')
 })
}

test('plan figures come from compareVehicles for the vehicle the blocks name',()=>{
 const facts=askFacts()
 const html=render(replayProgram(classify('What if we only have the cargo bike?',facts),facts),facts)
 const bike=facts.compare.find(r=>r.id==='bike')
 assert.deepEqual(planFigures(facts,'bike'),[['Homes served',bike.served+' / '+bike.homes],['Items matched',bike.matched+' / '+bike.requested],['Depot trips',String(bike.trips)],['Delivered cost','$'+bike.total.toLocaleString('en-US')]])
 assert.match(html,/Answer · Cargo bike plan/)
 assert.match(html,new RegExp('<dt>Items matched</dt><dd>'+bike.matched+' / '+bike.requested+'</dd>'))
 assert.equal(planFigures(facts,'nope'),null)
})

test('a single block or a wide comparison takes the full width; two blocks sit side by side',()=>{
 const facts=askFacts()
 const trips=render(replayProgram(classify('Plan deliveries with the van',facts),facts),facts)
 assert.match(trips,/class="askGrid wide"/)
 assert.match(trips,/class="askCard askTrips"/)
 const compare=render(replayProgram(classify('What if we only have the cargo bike?',facts),facts),facts)
 assert.match(compare,/class="askGrid wide"/)
 const item=render(replayProgram(classify('Who can take the Walnut writing desk?',facts),facts),facts)
 assert.match(item,/class="askGrid"/)
 assert.ok(at(item,'class="askMain"')<at(item,'class="askSide"'))
})

test('a program that puts its note first renders the same order',()=>{
 const facts=askFacts()
 const program=['root = Answer("Shared delivery trips", [n, t])','n = Note("Check the load before leaving.", "warn")',`t = TripPlan("van", ${JSON.stringify(facts.plans.van.trips.map(t=>t.id))})`].join('\n')
 const html=render(program,facts)
 assert.ok(at(html,'class="askHero"')<at(html,'class="askNote warn"'))
 assert.match(html,/Check<\/span>/)
})

test('navigation actions stay inside an actions row at the end of their card',()=>{
 const facts=askFacts()
 const html=render(replayProgram(classify('Who can take the Walnut writing desk?',facts),facts),facts)
 assert.match(html,/<div class="askActions"><button type="button" class="askOpen">Open furniture →<\/button><\/div>/)
})
