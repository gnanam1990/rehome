import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createElement as h} from 'react'
import {renderToString} from 'react-dom/server'
import {Renderer} from '@openuidev/react-lang'
import {askLibrary,FactsContext,actionTarget} from '../public/ask/library.mjs'
import {askFacts} from '../src/openui/facts.mjs'
import {classify,replayProgram} from '../src/openui/program.mjs'

const render=(question,facts=askFacts())=>renderToString(
 h(FactsContext.Provider,{value:facts},h(Renderer,{response:replayProgram(classify(question,facts),facts),library:askLibrary,isStreaming:false}))
)

test('replay: the item question renders the desk and every household verdict from host facts',()=>{
 const html=render('Who can take the Walnut writing desk?')
 assert.match(html,/Walnut writing desk/)
 assert.match(html,/140 × 65 × 74 cm/)
 assert.match(html,/Maple/)
 assert.match(html,/Too wide or deep/)
 assert.match(html,/Does not need a desk/)
 assert.match(html,/Open furniture →/,'the OpenMarket action must reach the component')
})

test('replay: the cargo bike question renders the vehicle comparison and the unfilled requests',()=>{
 const html=render('What if we only have the cargo bike?')
 assert.match(html,/Cargo bike/)
 assert.match(html,/6 \/ 9/)
 assert.match(html,/Assigned to another home/)
})

test('replay: the delivery question renders the street map and stop order',()=>{
 const html=render('Plan deliveries with the van')
 assert.match(html,/<svg/)
 assert.match(html,/Trip 1/)
 assert.match(html,/16 blocks/)
})

test('replay: the receipt shows the delivered cost from the receipt builder',()=>{
 const html=render("Show Maple's receipt")
 assert.match(html,/\$58/)
 assert.match(html,/Proposal only/)
})

test('actions only navigate to fixed market screens',()=>{
 assert.equal(actionTarget({type:'OpenMarket',params:{screen:'delivery'}}),'?market#delivery')
 assert.equal(actionTarget({type:'OpenMarket',params:{screen:'households'}}),'?market#households')
 assert.equal(actionTarget({type:'OpenMarket',params:{screen:'https://evil.test'}}),null)
 assert.equal(actionTarget({type:'ToAssistant',params:{}}),null)
 assert.equal(actionTarget({type:'OpenUrl',params:{url:'https://evil.test'}}),null)
})
