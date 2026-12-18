// Drives market -> shared review -> reserve -> household offer, and screenshots each at 375 and 1280.
const {chromium}=require(process.env.PLAYWRIGHT||'playwright')
const path=require('path')
const out=process.argv[2],base='http://127.0.0.1:3312/'
;(async()=>{
 const browser=await chromium.launch()
 const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'})
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.goto(base+'?market');await page.waitForTimeout(400);await page.click('nav [data-tab="delivery"]');await page.waitForTimeout(400)
 await page.getByRole('button',{name:/Review with households/}).click()
 await page.getByRole('button',{name:'Save inventory'}).click()
 await page.waitForURL(/\?run#/);await page.waitForTimeout(800)
 const owner=page.url()
 await page.getByRole('button',{name:'Reserve matches'}).click();await page.waitForTimeout(1200)
 const key=owner.split('#')[1]
 const run=await page.evaluate(async k=>(await fetch('/api/run',{headers:{authorization:'Bearer '+k}})).json(),key)
 const link=run.offers[0].link
 const shots=[['review-owner',owner],['review-household',base+'?run#'+link]]
 const report=[]
 for(const [w,h] of [[1280,800],[375,812]]){
  await page.setViewportSize({width:w,height:h})
  for(const [name,url] of shots){
   await page.goto('about:blank');await page.goto(url);await page.waitForTimeout(1200)
   const o=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
   report.push({name,w,overflow:o})
   await page.screenshot({path:path.join(out,`${name}-${w}.png`),fullPage:true})
  }
 }
 console.log(JSON.stringify({report,errors}))
 await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
