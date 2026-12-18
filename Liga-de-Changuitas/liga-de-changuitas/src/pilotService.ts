
import {addDoc,collection,doc,getDocFromServer,limit,onSnapshot,orderBy,query,runTransaction,serverTimestamp,setDoc,Timestamp,type DocumentData} from 'firebase/firestore'
import {pilotFirestore} from './service'
import type {User} from './model'

export type PilotPlayer={id:string;name:string}
type Format=5|6|7
type Team='a'|'b'
type PilotGoal={team:Team;playerId:string}
export type PilotMatch={id:string;format:Format;a:string[];b:string[];state:'live'|'final';goals:PilotGoal[];createdAt:number}
export type PilotState={admin:boolean;member:boolean;players:PilotPlayer[];matches:PilotMatch[]}
const freshState=():PilotState=>({admin:false,member:false,players:[],matches:[]})
const readable=(e:unknown,fallback:string)=>{
 const err=e as {code?:string,message?:string}
 if(err.code==='permission-denied')return new Error(fallback)
 if(err.code==='unavailable')return new Error('No hay conexión. Inténtalo otra vez cuando vuelvas a estar en línea.')
 return e instanceof Error?e:new Error(fallback)
}
function validateName(name:string){
 const clean=name.trim().slice(0,60)
 if(!clean)throw new Error('Escribe un nombre.')
 return clean
}
function invitationToken(value:string){
 let raw=value.trim()
 try{raw=new URL(raw).searchParams.get('invite')||''}catch{/* También admite el código solo. */}
 if(!/^[0-9a-f]{32}$/.test(raw.toLowerCase()))throw new Error('Revisa el código o pega el enlace de invitación completo.')
 return raw.toLowerCase()
}
async function enroll(user:User,joinCode:string){
 const db=pilotFirestore()
 const member=doc(db,'pilotMembers',user.uid)
 const player=doc(db,'pilotPlayers',user.uid)
 await runTransaction(db,async tx=>{
   if((await tx.get(member)).exists())return
   const name=validateName(user.name||'Jugador')
   tx.set(member,{name,joinCode})
   tx.set(player,{name})
 })
}
function toMatch(id:string,d:DocumentData):PilotMatch{
 return {id,format:d.format,a:d.a,b:d.b,state:d.state,goals:d.goals,createdAt:d.createdAt?.toMillis?.()??0}
}
export function watchPilot(user:User,cb:(s:PilotState)=>void,err:(e:Error)=>void){
 const db=pilotFirestore()
 let active=true
 let state=freshState()
 let leagueSubs:(()=>void)[]=[]
 let membership:(()=>void)|undefined
 const emit=()=>{if(active)cb({...state})}
 const closeLeague=()=>{leagueSubs.forEach(stop=>stop());leagueSubs=[]}
 const fail=(e:unknown)=>{
  if(!active)return
  closeLeague();state=freshState();emit()
  err(readable(e,'La liga piloto no está disponible para esta cuenta.'))
 }
 async function subscribe(){
  try{
   const cfg=await getDocFromServer(doc(db,'pilotConfig','access')).catch((e:unknown)=>{
    if((e as {code?:string}).code==='permission-denied')return null
    throw e
   })
   if(!active)return
   if(cfg?.data()?.enabled===true){
    await enroll(user,'')
    if(!active)return
    state.admin=true
   }
   membership=onSnapshot(doc(db,'pilotMembers',user.uid),{includeMetadataChanges:true},s=>{
    if(!active)return
    if(s.metadata.fromCache)return
    if(!s.exists()){
      closeLeague();state={...freshState(),admin:state.admin};emit();return
    }
    if(!state.member){
     state.member=true
     leagueSubs=[
      onSnapshot(query(collection(db,'pilotPlayers'),limit(80)),roster=>{
        if(!active)return
        state.players=roster.docs.map(x=>({id:x.id,name:String(x.data().name)})).sort((a,b)=>a.name.localeCompare(b.name,'es'));emit()
      },fail),
      onSnapshot(query(collection(db,'pilotMatches'),orderBy('createdAt','desc'),limit(30)),results=>{
        if(!active)return
        state.matches=results.docs.map(x=>toMatch(x.id,x.data()));emit()
      },fail)
     ]
    }
    emit()
   },fail)
  }catch(e){fail(e)}
 }
 void subscribe()
 return ()=>{active=false;membership?.();closeLeague()}
}
export async function joinPilot(user:User,code:string){
 try{await enroll(user,invitationToken(code))}
 catch(e){throw readable(e,'El código no está disponible. Pide uno nuevo al administrador.')}
}
export async function invitePilot(){
 const code=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
 const db=pilotFirestore()
 await setDoc(doc(db,'pilotInvites',code),{enabled:true,expiresAt:Timestamp.fromMillis(Date.now()+48*60*60*1000)})
 return code
}
export async function addPilotPlayer(name:string){
 await addDoc(collection(pilotFirestore(),'pilotPlayers'),{name:validateName(name)})
}
export async function startPilotMatch(format:Format,a:string[],b:string[]){
 if(![5,6,7].includes(format)||a.length!==format||b.length!==format||new Set([...a,...b]).size!==format*2)
  throw new Error('Selecciona jugadores distintos y completa ambos equipos.')
 await addDoc(collection(pilotFirestore(),'pilotMatches'),{format,a,b,state:'live',goals:[],createdAt:serverTimestamp()})
}
export async function recordPilotGoal(matchId:string,team:Team,playerId:string){
 const db=pilotFirestore(),ref=doc(db,'pilotMatches',matchId)
 await runTransaction(db,async tx=>{
  const s=await tx.get(ref)
  if(!s.exists())throw new Error('El partido no está disponible.')
  const m=toMatch(s.id,s.data())
  if(m.state!=='live')throw new Error('El partido ya está cerrado.')
  if(!m[team].includes(playerId))throw new Error('Ese jugador no está en ese equipo.')
  if(m.goals.length>=16)throw new Error('Llegaste al máximo de goles del partido piloto.')
  tx.update(ref,{goals:[...m.goals,{team,playerId}]})
 })
}
export async function finishPilotMatch(matchId:string){
 const db=pilotFirestore(),ref=doc(db,'pilotMatches',matchId)
 await runTransaction(db,async tx=>{
  const s=await tx.get(ref)
  if(!s.exists())throw new Error('El partido no está disponible.')
  if(s.data().state==='live')tx.update(ref,{state:'final'})
 })
}
