import {initializeApp} from 'firebase/app'
import {getAuth,connectAuthEmulator,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,signInWithPopup,GoogleAuthProvider,sendPasswordResetEmail,sendEmailVerification,updateProfile,signOut as firebaseSignOut,type User as FirebaseUser} from 'firebase/auth'
import {getFirestore,connectFirestoreEmulator,doc,collection,onSnapshot,type Unsubscribe,type DocumentData} from 'firebase/firestore'
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions'
import {demoAction,seedDemo,type DemoState} from './demo'
import {emptyLeague,type Goal,type League,type LeagueData,type Member,type Match,type Player,type Role,type Season,type User} from './model'

const env=import.meta.env
const emulators=env.VITE_FIREBASE_EMULATORS==='true'
const config={
 apiKey:env.VITE_FIREBASE_API_KEY||(emulators?'demo-key':''),
 authDomain:env.VITE_FIREBASE_AUTH_DOMAIN||(emulators?'demo-liga-changuitas.firebaseapp.com':''),
 projectId:env.VITE_FIREBASE_PROJECT_ID||(emulators?'demo-liga-changuitas':''),
 storageBucket:env.VITE_FIREBASE_STORAGE_BUCKET,
 messagingSenderId:env.VITE_FIREBASE_MESSAGING_SENDER_ID,
 appId:env.VITE_FIREBASE_APP_ID||(emulators?'1:100:web:local':'')
}
export const configured=!!(config.apiKey&&config.authDomain&&config.projectId&&config.appId)
export const pilotEnabled=configured&&env.VITE_FIREBASE_PILOT==='true'
const app=configured?initializeApp(config):null
const auth=app?getAuth(app):null
const db=app?getFirestore(app):null
const functions=app&&!pilotEnabled?getFunctions(app,'us-central1'):null
if(emulators&&auth&&db){
 const host=env.VITE_FIREBASE_EMULATOR_HOST||'127.0.0.1'
 connectAuthEmulator(auth,'http://'+host+':9099',{disableWarnings:true})
 connectFirestoreEmulator(db,host,8080)
 if(functions)connectFunctionsEmulator(functions,host,5001)
}

const STORAGE_KEY='changuitas-demo-v1', MODE_KEY='changuitas-demo-mode'
function getLocal(key:string){try{return localStorage.getItem(key)}catch{return null}}
function setLocal(key:string,value:string){try{localStorage.setItem(key,value)}catch{/* El servidor no depende de almacenamiento local. */}}
let usingDemo=!configured&&getLocal(MODE_KEY)==='yes'
let demo:DemoState=loadDemo()
function loadDemo(){try{const raw=getLocal(STORAGE_KEY);if(raw)return JSON.parse(raw) as DemoState}catch{/* reiniciar demo dañada */}return seedDemo()}
export const demoMode=()=>usingDemo
const demoEvents=new EventTarget()
const modeEvents=new EventTarget()
function listen(target:EventTarget,name:string,cb:()=>void){target.addEventListener(name,cb);return ()=>target.removeEventListener(name,cb)}
window.addEventListener('storage',e=>{if(e.key===STORAGE_KEY&&usingDemo){demo=loadDemo();demoEvents.dispatchEvent(new Event('change'))}})
export function enterDemo(){if(configured)return;usingDemo=true;setLocal(MODE_KEY,'yes');setLocal(STORAGE_KEY,JSON.stringify(demo));modeEvents.dispatchEvent(new Event('mode'))}
function leaveDemo(){usingDemo=false;setLocal(MODE_KEY,'no');modeEvents.dispatchEvent(new Event('mode'))}
export function pilotFirestore(){
 if(!pilotEnabled||!db||!auth?.currentUser?.emailVerified)throw new Error('Entra con tu correo verificado para abrir la liga piloto.')
 return db
}
function missing():never{throw new Error('Firebase no está configurado. Puedes entrar a la demo.')}

