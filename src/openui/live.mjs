/*
 * One streaming OpenAI-compatible chat completion against Thesys (or MODEL_BASE_URL): no tools, no
 * retries, bounded in time and size. It yields text pieces as they arrive. The caller validates the
 * whole program at the end, so nothing here is trusted.
 */

export class ProviderError extends Error {}

function deltaOf(line){
 if(!line.startsWith('data:'))return null
 const payload=line.slice(5).trim()
 if(!payload||payload==='[DONE]')return null
 let json
 try{json=JSON.parse(payload)}catch{throw new ProviderError('provider sent a malformed stream event')}
 const content=json?.choices?.[0]?.delta?.content
 return typeof content==='string'?content:null
}

export async function* streamCompletion({baseUrl,model,apiKey,timeoutMs,maxChars,fetch,signal},system,user){
 const signals=[AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]
 const res=await fetch(baseUrl.replace(/\/$/,'')+'/chat/completions',{
  method:'POST',
  headers:{'content-type':'application/json',authorization:'Bearer '+apiKey},
  body:JSON.stringify({model,stream:true,messages:[{role:'system',content:system},{role:'user',content:user}]}),
  signal:AbortSignal.any(signals)
 })
 if(!res.ok||!res.body)throw new ProviderError('provider status '+res.status)
 const reader=res.body.getReader(),decoder=new TextDecoder()
 let buffer='',total=0,finished=false
 try{
   for(;;){
     const {done,value}=await reader.read()
     buffer+=decoder.decode(value,{stream:!done})
     if(buffer.length>maxChars)throw new ProviderError('provider line too long')
     const lines=buffer.split('\n')
     buffer=done?'':lines.pop()??''
     for(const line of lines){
       const piece=deltaOf(line.trim())
       if(!piece)continue
       total+=piece.length
       if(total>maxChars)throw new ProviderError('provider response too large')
       yield piece
     }
     if(done){finished=true;return}
   }
 }finally{
   // Stopping early (error, oversize, client gone) closes the upstream stream so it stops spending tokens.
   if(!finished)await reader.cancel().catch(()=>undefined)
 }
}
