import {createHash, createHmac, randomBytes} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {initial, snapshot, transition} from './plan.mjs'
import {commandFor, projectFor} from './access.mjs'

const hash=s=>createHash('sha256').update(s).digest('hex')
const invite=(key,round,role)=>createHmac('sha256',key).update(round+'/'+role).digest('hex')
const lifetime=7*24*3600*1000
export function failure(status,message){return Object.assign(new Error(message),{status})}

// One owner key per plan. The revision at which review begins identifies the invitation round.
export function openPlans(path){
 const db=new DatabaseSync(path)
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, body TEXT NOT NULL, round INTEGER NOT NULL, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS invitations (digest TEXT PRIMARY KEY, plan TEXT REFERENCES plans(id) ON DELETE CASCADE, role TEXT NOT NULL);`)
 const put=db.prepare('INSERT INTO plans VALUES (?,?,0,?)')
 const record=db.prepare('INSERT INTO invitations VALUES (?,?,?)')
 const lookup=db.prepare('SELECT p.*, i.role FROM invitations i JOIN plans p ON p.id=i.plan WHERE i.digest=? AND p.expires>?')
 const update=db.prepare('UPDATE plans SET body=?, round=? WHERE id=?')
 const invalidate=db.prepare("DELETE FROM invitations WHERE plan=? AND role!='owner'")
 function transact(work){
   db.exec('BEGIN IMMEDIATE')
   try{const value=work();db.exec('COMMIT');return value}
   catch(e){db.exec('ROLLBACK');throw e}
 }
 function create(input){
   const key=randomBytes(32).toString('hex')
   const id=hash(key)
   let s
   try{s=transition(initial(),{rev:0,action:'offer',width:input.width,depth:input.depth})}
   catch{throw failure(400,'Check both measurements.')}
   return transact(()=>{
     db.prepare('DELETE FROM plans WHERE expires<=?').run(Date.now())
     if(db.prepare('SELECT COUNT(*) AS n FROM plans').get().n>=500)throw failure(429,'Demo limit reached.')
     put.run(id,JSON.stringify(s),Date.now()+lifetime)
     record.run(id,id,'owner')
     return {key}
   })
 }
 function handle(key,msg){
   const row=lookup.get(hash(key),Date.now())
   if(!row)throw failure(404,'This invitation expired or was replaced.')
   const {role,id}=row
   let s=JSON.parse(row.body), round=row.round
   if(msg!==undefined){
     let cmd
     try{cmd=commandFor(role,s,msg)}catch{throw failure(403,'This link cannot do that.')}
     try{s=transition(s,cmd)}catch(e){throw failure(409,e.message)}
     if(cmd.action==='request'){
       round=s.rev
       invalidate.run(id)
       for(const {to} of snapshot(s).route)record.run(hash(invite(key,round,to)),id,to)
     }
     update.run(JSON.stringify(s),round,id)
   }
   const data=projectFor(role,snapshot(s))
   if(role!=='owner')return data
   const invites={}
   if(round&&s.phase!=='draft'){
     for(const {to} of data.route)invites[to]=invite(key,round,to)
   }
   return {...data,role,invites,expires:row.expires}
 }
 return {db,create,read:key=>handle(key),act:(key,msg)=>transact(()=>handle(key,msg)),close:()=>db.close()}
}
