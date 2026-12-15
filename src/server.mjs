import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
createServer(async (req,res)=>{
  if(req.url!=='/'&&req.url!=='/REHOME.html')return res.writeHead(404).end()
  try{
    const content=await readFile(new URL('../dist/REHOME.html',import.meta.url))
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'})
    res.end(content)
  }catch{res.writeHead(503).end('Run npm run build first.')}
}).listen(3200,'0.0.0.0')
