import {randomBytes,createHash,createHmac} from 'node:crypto'
import {heldIds} from './holds.mjs'
import {receipt} from './receipt.mjs'
import {act,draft,routeView} from './reservations.mjs'
import {failure} from './shared.mjs'

const digest=key=>createHash('sha256').update(key).digest('hex')
const driverKey=key=>createHmac('sha256',key).update('rehome-driver-v1').digest('hex')

const invite=(key,o)=>createHmac('sha256',key).update('household/'+o.id+'/'+o.round).digest('hex')
const stale=()=>failure(409,'Plan changed. Check the updated details before trying again.')
const invalid=()=>failure(404,'Invalid, replaced or expired link.')

export function runs(db){
 db.exec(`PRAGMA foreign_keys=ON;
   CREATE TABLE IF NOT EXISTS runs (
   owner TEXT PRIMARY KEY, driver TEXT UNIQUE NOT NULL,
   manifest TEXT NOT NULL, expires INTEGER NOT NULL, completed INTEGER DEFAULT 0,
   cancelled INTEGER DEFAULT 0, rev INTEGER DEFAULT 0);
   CREATE TABLE IF NOT EXISTS reviews (
     token TEXT PRIMARY KEY, owner TEXT REFERENCES runs(owner) ON DELETE CASCADE,
     home TEXT, round INTEGER);
   CREATE INDEX IF NOT EXISTS review_owner ON reviews(owner);
   CREATE TABLE IF NOT EXISTS stockrooms (
     stock TEXT PRIMARY KEY, owner TEXT REFERENCES runs(owner) ON DELETE CASCADE);
   CREATE TABLE IF NOT EXISTS snapshots (
     owner TEXT PRIMARY KEY REFERENCES runs(owner) ON DELETE CASCADE, stock TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS snapshot_stock ON snapshots(stock);
   INSERT OR IGNORE INTO snapshots(owner,stock) SELECT owner,stock FROM stockrooms;`)
 const others=db.prepare(`SELECT r.manifest FROM snapshots a JOIN snapshots b ON a.stock=b.stock
   JOIN runs r ON r.owner=b.owner WHERE a.owner=? AND b.owner<>a.owner AND r.expires>?`)
 function reservedElsewhere(owner){
   const held=new Set()
   for(const row of others.all(owner,Date.now())){
     const state=JSON.parse(row.manifest)
     for(const id of heldIds(state))held.add(id)
     // A reported loss is not a release, even if the rest of the run is cancelled.
     for(const loss of state.losses??[])held.add(loss.id)
   }
   return held
 }
 const find=db.prepare('SELECT * FROM runs WHERE (owner=? OR driver=?) AND expires>?')
 const insert=db.prepare('INSERT INTO runs(owner,driver,manifest,expires) VALUES(?,?,?,?)')
 const advance=db.prepare('UPDATE runs SET completed=?,cancelled=?,rev=rev+1 WHERE owner=? AND rev=? AND expires>?')
 const saveReview=db.prepare('UPDATE runs SET manifest=?,rev=rev+1 WHERE owner=? AND rev=? AND expires>?')
 const invitation=db.prepare('SELECT * FROM reviews WHERE token=?')
 const add=db.prepare('INSERT INTO reviews VALUES(?,?,?,?)')
 function transaction(fn){
   db.exec('BEGIN IMMEDIATE')
   try{const v=fn();db.exec('COMMIT');return v}
   catch(e){db.exec('ROLLBACK');throw e}
 }
 function create(input){
   let s
   try{s=draft(input)}catch{throw failure(400,'Check the plan and match at least one item.')}
   const stock=input.stock
   if(stock!==undefined&&(typeof stock!=='string'||!/^[a-f0-9]{64}$/.test(stock)))throw failure(400,'Invalid inventory ID.')
   if(input.linked!==undefined&&(typeof input.linked!=='boolean'||(input.linked&&!stock)))throw failure(400,'Invalid linked review.')
   const key=randomBytes(32).toString('hex'),owner=digest(key)
   return transaction(()=>{
     db.prepare('DELETE FROM runs WHERE expires<=?').run(Date.now())
     if(db.prepare('SELECT COUNT(*) AS n FROM runs').get().n>=500)throw failure(429,'Demo storage is full.')
     const existing=stock&&db.prepare('SELECT 1 FROM snapshots WHERE stock=?').get(digest(stock))
     if(existing&&!input.linked)throw failure(409,'Inventory already shared. Open the original coordinator link or start a linked review.')
     if(input.linked&&!existing)throw failure(409,'The earlier review expired. Save inventory again.')
     insert.run(owner,digest(driverKey(key)),JSON.stringify(s),Date.now()+86400000)
     if(stock)db.prepare('INSERT INTO snapshots(stock,owner) VALUES(?,?)').run(digest(stock),owner)
     // Each household exit or item loss can trigger a new offer. Precompute
     // hashes so a decline never requires access to the coordinator secret.
     for(const h of s.homes)for(let round=0;round<s.homes.length;round++){
       add.run(digest(invite(key,{id:h.id,round})),owner,h.id,round)
     }
     return {key}
   })
 }
 function legacy(key,command){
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
     return legacy(key)
   }
   return {...data,phase:row.completed===data.stops.length?"done":"out",legacy:true,delivered:row.completed,missed:0,role,completed:row.completed,cancelled:!!row.cancelled,rev:row.rev,expires:row.expires,
    ...(role==='owner'?{driver:driverKey(key)}:{})}
 }
 // Serialize the cross-review hold check and manifest write, even across connections.
 function view(key,command){
   return command?transaction(()=>readOrAct(key,command)):readOrAct(key)
 }
 function readOrAct(key,command){
   const id=digest(key)
   const ticket=invitation.get(id)
   const row=find.get(ticket?.owner??id,id,Date.now())
   if(!row)throw invalid()
   const role=ticket?'household':id===row.owner?'owner':'driver'
   const s=JSON.parse(row.manifest)
   if(!s.phase)return legacy(key,command)
   const offer=ticket&&s.offers.find(o=>o.id===ticket.home&&o.round===ticket.round)
   if((ticket&&!offer)||(role==='driver'&&!s.stops))throw invalid()
   if(command){
     if(command.rev!==row.rev)throw stale()
     const rematching=['reserve','decline','withdraw','unavailable'].includes(command.action)
     act(s,role,command.action,offer,rematching?reservedElsewhere(row.owner):new Set(),command.itemId)
     if(command.action==='unavailable'){
       // Extend the series by one for this loss while we have the owner key.
       const ensure=db.prepare('INSERT OR IGNORE INTO reviews VALUES(?,?,?,?)')
       for(const h of s.homes){
         const round=s.homes.length+s.losses.length-1
         ensure.run(digest(invite(key,{id:h.id,round})),row.owner,h.id,round)
       }
     }
     if(saveReview.run(JSON.stringify(s),row.owner,row.rev,Date.now()).changes!==1)throw stale()
     return view(key)
   }
   const base={role,phase:s.phase,cancelled:!!s.cancelled,rev:row.rev,expires:row.expires}
   if(ticket)return {...base,offer:receipt(offer,s.fee)}
   if(s.stops)return {...base,...routeView(s),...(role==='owner'?{driver:driverKey(key)}:{})}
   return {...base,excluded:s.excluded??0,stock:s.items.filter(i=>i.available).length,homes:s.homes.length,
     unfilled:s.homes.filter(h=>s.losses?.some(l=>l.home===h.id)&&!s.offers.some(o=>o.id===h.id)).map(h=>h.name),
     offers:s.offers.map(o=>{
       const bill=receipt(o,s.fee)
       bill.items.forEach((item,i)=>{item.id=o.items[i].id})
       return {...bill,link:invite(key,o),changed:o.round>0}
     })}
 }
 return {view,create}
}
