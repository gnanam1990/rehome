import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {streetMap} from '../public/art.js'
import {askFacts} from '../src/openui/facts.mjs'

/*
 * Colour lives in one place: the token block at the top of public/style.css. Everything else mixes
 * from it. The contrast checks follow WCAG 2.2 AA: 4.5:1 for text, 3:1 for focus rings and UI parts.
 */

const read=f=>readFileSync(new URL('../public/'+f,import.meta.url),'utf8')
const HEX=/#[0-9a-f]{3,8}\b/gi
const style=read('style.css')
const START='/* ==== tokens',END='/* ==== end tokens ==== */'

test('raw colours appear only inside the token block',()=>{
 const outside=style.slice(0,style.indexOf(START))+style.slice(style.indexOf(END)+END.length)
 assert.deepEqual(outside.match(HEX)??[],[],'style.css outside the token block')
 for(const file of ['market.css','ask.css'])assert.deepEqual(read(file).match(HEX)??[],[],file)
 assert.deepEqual(read('index.html').replace(/<style>[\s\S]*?<\/style>/,'').match(HEX)??[],[],'index.html markup')
})

test('the Claude-like serif and the old rust accent are gone',()=>{
 for(const file of ['style.css','market.css','ask.css'])assert.doesNotMatch(read(file),/Georgia|(?<!sans-)\bserif\b/i,file)
 assert.doesNotMatch(style,/#af4b29|#cf643e/i)
})

test('the street map is drawn from theme classes, not fixed colours',()=>{
 const f=askFacts()
 const svg=streetMap(f.homes,f.plans.van.trips,0)
 assert.deepEqual(svg.match(HEX)??[],[])
 assert.match(svg,/class="streetmap"/)
 assert.match(svg,/class="trip t0"/)
})

// ---- WCAG contrast on the token trio and the mixes the UI uses ----
const token=name=>{const m=new RegExp('--'+name+':(#[0-9a-f]{6})','i').exec(style);assert.ok(m,'token '+name);return m[1]}
test('a dark theme block exists, so the dark checks below test real dark values',()=>{
 assert.match(style,/@media\s*\(prefers-color-scheme:dark\)\{:root\{[^}]*--accent-strong:/)
})
const darkToken=name=>{const m=new RegExp('prefers-color-scheme:dark\\)\\{:root\\{[^}]*--'+name+':(#[0-9a-f]{6})','i').exec(style);return m?m[1]:token(name)}
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
const mix=(a,b,p)=>rgb(a).map((v,i)=>v*p+rgb(b)[i]*(1-p))  // color-mix(in srgb, a p, b)
const lum=c=>{const [r,g,b]=(typeof c==='string'?rgb(c):c).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b}
const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)}

test('light theme text and UI pairs meet WCAG AA',()=>{
 const main=token('main'),second=token('second')
 const surface=mix(main,'#ffffff',.42)
 assert.ok(ratio(second,main)>=7,'body text')
 assert.ok(ratio(mix(second,main,.74),main)>=4.5,'muted text on the page')
 assert.ok(ratio(mix(second,main,.74),surface)>=4.5,'muted text on cards')
 assert.ok(ratio(token('accent-ink'),token('accent'))>=4.5,'text on the accent button')
 assert.ok(ratio(token('accent-strong'),main)>=3,'focus ring on the page')
 assert.ok(ratio(main,second)>=7,'hero text')
 for(const s of ['ok','warn','bad'])assert.ok(ratio(token(s),main)>=4.5&&ratio(token(s),surface)>=4.5,s+' text')
})

test('dark theme text and UI pairs meet WCAG AA',()=>{
 const main=token('main'),second=token('second')
 const bg=mix(second,'#000000',.46),surface=mix(second,'#000000',.62)
 assert.ok(ratio(main,bg)>=7,'body text')
 assert.ok(ratio(mix(main,'#000000',.72),surface)>=4.5,'muted text on cards')
 assert.ok(ratio(darkToken('accent-strong'),bg)>=3,'focus ring')
 for(const s of ['ok','warn','bad'])assert.ok(ratio(darkToken(s),surface)>=4.5,s+' text')
})

test('outlined secondary buttons keep their own hover background, not the solid button one',()=>{
 assert.match(style,/\.buttons \.alt:hover:enabled\{background:var\(--surface-2\);color:var\(--text\)\}/)
 assert.match(read('ask.css'),/\.askError \.askRetry:hover:enabled\{background:var\(--surface-2\);color:var\(--text\)\}/)
})

test('the fit drawing scales only its line; the cm label is never squeezed by the ratio',()=>{
 const app=read('app.js')
 assert.match(app,/<b>'\+label\+'<\/b><span class="rule"><i><\/i><i><\/i><\/span>/)
 assert.match(style,/\.fit \.dim \.rule\{display:flex;width:var\(--w,100%\)/)
 assert.doesNotMatch(style,/\.fit \.dim\{width:var\(--w/)
})

test('focus restore tells apart same-text controls by aria-label',()=>{
 assert.match(read('focus.js'),/const KEYS=\[[^\]]*'aria-label'/)
})
