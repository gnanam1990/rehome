import {build} from 'esbuild'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
const result=await build({entryPoints:['public/start.js'],bundle:true,format:'iife',target:'es2022',minify:true,write:false,legalComments:'inline'})
const get=f=>readFile(f,'utf8')
const markup=await get('public/index.html'),style=await get('public/style.css')+'\n'+await get('public/market.css')
const html=markup.replace('/*style*/',()=>style).replace('/*bundle*/',()=>result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
await mkdir('dist',{recursive:true})
const license=await get('node_modules/three/LICENSE')
await writeFile('dist/REHOME.html',html+'\n<!--\n'+license+'\n-->\n')
