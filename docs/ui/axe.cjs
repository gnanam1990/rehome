const {chromium}=require(process.env.PLAYWRIGHT||'playwright')
const axePath=process.env.AXE||require.resolve('axe-core/axe.min.js')
const base='http://127.0.0.1:3312/'
;(async()=>{
 const browser=await chromium.launch()
 const out=[]
 for(const scheme of ['light','dark'])for(const [w,hgt] of [[375,812],[1280,800]]){
  const page=await browser.newPage({viewport:{width:w,height:hgt},colorScheme:scheme})
  const visits=[['home',base],['market',base+'?market'],['households',base+'?market#households'],['delivery',base+'?market#delivery'],['ask-empty',base+'?ask']]
  for(const [name,url] of visits){
   await page.goto('about:blank');await page.goto(url);await page.waitForTimeout(900)
   out.push(await check(page,scheme,w,name))
  }
  for(const q of ['Who can take the Walnut writing desk?','Plan deliveries with the van','What if we only have the cargo bike?']){
   await page.goto('about:blank');await page.goto(base+'?ask');await page.waitForTimeout(400)
   await page.getByRole('button',{name:q,exact:true}).click();await page.waitForSelector('.askSource');await page.waitForTimeout(500)
   out.push(await check(page,scheme,w,'ask:'+q.slice(0,20)))
   if(w===1280&&scheme==='light'){
    const kpi=await page.$$eval('.askKpis>div',els=>els.map(e=>Math.round(e.getBoundingClientRect().height)))
    out.push({kpiHeights:kpi})
   }
  }
  if(w===375&&scheme==='light'){
   await page.goto(base+'?ask');await page.waitForTimeout(400)
   const small=await page.$$eval('button,a,select,input,summary',els=>els.filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height<43.5}).map(e=>e.tagName+':'+(e.textContent||e.id).trim().slice(0,30)+':'+Math.round(e.getBoundingClientRect().height)))
   out.push({smallTargets375Ask:small})
   await page.goto(base+'?market');await page.waitForTimeout(600)
   const small2=await page.$$eval('button,a,select,input,summary',els=>els.filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height<43.5}).map(e=>e.tagName+':'+(e.textContent||e.id).trim().slice(0,30)+':'+Math.round(e.getBoundingClientRect().height)))
   out.push({smallTargets375Market:small2})
  }
  await page.close()
 }
 await browser.close()
 console.log(JSON.stringify(out,null,1))
})()
async function check(page,scheme,w,name){
 await page.addScriptTag({path:axePath})
 const r=await page.evaluate(async()=>{const res=await axe.run(document,{resultTypes:['violations']});return res.violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,t:v.nodes.slice(0,3).map(n=>n.target.join(' ')+' :: '+(n.failureSummary||'').slice(0,140))}))})
 return {scheme,w,name,serious:r}
}
