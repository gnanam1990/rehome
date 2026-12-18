// Usage: node shots.cjs <outDir> [baseUrl]
const {chromium}=require(process.env.PLAYWRIGHT||'playwright')
const fs=require('fs'),path=require('path')
const out=process.argv[2],base=process.argv[3]||'http://127.0.0.1:3312/'
const scheme=process.env.SCHEME||'light'
fs.mkdirSync(out,{recursive:true})
const QUESTIONS=['Who can take the Walnut writing desk?','Plan deliveries with the van','What if we only have the cargo bike?',"Why didn't Birch get a shelf on the cargo bike?","Show Maple's receipt"]
const sizes=[[375,812],[1280,800]]
const report=[]
;(async()=>{
 const browser=await chromium.launch()
 for(const [w,hgt] of sizes){
  const ctx=await browser.newContext({viewport:{width:w,height:hgt},colorScheme:scheme,reducedMotion:'reduce'})
  const page=await ctx.newPage()
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(String(e)))
  async function snap(name){
   await page.waitForTimeout(500)
   const o=await page.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,wide:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1}).slice(0,5).map(e=>e.tagName+'.'+e.className+'#'+e.id)}))
   report.push({w,name,overflow:o.sw>o.iw,detail:o.sw>o.iw?o:undefined,errors:[...errors]})
   errors.length=0
   await page.screenshot({path:path.join(out,`${name}-${w}.png`),fullPage:true})
  }
  await page.goto(base);await page.waitForTimeout(1500);await snap('home')
  for(const tab of ['inventory','households','delivery']){await page.goto(base+'?market#'+tab);await page.reload();await page.waitForTimeout(800);await snap('market-'+tab)}
  await page.goto(base+'?ask');await page.waitForTimeout(800);await snap('ask-empty')
  for(const [i,q] of QUESTIONS.entries()){
   await page.goto(base+'?ask');await page.waitForTimeout(500)
   await page.getByRole('button',{name:q,exact:true}).click()
   await page.waitForSelector('.askSource',{timeout:15000}).catch(()=>{})
   await snap('ask-q'+(i+1))
  }
  // states: loading skeleton, server error with Retry, unreachable server -> in-browser replay fallback
  await page.route('**/api/ask',async r=>{await new Promise(res=>setTimeout(res,4000));await r.continue().catch(()=>{})})
  await page.goto(base+'?ask');await page.waitForTimeout(400)
  await page.getByRole('button',{name:QUESTIONS[1],exact:true}).click();await page.waitForTimeout(300)
  await page.screenshot({path:path.join(out,`state-loading-${w}.png`),fullPage:true})
  await page.unroute('**/api/ask')
  await page.route('**/api/ask',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'The desk is busy right now. Try again in a moment.'})}))
  await page.goto(base+'?ask');await page.waitForTimeout(400)
  await page.getByRole('button',{name:QUESTIONS[0],exact:true}).click();await page.waitForSelector('.askError')
  await snap('state-error')
  await page.unroute('**/api/ask')
  await page.route('**/api/ask',r=>r.abort())
  await page.goto(base+'?ask');await page.waitForTimeout(400)
  await page.getByRole('button',{name:QUESTIONS[4],exact:true}).click();await page.waitForSelector('.askSource')
  await snap('state-fallback')
  await page.unroute('**/api/ask')
  await ctx.close()
 }
 await browser.close()
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,1))
 console.log(JSON.stringify(report.filter(r=>r.overflow||r.errors.length),null,1))
})().catch(e=>{console.error(e);process.exit(1)})
