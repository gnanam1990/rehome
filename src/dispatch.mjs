import {randomBytes,createHash,createHmac} from 'node:crypto'
import {match,makeTrips,vehicles} from './market.mjs'
import {failure} from './shared.mjs'

const digest=key=>createHash('sha256').update(key).digest('hex')
const driverKey=key=>createHmac('sha256',key).update('rehome-driver-v1').digest('hex')

// Keep only records a driver needs. Never trust the client's suggested route or price.
export function manifest(state){
 const allocation=match(state)
 if(!allocation.matches.length)throw failure(400,'Match at least one item first.')
 const trips=makeTrips(allocation.matches,state.vehicle)
 const stops=trips.flatMap((t,trip)=>t.order.map(id=>{
    const group=t.load.filter(m=>m.home.id===id)
    const {name,x,y}=group[0].home
    return {trip,name,x,y,items:group.map(({item:{name,width,depth,height,weight}})=>({name,width,depth,height,weight}))}
 }))
 return {vehicle:vehicles[state.vehicle].name,stops,
  trips:trips.map(({blocks,weight,litres})=>({blocks,weight,litres}))}
}

export function runs(db){
 db.exec(`CREATE TABLE IF NOT EXISTS runs (
   owner TEXT PRIMARY KEY, driver TEXT UNIQUE NOT NULL,
   manifest TEXT NOT NULL, expires INTEGER NOT NULL, completed INTEGER DEFAULT 0,
   cancelled INTEGER DEFAULT 0, rev INTEGER DEFAULT 0)`)
 const find=db.prepare('SELECT * FROM runs WHERE (owner=? OR driver=?) AND expires>?')
 const insert=db.prepare('INSERT INTO runs(owner,driver,manifest,expires) VALUES(?,?,?,?)')
 const advance=db.prepare('UPDATE runs SET completed=?,cancelled=?,rev=rev+1 WHERE owner=? AND rev=? AND expires>?')
 function create(input){
   db.prepare('DELETE FROM runs WHERE expires<=?').run(Date.now())
   if(db.prepare('SELECT COUNT(*) AS n FROM runs').get().n>=500)throw failure(429,'Demo storage is full.')
   let plan
   try{plan=manifest(input)}catch{throw failure(400,'Check the plan and match at least one item.')}
   const key=randomBytes(32).toString('hex')
   insert.run(digest(key),digest(driverKey(key)),JSON.stringify(plan),Date.now()+86400000)
   return {key}
 }
 function view(key,command){
   const id=digest(key)
   const row=find.get(id,id,Date.now())
   if(!row)throw failure(404,'Invalid or expired run link.')
   const role=id===row.owner?'owner':'driver'
   const data=JSON.parse(row.manifest)
   if(command){
     if(command.action!==(role==='owner'?'cancel':'confirm'))throw failure(403,'Wrong role for this action.')
     if(row.cancelled||row.completed>=data.stops.length||command.rev!==row.rev)throw failure(409,'Run closed or updated. Refresh the route.')
     const done=row.completed+Number(role==='driver')
     const updated=advance.run(done,Number(role==='owner'),row.owner,row.rev,Date.now())
     if(updated.changes!==1)throw failure(409,'Run changed. Refresh it.')
     return view(key)
   }
   return {...data,role,completed:row.completed,cancelled:!!row.cancelled,rev:row.rev,expires:row.expires,
    ...(role==='owner'?{driver:driverKey(key)}:{})}
 }
 return {view,create}
}
