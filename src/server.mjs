import {runs} from './dispatch.mjs'
import {createServer} from 'node:http'
import {readFile,mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {openPlans,failure} from './shared.mjs'
import {answer,parseAsk} from './openui/ask.mjs'

async function body(req){
 if(req.headers['content-type']?.split(';')[0]!=='application/json')throw failure(415,'Send JSON.')
 let raw=''
 req.setEncoding('utf8')
 for await(const part of req){
   raw+=part
   if(raw.length>(['/api/runs','/api/ask'].includes(req.url)?10000:2048))throw failure(413,'Request too large.')
 }
 try{
   const msg=JSON.parse(raw)
   if(msg&&typeof msg==='object'&&!Array.isArray(msg))return msg
 }catch{}
 throw failure(400,'Invalid JSON object.')
}

// options.ask is passed to the Ask service: {env, fetch, budget}. Tests inject a fake provider there.
export function createApp(path,options={}){
 const plans=openPlans(path)
 const delivery=runs(plans.db)
 const server=createServer(async(req,res)=>{
   res.setHeader('Cache-Control','no-store')
   res.setHeader('Referrer-Policy','no-referrer')
   res.setHeader('X-Content-Type-Options','nosniff')
   const json=(status,data)=>{
     res.writeHead(status,{'Content-Type':'application/json'})
     res.end(JSON.stringify(data))
   }
   try{
     if(req.method==='GET'&&['/','/REHOME.html'].includes(req.url.split('?')[0])){
       const content=await readFile(new URL('../dist/REHOME.html',import.meta.url))
       res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
       return res.end(content)
     }
     if(req.url==='/api/ask'&&req.method==='POST'){
       const ask=parseAsk(await body(req))
       const gone=new AbortController()
       res.once('close',()=>gone.abort())
       const r=await answer(ask,{...options.ask,signal:gone.signal})
       res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','X-Mode':r.mode,'X-Mode-Reason':r.reason,'X-Facts-Digest':r.digest})
       return res.end(r.program)
     }
     if(req.url==='/api/new'&&req.method==='POST')return json(201,plans.create(await body(req)))
     if(req.url==='/api/runs'&&req.method==='POST')return json(201,delivery.create(await body(req)))
     if(!['/api/plan','/api/run'].includes(req.url))throw failure(404,'Unknown route.')
     const key=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1]
     if(!key)throw failure(401,'Open a valid plan link.')
     if(req.url==='/api/run'){
       if(req.method==='GET')return json(200,delivery.view(key))
       if(req.method==='POST')return json(200,delivery.view(key,await body(req)))
       throw failure(405,'Unsupported method.')
     }
     if(req.method==='GET')return json(200,plans.read(key))
     if(req.method==='POST')return json(200,plans.act(key,await body(req)))
     throw failure(405,'Unsupported method.')
   }catch(e){json(e.status||500,{error:e.status?e.message:'Could not load the exchange.'})}
 })
 server.once('close',()=>plans.close())
 return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 await mkdir('private',{recursive:true,mode:0o700})
 createApp('private/plans.sqlite').listen(Number(process.env.PORT||3200),'0.0.0.0')
}