type ErrorCallback=(error:Error)=>void
function errorText(e:unknown){
 const error=e as {code?:string,message?:string}
 const code=error?.code??''
 const specific:Record<string,string>={
  'auth/invalid-credential':'Correo o contraseña incorrectos.',
  'auth/email-already-in-use':'Ya existe una cuenta con ese correo.',
  'auth/weak-password':'Usa una contraseña de al menos seis caracteres.',
  'auth/invalid-email':'Revisa el correo electrónico.',
  'auth/popup-closed-by-user':'Cerraste la ventana de Google antes de entrar.',
  'auth/network-request-failed':'No se pudo conectar. Revisa tu conexión.',
  'permission-denied':'No tienes acceso a esta liga.',
  'functions/unauthenticated':'Inicia sesión nuevamente.',
  'functions/deadline-exceeded':'No hubo respuesta. Revisa el marcador antes de repetir.',
  'functions/unavailable':'No se pudo conectar. Revisa tu conexión.'
 }
 return new Error(specific[code]||(code==='functions/internal'?'No se pudo completar. Inténtalo de nuevo.':error?.message)||'No se pudo completar la acción.')
}
export type SessionUser=User & {pendingEmail?:string}
function userFrom(u:FirebaseUser,fields:DocumentData={}):SessionUser{
 return {uid:u.uid,...(!u.emailVerified?{pendingEmail:u.email||"tu correo"}:{}),name:fields.name||u.displayName||u.email?.split('@')[0]||'Jugador',nickname:fields.nickname||'',avatar:fields.avatar||u.photoURL||''}
}
export function watchUser(cb:(u:SessionUser|null)=>void):Unsubscribe{
 let access:Unsubscribe|undefined,profile:Unsubscribe|undefined, demoListener:Unsubscribe|undefined
 const bind=()=>{
  access?.();profile?.();demoListener?.()
  if(usingDemo){cb({...demo.user});demoListener=listen(demoEvents,'profile',()=>cb({...demo.user}));return}
  if(!auth||!db){queueMicrotask(()=>{if(!usingDemo)cb(null)});return}
  const firestore=db
  access=onAuthStateChanged(auth,u=>{
   profile?.()
   if(usingDemo)return
   if(!u){cb(null);return}
   cb(userFrom(u))
   if(!u.emailVerified||pilotEnabled)return
   profile=onSnapshot(doc(firestore,'users',u.uid),snap=>{if(!usingDemo)cb(userFrom(u,snap.data()))},()=>{})
  })
 }
 bind()
 const m=listen(modeEvents,'mode',bind)
 return ()=>{m();access?.();profile?.();demoListener?.()}
}
export function watchLeagues(cb:(l:League[])=>void,err:ErrorCallback):Unsubscribe{
 if(usingDemo){let alive=true;const emit=()=>{if(alive)cb(structuredClone(demo.leagues))};queueMicrotask(emit);const off=listen(demoEvents,'change',emit);return()=>{alive=false;off()}}
 if(!db||!auth?.currentUser?.emailVerified){let alive=true;queueMicrotask(()=>{if(alive)cb([])});return()=>{alive=false}}
 const firestore=db, uid=auth.currentUser.uid
 const sources=new Map<string,{unsubscribe:Unsubscribe;meta:{role:Role;playerId:string|null};league?:League}>()
 const emit=()=>cb([...sources.values()].flatMap(s=>s.league?[{...s.league,...s.meta}]:[]).sort((a,b)=>b.createdAt-a.createdAt||a.name.localeCompare(b.name,'es')))
 const index=onSnapshot(collection(firestore,'users',uid,'leagues'),snap=>{
  const ids=new Set(snap.docs.map(x=>x.id))
  for(const [id,source] of sources)if(!ids.has(id)){source.unsubscribe();sources.delete(id)}
  for(const record of snap.docs){
   const {role,playerId}=record.data() as {role:Role;playerId:string|null}
   const prev=sources.get(record.id)
   if(prev){prev.meta={role,playerId};continue}
   const id=record.id
   const source:{unsubscribe:Unsubscribe;meta:{role:Role;playerId:string|null};league?:League}={unsubscribe:()=>{},meta:{role,playerId}}
   sources.set(id,source)
   source.unsubscribe=onSnapshot(doc(firestore,'rooms',id),snap=>{
    const info=snap.data()
    source.league=info?{id,name:info.name,description:info.description||'',shield:info.shield||'⚽',createdAt:Number(info.createdAt)||0,...source.meta}:undefined
    emit()
   },e=>{source.league=undefined;emit();if(e.code!=='permission-denied')err(errorText(e))})
  }
  emit()
 },e=>err(errorText(e)))
 return()=>{index();sources.forEach(s=>s.unsubscribe())}
}
function normalizeMatch(id:string,data:DocumentData):Match{
 return {...data,id,goals:Array.isArray(data.goals)?data.goals as Goal[]:[]} as Match
}
export function watchLeague(leagueId:string,cb:(s:LeagueData)=>void,err:ErrorCallback):Unsubscribe{
 if(usingDemo){
  let alive=true
  const emit=()=>{if(!alive)return;const room=demo.rooms[leagueId];if(room&&demo.leagues.some(l=>l.id===leagueId))cb(structuredClone(room));else err(new Error('No tienes acceso a esta liga.'))}
  queueMicrotask(emit)
  const off=listen(demoEvents,'change',emit);return()=>{alive=false;off()}
 }
 if(!db){let active=true;queueMicrotask(()=>{if(active)err(new Error('Firebase no está configurado.'))});return()=>{active=false}}
 const firestore=db
 let live=true
 let data=emptyLeague()
 const fail=(e:Error)=>{if(live){data=emptyLeague();cb(data);err(errorText(e))}}
 const listenCollection=<K extends keyof LeagueData>(key:K,canonical:(id:string,d:DocumentData)=>LeagueData[K][number])=>
  onSnapshot(collection(firestore,'rooms',leagueId,key),snap=>{
   if(!live)return
   const values=snap.docs.map(x=>canonical(x.id,x.data())) as LeagueData[K]
   data={...data,[key]:values}
   cb(data)
  },e=>{if(key!=='members'||e.code!=='permission-denied')fail(e)})
 const subs=[
  listenCollection('players',(id,d)=>({...d,id}) as Player),
  listenCollection('matches',normalizeMatch),
  listenCollection('members',(id,d)=>({...d,id}) as Member),
  listenCollection('seasons',(id,d)=>({...d,id}) as Season)
 ]
 return()=>{live=false;subs.forEach(off=>off())}
}
export async function action<T=any>(name:string,payload:Record<string,unknown>={}):Promise<T>{
 if(usingDemo){
  // Usa la copia más reciente disponible cuando otra pestaña hizo cambios.
  const next=structuredClone(getLocal(STORAGE_KEY)?loadDemo():demo)
  const result=demoAction(next,name,payload)
  if(name!=='listInvites'&&name!=='myMvpVote'){
   demo=next;setLocal(STORAGE_KEY,JSON.stringify(demo))
   demoEvents.dispatchEvent(new Event('change'))
   if(name==='saveProfile')demoEvents.dispatchEvent(new Event('profile'))
  }
  return result as T
 }
 if(!functions)return missing()
 if(!auth?.currentUser?.emailVerified)throw new Error('Verifica tu correo antes de continuar.')
 try{
  const res=await httpsCallable<Record<string,unknown>,T>(functions,'leagueAction')({...payload,action:name})
  return res.data
 }catch(e){throw errorText(e)}
}
export async function signIn(email:string,password:string){if(!auth)return missing();if(usingDemo)leaveDemo();try{await signInWithEmailAndPassword(auth,email.trim(),password)}catch(e){throw errorText(e)}}
export async function register(email:string,password:string,name:string){
 if(!auth)return missing()
 if(usingDemo)leaveDemo()
 try{
  const {user}=await createUserWithEmailAndPassword(auth,email.trim(),password)
  await updateProfile(user,{displayName:name.trim()})
  auth.languageCode='es'
  await sendEmailVerification(user)
 }catch(e){throw errorText(e)}
}
export async function resendVerification(){
 const user=auth?.currentUser
 if(!auth||!user)throw new Error('Vuelve a iniciar sesión.')
 auth.languageCode='es'
 try{await sendEmailVerification(user)}catch(e){throw errorText(e)}
}
export async function checkVerification(){
 const user=auth?.currentUser
 if(!user)throw new Error('Vuelve a iniciar sesión.')
 try{
  await user.reload()
  if(!user.emailVerified)throw new Error('Todavía no aparece confirmado. Abre el enlace del correo y vuelve a intentar.')
  await user.getIdToken(true)
  modeEvents.dispatchEvent(new Event('mode'))
 }catch(e){throw errorText(e)}
}
export async function signInGoogle(){
 if(!auth)return missing();if(usingDemo)leaveDemo()
 try{await signInWithPopup(auth,new GoogleAuthProvider())}catch(e){throw errorText(e)}
}
export async function resetPassword(email:string){if(!auth)return missing();try{await sendPasswordResetEmail(auth,email.trim())}catch(e){throw errorText(e)}}
export async function signOut(){
 const wasDemo=usingDemo
 if(auth?.currentUser)await firebaseSignOut(auth)
 if(wasDemo)leaveDemo()
}
