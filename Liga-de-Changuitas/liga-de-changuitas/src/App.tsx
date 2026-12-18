import React, { useEffect, useRef, useState } from 'react'
import { ArrowDownUp, ArrowLeft, ArrowRight, CalendarDays, Check, CircleHelp, Clipboard, Clock3, Flag, Goal as GoalIcon, House, LockKeyhole, LogOut, MapPin, Menu, Plus, Search, Settings, Share2, ShieldCheck, Trophy, Undo2, UserRound, Users, WifiOff, X } from 'lucide-react'
import type { FormEvent, ReactNode } from 'react'
import type { User, League, Player, Match, Goal, Season, LeagueData } from './model'
import { score, ranking } from './model'
import { configured, watchUser, watchLeagues, watchLeague, action, signIn, register, resetPassword, signOut, enterDemo, demoMode, checkVerification, resendVerification, pilotEnabled, type SessionUser } from './service'
import { brand } from './brand'
import VotePanel from './VotePanel'
import PilotLeague from './PilotLeague'
import './styles.css'

const BRAND = brand.name
const MOTTO = brand.slogan
const COLORS = [['#181b20','Negro'],['#f3f5f7','Blanco'],['#ef4458','Rojo'],['#3979ff','Azul'],['#1db865','Verde'],['#ffdf55','Amarillo'],['#ff8e45','Naranjo'],['#8057e8','Morado'],['#ed79ab','Rosado'],['#8592a4','Gris'],['#5ccff4','Celeste'],['multicolor','Multicolor']] as const
const SHIELDS=['⚽','🏆','🦁','🐺','🦅','🔥','⚡','🌙','⛰️','🇨🇱']
type View = 'overview' | 'new' | 'live' | 'players' | 'ranking' | 'history' | 'match' | 'player' | 'admin'
type Route = {league?:string; view:View; match?:string; player?:string}
const DialogNotice = React.createContext<ReactNode>(null)
type Operation = (work:()=>Promise<unknown>, success?:string)=>Promise<boolean>
const fmt = new Intl.DateTimeFormat('es-CL',{dateStyle:'medium', timeStyle:'short'})
const num = (n:number)=>Number.isFinite(n)?n.toLocaleString('es-CL',{maximumFractionDigits:2}):'0'
const colorsName = (color:string)=>COLORS.find(([v])=>v===color)?.[1]??'Personalizado'
const labelRole = (role:League['role'])=>({admin:'Admin',scorer:'Anotador',player:'Jugador'})[role]
const errorText = (e:unknown) => {
  if(typeof e==='string')return e
  const err=e as {code?:string;message?:string}
  const code=err?.code?.split('/').at(-1)
  if (['invalid-credential','wrong-password','user-not-found'].includes(code??'')) return 'El correo o la contraseña no coinciden.'
  if(code==='email-already-in-use') return 'Ese correo ya tiene una cuenta.'
  if(code==='weak-password') return 'Usa una contraseña de al menos 6 caracteres.'
  if(code==='permission-denied') return err?.message && !/missing or insufficient permissions/i.test(err.message)?err.message:'No tienes permiso para hacer eso.'
  if(code==='unavailable'||code==='network-request-failed') return 'No hay conexión. Vuelve a intentar cuando estés en línea.'
  if(code==='internal') return 'No se pudo completar la acción. Revisa la conexión e inténtalo de nuevo.'
  return err?.message || 'No se pudo completar. Inténtalo de nuevo.'
}
function getRoute():Route {
  const p=new URLSearchParams(location.search), view=p.get('vista')
  return {league:p.get('liga')||undefined,view: (['overview','new','live','players','ranking','history','match','player','admin'] as string[]).includes(view??'')?view as View:'overview',match:p.get('partido')||undefined,player:p.get('jugador')||undefined}
}
function urlFor(r:Route|undefined, invite?:string) {
  const u=new URL(location.pathname,location.origin)
  if(invite)u.searchParams.set('invite',invite)
  if(r?.league)u.searchParams.set('liga',r.league)
  if(r && r.view!=='overview')u.searchParams.set('vista',r.view)
  if(r?.match)u.searchParams.set('partido',r.match)
  if(r?.player)u.searchParams.set('jugador',r.player)
  return u.toString()
}
function shareWhatsapp(text:string){window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener,noreferrer')}
function shareLeague(league:string,view:View, match?:string,player?:string) {
  shareWhatsapp('Te comparto un enlace de Liga de Changuitas. Solo pueden abrirlo quienes pertenecen a esta liga.\n'+urlFor({league,view,match,player}))
}
function initials(name:string){return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'?' }
function BrandLogo({size=44}:{size?:number}) {return <img className="app-brand-logo" src={import.meta.env.BASE_URL+"icons/changuitas-logo-v2.png"} alt="" width={size} height={size} draggable={false}/>}

function TacticsBoard() {
  return <svg className="tactics-board" viewBox="0 0 320 160" aria-hidden="true" focusable="false">
    <rect x="22" y="17" width="276" height="126" rx="2" fill="none" stroke="currentColor" />
    <path d="M160 17v126M22 43h49v74H22m276-74h-49v74h49M22 61h19v38H22m276-38h-19v38h19" fill="none" stroke="currentColor" />
    <circle cx="160" cy="80" r="24" fill="none" stroke="currentColor" />
    <circle cx="160" cy="80" r="2" fill="currentColor" />
    <path className="passing-line" d="M82 110Q116 55 148 57T229 44m-7-4 7 4-5 6" fill="none" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" />
    <circle className="player-dot" cx="82" cy="110" r="7" />
    <circle className="player-dot" cx="148" cy="57" r="7" />
    <circle className="player-dot" cx="206" cy="107" r="7" />
    <circle className="ball-dot" cx="236" cy="42" r="5" />
  </svg>
}

function Avatar({name,avatar}:{name:string;avatar?:string}) {
  const emblem=avatar && !/[:/.]/.test(avatar)?Array.from(avatar).slice(0,2).join(''):''
  return <span className="avatar" aria-hidden="true">{emblem||initials(name)}</span>
}
function safeImage(value:string):string {try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
function Badge({shield,name}:{shield:string;name:string}) {
  const image=safeImage(shield),[failed,setFailed]=useState(false)
  useEffect(()=>setFailed(false),[image])
  return <span className="crest" aria-hidden="true">{image&&!failed?<img src={image} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:SHIELDS.includes(shield)?shield:initials(name)}</span>
}
function IconButton({children,label,onClick}:{children:ReactNode;label:string;onClick:()=>void}) {return <button className="icon-btn" aria-label={label} title={label} onClick={onClick}>{children}</button>}
function Empty({title,children}:{title:string;children:ReactNode}) {return <div className="empty"><GoalIcon size={29}/><h3>{title}</h3><p>{children}</p></div>}
function Offline() {
  const [online,setOnline]=useState(navigator.onLine)
  useEffect(()=>{const f=()=>setOnline(navigator.onLine);window.addEventListener('online',f);window.addEventListener('offline',f);return()=>{window.removeEventListener('online',f);window.removeEventListener('offline',f)}},[])
  return !online?<div className="offline" role="status"><WifiOff size={17}/> Sin conexión. {demoMode()?'La demo funciona en este dispositivo.':'Los cambios en ligas reales necesitan internet.'}</div>:null
}
function Modal({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null), id=React.useId(), notice=React.useContext(DialogNotice)
  useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[])
  return <dialog ref={ref} aria-labelledby={id} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)onClose()}}}><div className="dialog-head"><h2 id={id}>{title}</h2><IconButton label="Cerrar" onClick={onClose}><X size={21}/></IconButton></div>{notice}{children}</dialog>
}
function Confirm({title,description,button,onClose,onConfirm,busy=false}:{title:string;description:string;button:string;onClose:()=>void;onConfirm:()=>void;busy?:boolean}){return <Modal title={title} onClose={onClose}><p className="muted">{description}</p><div className="actions"><button className="btn outline" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy} onClick={onConfirm}>{button}</button></div></Modal>}
function LeagueForm({initial,busy,submit}:{initial?:League;busy:boolean;submit:(fields:{name:string;description:string;shield:string})=>void}) {
  const [shield,setShield]=useState(SHIELDS.includes(initial?.shield||'')?initial!.shield:'⚽'),[image,setImage]=useState(safeImage(initial?.shield||'')),[showImage,setShowImage]=useState(Boolean(image))
  return <form className="form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);submit({name:String(f.get('name')).trim(),description:String(f.get('description')).trim(),shield:showImage&&image?image.trim():shield})}}>
    <label>Nombre de la liga<input name="name" required maxLength={60} defaultValue={initial?.name} placeholder="Ej. Fútbol de los panas"/></label>
    <label>Descripción <span className="muted">(opcional)</span><textarea name="description" maxLength={180} placeholder="Ej. Todos los martes" defaultValue={initial?.description}/></label>
    <fieldset><legend>Escudo</legend><div className="shield-options">{SHIELDS.map(x=><button key={x} type="button" className={x===shield?'chosen':''} aria-pressed={x===shield} aria-label={'Escudo '+x} onClick={()=>{setShield(x);setShowImage(false)}}>{x}</button>)}</div></fieldset>
    <button type="button" className="text-button" aria-expanded={showImage} onClick={()=>setShowImage(!showImage)}>{showImage?'Usar un icono':'Usar una imagen propia'}</button>
    {showImage&&<label>Enlace HTTPS del escudo<input name="shieldImage" type="url" pattern="https://.+" maxLength={400} value={image} onChange={e=>setImage(e.target.value)} placeholder="https://…"/><small className="muted">El navegador de los miembros cargará la imagen desde ese enlace.</small></label>}
    <button className="btn primary wide" disabled={busy}>{initial?'Guardar cambios':'Crear liga'} <ArrowRight size={18}/></button>
  </form>
}
const welcomeFeatures = [
  {label:'01 / ORGANIZA', title:'Tu propia liga', detail:'Crea una liga privada e invita a tus amigos.', Icon:Users, style:'squad'},
  {label:'02 / JUEGA', title:'Goles al toque', detail:'Arma los equipos y anota cada gol con un toque.', Icon:GoalIcon, style:'pitch'},
  {label:'03 / REVISA', title:'El ranking', detail:'Ve quién lidera y vuelve a los resultados.', Icon:Trophy, style:'ranking'},
] as const
function WelcomeFeatures(){
  return <>
    <section className="welcome-features" id="como-se-juega" aria-labelledby="welcome-features-title">
      <p className="eyebrow">FÚTBOL ENTRE AMIGOS</p>
      <h2 id="welcome-features-title">De la cancha<br/>al marcador.</h2>
      <div className="feature-grid">{welcomeFeatures.map(({label,title,detail,Icon,style})=><article key={title} className="feature-card">
        <div className={'feature-visual '+style} aria-hidden="true"><Icon size={55} strokeWidth={1.55}/></div>
        <p className="feature-label">{label}</p><h3>{title}</h3><p className="muted">{detail}</p>
      </article>)}</div>
    </section>
    <section className="welcome-kickoff" aria-labelledby="welcome-kickoff-title">
      <div className="kickoff-copy"><p className="eyebrow">PREPARA EL PRÓXIMO PARTIDO</p><h2 id="welcome-kickoff-title">Que ruede<br/>la pelota.</h2><p>Juega 5, 6 o 7 por lado. Elige las camisetas y guarda el resultado de cada partido.</p><a className="btn kickoff-link" href="#empezar">Ir al inicio <ArrowRight size={18}/></a></div>
      <div className="kickoff-photo" aria-hidden="true"><span className="kickoff-tag">5 · 6 · 7<br/>por lado</span></div>
    </section>
  </>
}

function Welcome({run,busy,invite}:{run:Operation;busy:boolean;invite:string}) {
  const [mode,setMode]=useState<'signin'|'register'|'reset'>('signin')
  const [access,setAccess]=useState(()=>new URLSearchParams(location.search).has('acceso'))
  const standalone=window.matchMedia('(display-mode: standalone)').matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone)
  const showAccess=configured||access||standalone||Boolean(invite)
  const login=mode==='signin', create=mode==='register'
  const title=login?'Ingresar':create?'Crear cuenta':'Recuperar contraseña'
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if(!configured||busy)return
    const f=new FormData(e.currentTarget),email=String(f.get('email')),pass=String(f.get('password')||'')
    void (mode==='reset'?run(()=>resetPassword(email),'Si la cuenta existe, te llegará un enlace por correo.'):create?run(()=>register(email,pass,String(f.get('name')))):run(()=>signIn(email,pass)))
  }
  if(showAccess)return <main className="account-entry">
    <div className="account-entry-top">
      {!configured&&!standalone&&!invite&&<button type="button" className="account-back" onClick={()=>{setAccess(false);setMode('signin');const u=new URL(location.href);u.searchParams.delete('acceso');history.replaceState({},'',u)}}><ArrowLeft size={18}/> Volver a la portada</button>}
      {!configured&&<button type="button" className="account-guest" onClick={enterDemo}><b>Probar sin cuenta</b><small>Demo en este dispositivo</small></button>}
    </div>
    <section className="account-panel" aria-labelledby="access-heading">
      <div className="account-intro">
        <BrandLogo size={82}/>
        <p className="account-eyebrow">FÚTBOL ENTRE AMIGOS</p>
        <h1 id="access-heading">Bienvenido a Liga de Changuitas</h1>
        <p className="muted">Entra con tu cuenta para ver tus ligas privadas.</p>
      </div>
      {invite&&<p className="info"><LockKeyhole size={18}/> Tienes una invitación para unirte a una liga.</p>}
      {!configured&&<p className="account-status" id="access-status">El acceso con cuenta todavía no está habilitado. Puedes probar la demo sin ingresar ningún dato.</p>}
      {mode!=='reset'&&<div className="account-toggle" role="group" aria-label="Elegir ingreso o registro">
        <button type="button" onClick={()=>setMode('signin')} aria-pressed={login} disabled={busy}>Ingresar</button>
        <button type="button" onClick={()=>setMode('register')} aria-pressed={create} disabled={busy}>Crear cuenta</button>
      </div>}
      {mode==='reset'&&<h2 className="account-subtitle">Recupera tu contraseña</h2>}
      <form className="form account-form" onSubmit={submit} aria-describedby={!configured?'access-status':undefined}>
        <fieldset className="account-fields" disabled={!configured||busy}>
          {create&&<label>Nombre<input name="name" required maxLength={60} autoComplete="name" placeholder="Tu nombre"/></label>}
          <label>Correo<input name="email" type="email" required autoComplete="email" placeholder="tu@correo.cl"/></label>
          {mode!=='reset'&&<label>Contraseña<input name="password" type="password" required minLength={6} autoComplete={create?'new-password':'current-password'} placeholder="Tu contraseña"/></label>}
          <button className="btn primary wide" type="submit">{mode==='reset'?'Enviar enlace':title} <ArrowRight size={18}/></button>
        </fieldset>
      </form>
      {create&&configured&&<p className="muted small-text">Te enviaremos un enlace para verificar tu correo.</p>}
      {configured&&login&&<button type="button" className="text-button account-reset" disabled={busy} onClick={()=>setMode('reset')}>Olvidé mi contraseña</button>}
      {mode==='reset'&&<button type="button" className="text-button account-reset" disabled={busy} onClick={()=>setMode('signin')}>Volver a ingresar</button>}
    </section>
  </main>
  return <main className="welcome shell">
    <div className="welcome-intro"><div className="welcome-copy"><BrandLogo size={44}/><p className="eyebrow"><span/> TU CLUB ENTRE AMIGOS</p><h1>Liga de<br/><em>Changuitas</em></h1><p className="slogan">{MOTTO}</p><p className="muted">Ligas privadas, equipos que cambian y goles que quedan registrados.</p><div className="welcome-hero-actions"><button className="btn primary" onClick={()=>setAccess(true)}>Ingresar <ArrowRight size={18}/></button><button className="btn hero-secondary" onClick={enterDemo}>Probar demo</button></div></div></div>
    <WelcomeFeatures/>
    <div className="card auth-card" id="empezar" tabIndex={-1}>
      <h2>Bienvenido a Liga de Changuitas</h2><p className="muted">Crea una liga, anota goles y consulta el ranking con datos de ejemplo.</p>
      <button className="btn primary wide" onClick={()=>setAccess(true)}>Ver pantalla de acceso <ArrowRight size={18}/></button><small className="muted">La demo guarda datos solo en este navegador.</small>
    </div>
  </main>
}

function useLeague(id:string,role:League['role']) {
  const [data,setData]=useState<LeagueData|null>(null),[err,setErr]=useState('')
  useEffect(()=>{setData(null);setErr('');return watchLeague(id,setData,e=>{setErr(errorText(e));setData(null)})},[id,role])
  return {data,err}
}
function LeagueCard({league,open}:{league:League;open:()=>void}) {
  const {data,err}=useLeague(league.id,league.role)
  const closed=data?.matches.filter(m=>m.status==='final')
  const mine=data?ranking(data.players,data.matches).find(x=>x.player.id===league.playerId):undefined
  return <button className="card league-card" onClick={open}>
    <span className="league-card-head"><Badge shield={league.shield} name={league.name}/><span><strong>{league.name}</strong><small><LockKeyhole size={12}/> Liga privada · {labelRole(league.role)}</small></span><ArrowRight className="push" size={20}/></span>
    <span className="league-meta"><span><Users size={15}/> {data?data.players.filter(p=>p.active).length:'—'} jugadores</span><span><CalendarDays size={15}/> {closed?.length??'—'} partidos</span></span>
    {err?<small className="muted">Las estadísticas no están disponibles.</small>:<span className="league-stat"><span><b>{mine?.goals??(data?'0':'—')}</b> Mis goles</span><span><b>{mine?.played??(data?'0':'—')}</b> Jugados</span><span><b>{mine&&mine.played>0?'#'+mine.position:'—'}</b> Mi puesto</span></span>}
  </button>
}
function Home({user,leagues,loading,open,create,join}:{user:User;leagues:League[];loading:boolean;open:(id:string)=>void;create:()=>void;join:()=>void}) {
  return <>
    <section className="home-hero"><div><p className="eyebrow"><span/> CAMARÍN</p><h1>Mis ligas</h1><p>Hola, <strong>{user.nickname||user.name||'crack'}</strong>. Elige dónde se juega hoy.</p></div><TacticsBoard/></section>
    <div className="onboard-actions"><button className="btn primary" onClick={create}><Plus size={21}/> Crear liga</button><button className="btn outline" onClick={join}><LockKeyhole size={18}/> Unirse a una liga</button></div>
    <div className="section-title"><h2>Tus ligas</h2><span>{leagues.length} {leagues.length===1?'liga':'ligas'}</span></div>
    {loading?<p className="info" role="status">Cargando tus ligas…</p>:leagues.length?<div className="league-grid">{leagues.map(l=><LeagueCard key={l.id} league={l} open={()=>open(l.id)}/>)}</div>:<Empty title="Tu primera liga empieza acá">Crea una liga para tus amigos o usa un enlace de invitación.</Empty>}
  </>
}
function Jersey({color,size=26}:{color:string;size?:number}) {
  const id=React.useId(),multi=color==='multicolor',safe=/^#[0-9a-f]{6}$/i.test(color)?color:'#8a94a6'
  return <svg viewBox="0 0 32 32" width={size} height={size} role="img" aria-label={'Camiseta '+colorsName(color)}><defs><pattern id={id} width="12" height="12" patternUnits="userSpaceOnUse"><rect width="4" height="12" fill="#f4b829"/><rect x="4" width="4" height="12" fill="#6c52eb"/><rect x="8" width="4" height="12" fill="#27c884"/></pattern></defs><path d="M10 4l3-1c1 4 5 4 6 0l3 1 8 5-4 8-4-2v13H10V15l-4 2-4-8z" fill={multi?'url(#'+id+')':safe} stroke="#95a2b7" strokeWidth="1.2"/></svg>
}
function Scoreboard({match}:{match:Match}) {
  const s=score(match)
  return <div className="score" aria-label={'Equipo A '+s.a+', equipo B '+s.b}>
    <div><Jersey color={match.colorA} size={34}/><b>Equipo A</b></div><strong>{s.a}<i>:</i>{s.b}</strong><div><Jersey color={match.colorB} size={34}/><b>Equipo B</b></div>
  </div>
}
function MatchCard({m,open}:{m:Match;open:()=>void}) {
  const s=score(m)
  return <button className="match-card card" onClick={open}>
    <span className="match-meta"><span>{fmt.format(m.when)}</span><span className={m.status==='live'?'pill live':'pill'}>{m.status==='live'?'En vivo':m.format+' vs. '+m.format}</span></span>
    <Scoreboard match={m}/><span className="match-meta"><span>{m.venue||'Cancha sin indicar'}</span><span>{m.status==='final'?(s.a===s.b?'Empate':s.a>s.b?'Ganó equipo A':'Ganó equipo B'):'Ver marcador'} <ArrowRight size={15}/></span></span>
  </button>
}
function colorClash(a:string,b:string){
  if(a===b)return true
  if(!/^#[0-9a-f]{6}$/i.test(a)||!/^#[0-9a-f]{6}$/i.test(b))return false
  const diff=[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)-parseInt(b.slice(i,i+2),16))
  return Math.hypot(...diff)<72
}
function TeamColor({team,color,set}:{team:string;color:string;set:(v:string)=>void}){
  return <fieldset className="color-choice"><legend>Equipo {team}</legend><Jersey color={color} size={44}/><label className="sr-only" htmlFor={'color-'+team}>Color del equipo {team}</label><select id={'color-'+team} value={COLORS.some(([v])=>v===color)?color:'custom'} onChange={e=>set(e.target.value==='custom'?'#624fc2':e.target.value)}>{COLORS.map(([v,n])=><option key={v} value={v}>{n}</option>)}<option value="custom">Personalizado</option></select>{!COLORS.some(([v])=>v===color)&&<input aria-label={'Color personalizado del equipo '+team} type="color" value={color} onChange={e=>set(e.target.value)}/>}</fieldset>
}
function NewMatch({league,data,busy,run,done}:{league:League;data:LeagueData;busy:boolean;run:Operation;done:(m:string)=>void}) {
  const [format,setFormat]=useState<5|6|7>(5),[step,setStep]=useState(1),[chosen,setChosen]=useState<string[]>([]),[a,setA]=useState<string[]>([]),[colorA,setAColor]=useState('#3979ff'),[colorB,setBColor]=useState('#ef4458'),[venue,setVenue]=useState(''),[locationText,setLocation]=useState(''),[when,setWhen]=useState(''),[seasonId,setSeason]=useState(''),[adding,setAdding]=useState(false),[details,setDetails]=useState(false)
  const selected=data.players.filter(p=>p.active&&chosen.includes(p.id)), b=chosen.filter(p=>!a.includes(p))
  const live=data.matches.find(m=>m.status==='live')
  function choose(id:string){if(chosen.includes(id)){setChosen(x=>x.filter(y=>y!==id));setA(x=>x.filter(y=>y!==id));return}if(chosen.length>=format*2)return;setChosen(x=>[...x,id]);if(a.length<format)setA(x=>[...x,id])}
  function randomize(){const v=[...chosen];for(let i=v.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[v[i],v[j]]=[v[j],v[i]]}setA(v.slice(0,format))}
  function reuse(){const last=[...data.matches].sort((x,y)=>y.when-x.when).find(m=>m.status==='final'&&m.format===format&&[...m.a,...m.b].every(id=>data.players.some(p=>p.active&&p.id===id)));if(last){setChosen([...last.a,...last.b]);setA(last.a);setAColor(last.colorA);setBColor(last.colorB);setVenue(last.venue);setLocation(last.location)}}
  const valid=selected.length===format*2&&a.length===format&&b.length===format
  if(live)return <><p className="info"><Clock3 size={18}/> Ya hay un partido en vivo.</p><MatchCard m={live} open={()=>done(live.id)}/></>
  return <section>
    <div className="section-title"><h2>Nuevo partido</h2><span className="pill">Paso {step} de 3</span></div>
    {step===1?<div className="card form block"><h3>1. Elige el formato</h3><div className="formats">{([5,6,7] as const).map(f=><button key={f} className={f===format?'chosen':''} aria-pressed={f===format} onClick={()=>{setFormat(f);setChosen([]);setA([])}}><strong>{f} vs. {f}</strong><small>{f*2} jugadores</small></button>)}</div><button className="btn primary wide" onClick={()=>setStep(2)}>Elegir jugadores <ArrowRight size={18}/></button></div>:null}
    {step===2&&<div className="stack">
      <div className="card block"><div className="section-title"><h3>2. Forma los equipos</h3><span className="pill">{selected.length}/{format*2} elegidos</span></div>
      <div className="actions compact">{data.matches.some(m=>m.status==='final'&&m.format===format&&[...m.a,...m.b].every(id=>data.players.some(p=>p.active&&p.id===id)))&&<button className="btn outline" onClick={reuse}>Repetir última formación</button>}
      {league.role==='admin'&&<button className="btn outline" onClick={()=>setAdding(true)}><Plus size={17}/> Agregar invitado</button>}</div>
      <div className="roster-select">{data.players.filter(p=>p.active).map(p=><button key={p.id} aria-pressed={chosen.includes(p.id)} className={chosen.includes(p.id)?'chosen':''} onClick={()=>choose(p.id)} disabled={!chosen.includes(p.id)&&chosen.length===format*2}>{chosen.includes(p.id)?<Check size={15}/>:<Plus size={15}/>} {p.name}</button>)}</div>
      {!data.players.some(p=>p.active)&&<p className="muted">Agrega jugadores antes de armar los equipos.</p>}</div>
      <div className="card block"><div className="section-title"><h3>Equipos y camisetas</h3><button className="btn outline small" disabled={selected.length!==format*2} onClick={randomize}><ArrowDownUp size={16}/> Sortear</button></div>
      <div className="teams"><TeamColor team="A" color={colorA} set={setAColor}/><TeamColor team="B" color={colorB} set={setBColor}/></div>
      {colorClash(colorA,colorB)&&<p className="info">Los colores se parecen. Elige camisetas que se distingan en cancha.</p>}
      <div className="pitch-preview">{([a,b]).map((team,i)=><div key={i}><small>Equipo {i?'B':'A'} · {team.length}/{format}</small>{team.map(id=><button key={id} className="pitch-person" title="Mover al otro equipo" onClick={()=>setA(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])}><Jersey color={i?colorB:colorA} size={21}/> {data.players.find(p=>p.id===id)?.name??id}</button>)}</div>)}</div>
      <p className="muted small-text">Toca un nombre en la cancha para cambiarlo de equipo.</p></div>
      <div className="actions"><button className="btn outline" onClick={()=>setStep(1)}>Atrás</button><button className="btn primary" disabled={!valid} onClick={()=>setStep(3)}>Revisar e iniciar <ArrowRight size={18}/></button></div>
    </div>}
    {step===3&&<div className="card block form"><h3>3. Todo listo para jugar</h3><p className="info"><Jersey color={colorA}/><Jersey color={colorB}/> {format} vs. {format} · {selected.length} jugadores</p>
      <button className="btn outline" onClick={()=>setDetails(!details)} aria-expanded={details}>{details?'Ocultar detalles':'Agregar detalles del partido'}</button>
      {details&&<><label>Cancha<input maxLength={100} value={venue} onChange={e=>setVenue(e.target.value)} placeholder="Opcional"/></label><label>Ubicación<input maxLength={160} value={locationText} onChange={e=>setLocation(e.target.value)} placeholder="Opcional"/></label><label>Fecha y hora<input type="datetime-local" value={when} onChange={e=>setWhen(e.target.value)}/><small className="muted">Si la dejas en blanco, se usa la hora actual.</small></label>{data.seasons.length>0&&<SeasonFilter seasons={data.seasons} value={seasonId} set={setSeason} empty="Sin temporada"/>}</>}
      <div className="actions"><button className="btn outline" onClick={()=>setStep(2)}>Atrás</button><button className="btn primary" disabled={busy||!valid} onClick={()=>void run(async()=>{const d=await action<{matchId:string}>('startMatch',{leagueId:league.id,format,when:when?new Date(when).getTime():Date.now(),venue,location:locationText,seasonId:seasonId||null,a,b,colorA,colorB});done(d.matchId)},'Partido iniciado')}>Iniciar partido <Flag size={18}/></button></div>
    </div>}
    {adding&&<Modal title="Agregar invitado" onClose={()=>setAdding(false)}><AddPlayer league={league.id} run={run} busy={busy} done={id=>{choose(id);setAdding(false)}}/></Modal>}
  </section>
}
function AddPlayer({league,run,busy,done}:{league:string;run:Operation;busy:boolean;done:(id:string)=>void}){
  return <form className="form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{const r=await action<{playerId:string}>('addPlayer',{leagueId:league,name:String(f.get('name')).trim()});done(r.playerId)},'Jugador agregado')}}><label>Nombre o apodo<input name="name" required maxLength={60} placeholder="Ej. Nico"/></label><button className="btn primary wide" disabled={busy}>Agregar jugador</button></form>
}
function MatchView({m,league,players,run,busy,onFinish,goPlayer,demo}:{m:Match;league:League;players:Player[];run:Operation;busy:boolean;onFinish:()=>void;goPlayer:(id:string)=>void;demo:boolean}){
  const [confirm,setConfirm]=useState(false),[adjust,setAdjust]=useState<'extras'|'add'|null>(null),[remove,setRemove]=useState<Goal|null>(null),[extraTeam,setExtraTeam]=useState<'a'|'b'>('a'),[extraType,setExtraType]=useState<Goal['kind']>('unassigned'),[extraPlayer,setExtraPlayer]=useState('')
  const [now,setNow]=useState(Date.now())
  useEffect(()=>{if(m.status!=='live')return;const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[m.status])
  const edit=league.role==='admin'||league.role==='scorer', live=m.status==='live', s=score(m), name=(id:string)=>players.find(p=>p.id===id)?.name||'Jugador anterior'
  const personal=(id:string)=>m.goals.filter(g=>g.playerId===id&&g.kind==='goal').length
  const last=m.goals[m.goals.length-1], elapsed=Math.max(0,Math.floor((now-m.when)/1000)),max=Math.max(0,...m.a.concat(m.b).map(personal))
  function add(team:'a'|'b',playerId:string|null,kind:Goal['kind']){
    void run(async()=>{const payload={leagueId:league.id,matchId:m.id,eventId:crypto.randomUUID(),team,playerId,kind}
      await action(live?'goal':'correct',live?payload:{...payload,mode:'add'});setAdjust(null)},live?'Gol registrado':'Gol agregado al historial')
  }
  return <section className="stack">
    <div className={'card match-board '+(live?'sticky-board':'')}>
      <div className="match-meta"><span className={live?'pill live':'pill'}>{live?'En vivo':'Finalizado'}</span><span>{m.format} vs. {m.format}{live?' · '+Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0'):''}</span></div><Scoreboard match={m}/>
      {!live&&<p className="result">{s.a===s.b?'Empate':s.a>s.b?'Ganó el equipo A':'Ganó el equipo B'}</p>}
    </div>
    {live&&edit?<p className="muted small-text">Toca una vez el nombre de quien hizo el gol.</p>:null}
    <div className="team-players">{(['a','b'] as const).map(team=><div className="card block" key={team}>
      <h3><Jersey color={team==='a'?m.colorA:m.colorB}/> Equipo {team.toUpperCase()}</h3>
      {m[team].map(id=>live&&edit?<button className="player-goal" key={id} disabled={busy} onClick={()=>add(team,id,'goal')} aria-label={'Gol de '+name(id)}><span>{name(id)}</span><b>{personal(id)}</b><Plus size={18}/></button>:<button className="player-goal" key={id} onClick={()=>goPlayer(id)}><span>{name(id)}</span><b>{personal(id)}</b></button>)}
    </div>)}</div>
    {live&&edit&&<><div className="actions">
      <button className="btn outline" disabled={!last||busy} onClick={()=>void run(()=>action('undo',{leagueId:league.id,matchId:m.id,eventId:last.id}),'Último gol deshecho')}><Undo2 size={17}/> Deshacer último gol</button>
      <button className="btn outline" onClick={()=>{setExtraType('unassigned');setAdjust('extras')}}>Autogol o sin asignar</button>
    </div><button className="btn primary wide" disabled={busy} onClick={()=>setConfirm(true)}><Flag size={20}/> Finalizar partido</button></>}
    {!live&&<>
      <div className="card block"><h3>Resumen</h3><p className="meta-line"><CalendarDays size={16}/> {fmt.format(m.when)}</p>{(m.venue||m.location)&&<p className="meta-line"><MapPin size={16}/> {[m.venue,m.location].filter(Boolean).join(' · ')}</p>}
      <p>{max===0?'Sin goles asignados a jugadores.':'Goleadores del partido: '+[...m.a,...m.b].filter(id=>personal(id)===max).map(name).join(', ')+' ('+max+')'}</p>
      {!demo&&<button className="btn outline" onClick={()=>shareLeague(league.id,'match',m.id)}><Share2 size={17}/> Compartir enlace privado</button>}</div>
      <VotePanel key={m.id} league={league} match={m} players={players}/>
      {league.role==='admin'&&<button className="btn outline" onClick={()=>{setExtraType('goal');setAdjust('add')}}><Plus size={16}/> Agregar gol al historial</button>}
    </>}
    <details className="card block"><summary>Registro de goles ({m.goals.length})</summary>{m.goals.length===0?<p className="muted">Todavía no hay goles.</p>:<ul className="event-list">{[...m.goals].reverse().map(g=><li key={g.id}><Jersey color={g.team==='a'?m.colorA:m.colorB}/><span>{g.kind==='own'?'Autogol'+(g.playerId?' de '+name(g.playerId):''):g.kind==='unassigned'?'Sin asignar':name(g.playerId||'')} <small className="muted">· Equipo {g.team.toUpperCase()}</small></span>{!live&&league.role==='admin'&&<IconButton label="Quitar gol" onClick={()=>setRemove(g)}><X size={16}/></IconButton>}</li>)}</ul>}</details>
    {confirm&&<Confirm title="¿Finalizar el partido?" description="El resultado pasará al historial y contará para las estadísticas de quienes jugaron." button="Finalizar" onClose={()=>setConfirm(false)} busy={busy} onConfirm={()=>void run(async()=>{await action('finish',{leagueId:league.id,matchId:m.id});setConfirm(false);onFinish()},'Resultado guardado')}/>}
    {remove&&<Confirm title="¿Quitar este gol?" description="Se corregirá el marcador y se actualizarán las estadísticas de la liga." button="Quitar gol" onClose={()=>setRemove(null)} busy={busy} onConfirm={()=>void run(async()=>{await action('correct',{leagueId:league.id,matchId:m.id,eventId:remove.id,mode:'remove'});setRemove(null)},'Resultado corregido')}/>}
    {adjust&&<Modal title={live?'Gol especial':'Agregar corrección'} onClose={()=>setAdjust(null)}><form className="form" onSubmit={e=>{e.preventDefault();add(extraTeam,extraType==='unassigned'?null:extraPlayer||null,extraType)}}>
      <label>Equipo que suma el gol<select value={extraTeam} onChange={e=>{setExtraTeam(e.target.value as 'a'|'b');setExtraPlayer('')}}><option value="a">Equipo A</option><option value="b">Equipo B</option></select></label>
      <label>Tipo de gol<select value={extraType} onChange={e=>{setExtraType(e.target.value as Goal['kind']);setExtraPlayer('')}}>{!live&&<option value="goal">Gol de un jugador</option>}<option value="own">Autogol</option><option value="unassigned">Gol sin asignar</option></select></label>
      {extraType!=='unassigned'&&<label>{extraType==='own'?'Jugador que hizo el autogol (opcional)':'Goleador'}<select value={extraPlayer} required={extraType==='goal'} onChange={e=>setExtraPlayer(e.target.value)}><option value="">Elige un jugador</option>{m[extraType==='goal'?extraTeam:extraTeam==='a'?'b':'a'].map(id=><option key={id} value={id}>{name(id)}</option>)}</select></label>}
      <button className="btn primary wide" disabled={busy}>Guardar gol</button>
    </form></Modal>}
  </section>
}
function SeasonFilter({seasons,value,set,empty='Todas'}:{seasons:Season[];value:string;set:(v:string)=>void;empty?:string}){return <label>Temporada<select value={value} onChange={e=>set(e.target.value)}><option value="">{empty}</option>{seasons.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
function Ranking({league,data,go,demo}:{league:League;data:LeagueData;go:(id:string)=>void;demo:boolean}){
  const [sort,setSort]=useState<'goals'|'average'|'wins'|'played'|'rate'>('goals'),[min,setMin]=useState(2),[season,setSeason]=useState('')
  const rows=ranking(data.players,data.matches.filter(m=>!season||m.seasonId===season),sort,sort==='average'?min:undefined)
  return <section className="stack"><div className="section-title"><h2>Ranking</h2>{!demo&&<IconButton label="Compartir ranking" onClick={()=>shareLeague(league.id,'ranking')}><Share2 size={19}/></IconButton>}</div>
    <div className="filters"><label>Ordenar por<select value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="goals">Goles</option><option value="average">Promedio</option><option value="wins">Victorias</option><option value="played">Participación</option><option value="rate">Efectividad</option></select></label>{data.seasons.length>0&&<SeasonFilter seasons={data.seasons} value={season} set={setSeason}/>}
    {sort==='average'&&<label>Mínimo de partidos<input type="number" min={1} max={99} value={min} onChange={e=>setMin(Math.min(99,Math.max(1,Number(e.target.value)||1)))}/></label>}</div>
    {rows.length?<div className="card rankings"><div className="rank-row rank-head"><span>#</span><span>Jugador</span><span>Goles</span><span>PJ</span><span>V</span><span>Prom.</span></div>
      {rows.map(r=><button key={r.player.id} onClick={()=>go(r.player.id)} className={'rank-row place-'+r.position}><span>{r.position}</span><span><Avatar name={r.player.name} avatar={r.player.avatar}/> {r.player.name}</span><b>{r.goals}</b><span>{r.played}</span><span>{r.wins}</span><span>{num(r.average)}{sort==='rate'&&<small>{num(r.rate)}%</small>}</span></button>)}
    </div>:<Empty title="Aún no hay una tabla">Finaliza un partido o prueba otro filtro.</Empty>}
    <details className="card block"><summary>Cómo leer el ranking</summary><p>PJ = partidos jugados. V = victorias. Prom. = goles por partido. Solo cuentan los partidos finalizados en esta liga.</p></details>
  </section>
}
function History({data,go}:{data:LeagueData;go:(m:Match)=>void}){
  const [filters,setFilters]=useState(false),[season,setSeason]=useState(''),[player,setPlayer]=useState(''),[format,setFormat]=useState(''),[date,setDate]=useState('')
  const localDate=(when:number)=>{const d=new Date(when);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
  const matches=data.matches.filter(m=>m.status==='final'&&(!season||m.seasonId===season)&&(!player||m.a.includes(player)||m.b.includes(player))&&(!format||String(m.format)===format)&&(!date||localDate(m.when)===date)).sort((a,b)=>b.when-a.when)
  return <section className="stack"><div className="section-title"><h2>Historial</h2><button className="btn outline small" onClick={()=>setFilters(!filters)} aria-expanded={filters}><Search size={16}/> Filtros</button></div>
    {filters&&<div className="filters">{data.seasons.length>0&&<SeasonFilter seasons={data.seasons} value={season} set={setSeason}/>}<label>Jugador<select value={player} onChange={e=>setPlayer(e.target.value)}><option value="">Todos</option>{data.players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Formato<select value={format} onChange={e=>setFormat(e.target.value)}><option value="">Todos</option>{[5,6,7].map(f=><option key={f} value={f}>{f} vs. {f}</option>)}</select></label><label>Fecha<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><button className="btn outline small" onClick={()=>{setSeason('');setPlayer('');setFormat('');setDate('')}}>Limpiar filtros</button></div>}
    {matches.length?matches.map(m=><MatchCard key={m.id} m={m} open={()=>go(m)}/>):<Empty title="No hay partidos para mostrar">Los resultados aparecerán cuando finalices un partido.</Empty>}
  </section>
}
function Players({league,data,go,run,busy}:{league:League;data:LeagueData;go:(id:string)=>void;run:Operation;busy:boolean}){
  const [adding,setAdding]=useState(false),[filter,setFilter]=useState('')
  const list=data.players.filter(p=>p.name.toLowerCase().includes(filter.trim().toLowerCase()))
  return <section className="stack"><div className="section-title"><h2>Jugadores</h2>{league.role==='admin'&&<button className="btn primary small" onClick={()=>setAdding(true)}><Plus size={17}/> Agregar</button>}</div>
    {data.players.length>0&&<label className="search"><Search size={17}/><input aria-label="Buscar jugador" placeholder="Buscar por nombre" value={filter} onChange={e=>setFilter(e.target.value)}/></label>}
    {list.length?<div className="card">{list.map(p=><button className="list-row" key={p.id} onClick={()=>go(p.id)}><Avatar name={p.name} avatar={p.avatar}/><span><b>{p.name}</b><small>{!p.active?'Inactivo':p.uid?'Con cuenta':'Invitado'}</small></span><ArrowRight className="push" size={17}/></button>)}</div>:<Empty title="No hay jugadores para mostrar">Los invitados pueden jugar sin crear una cuenta.</Empty>}
    {adding&&<Modal title="Agregar jugador" onClose={()=>setAdding(false)}><AddPlayer league={league.id} run={run} busy={busy} done={()=>setAdding(false)}/></Modal>}
  </section>
}
function PlayerProfile({player,league,data,open,run,busy,demo}:{player:Player;league:League;data:LeagueData;open:(m:Match)=>void;run:Operation;busy:boolean;demo:boolean}){
  const [confirm,setConfirm]=useState(false)
  const r=ranking(data.players,data.matches).find(r=>r.player.id===player.id)
  const list=data.matches.filter(m=>m.status==='final'&&[...m.a,...m.b].includes(player.id)).sort((a,b)=>a.when-b.when)
  const series=list.map(m=>m.goals.filter(g=>g.kind==='goal'&&g.playerId===player.id).length),max=Math.max(1,...series)
  let total=0
  return <section className="stack">
    <div className="card block"><div className="section-title"><h2 className="profile-name"><Avatar name={player.name} avatar={player.avatar}/> {player.name}</h2>{!demo&&<IconButton label="Compartir estadísticas" onClick={()=>shareLeague(league.id,'player',undefined,player.id)}><Share2 size={19}/></IconButton>}</div>
    <div className="stats-grid">{[['Goles',r?.goals],['Partidos',r?.played],['Victorias',r?.wins],['Promedio',r?.average]].map(([name,val])=><div key={name}><strong>{num(Number(val??0))}</strong><small>{name}</small></div>)}</div></div>
    <details className="card block"><summary>Más estadísticas</summary><div className="stats-grid">{[['Empates',r?.draws],['Derrotas',r?.losses],['Récord de goles',r?.max]].map(([name,val])=><div key={name}><strong>{num(Number(val??0))}</strong><small>{name}</small></div>)}<div><strong>{num(r?.rate??0)}%</strong><small>Efectividad</small></div></div></details>
    {list.length>0&&<div className="card block"><h3>Últimos partidos: goles por encuentro</h3><div className="chart">{series.slice(-12).map((n,i)=><div key={i}><span aria-label={n+' goles'} style={{height:Math.max(4,Math.round(n/max*90))+'px'}}/><small>{n}</small></div>)}</div><details><summary>Ver evolución acumulada</summary><ol className="event-list">{list.map((m,i)=>{total+=series[i];return <li key={m.id}>{fmt.format(m.when)} <strong>{total} goles</strong></li>})}</ol></details></div>}
    <h3>Partidos jugados</h3>{[...list].reverse().slice(0,12).map(m=><MatchCard key={m.id} m={m} open={()=>open(m)}/>)}{list.length===0&&<Empty title="Todavía no registra partidos">Aquí se mostrarán sus resultados cuando juegue.</Empty>}
    {league.role==='admin'&&<button className="btn outline" onClick={()=>setConfirm(true)}>{player.active?'Desactivar jugador':'Reactivar jugador'}</button>}
    {confirm&&<Confirm title={player.active?'¿Desactivar jugador?':'¿Reactivar jugador?'} description={player.active?'No aparecerá al formar equipos, pero conservará todo su historial.':'El jugador volverá a aparecer al formar equipos.'} button={player.active?'Desactivar':'Reactivar'} onClose={()=>setConfirm(false)} busy={busy} onConfirm={()=>void run(async()=>{await action('playerActive',{leagueId:league.id,playerId:player.id,active:!player.active});setConfirm(false)},'Jugador actualizado')}/>}
  </section>
}
function Admin({league,data,user,run,busy,demo,back}:{league:League;data:LeagueData;user:User;run:Operation;busy:boolean;demo:boolean;back:()=>void}){
  const [codes,setCodes]=useState<{code:string;createdAt?:number}[]>([]),[edit,setEdit]=useState(false),[leave,setLeave]=useState(false),[selected,setSelected]=useState<string>('')
  const [confirmation,setConfirmation]=useState<{task:()=>Promise<unknown>;title:string;description:string;button:string}|null>(null)
  const isAdmin=league.role==='admin'
  useEffect(()=>{let active=true;if(isAdmin)action<{invites:{code:string;createdAt?:number}[]}>('listInvites',{leagueId:league.id}).then(r=>{if(active)setCodes(r.invites)}).catch(()=>{});return()=>{active=false}},[league.id,isAdmin])
  return <section className="stack"><h2>Configuración</h2>
    {isAdmin&&<>
      <div className="card block"><h3>Datos de la liga</h3><button className="btn outline" onClick={()=>setEdit(true)}><Settings size={17}/> Editar nombre y escudo</button></div>
      <div className="card block stack"><h3>Invitaciones</h3><p className="muted">{demo?'Los códigos de demo solo sirven en este navegador.':'El enlace permite unirse a la liga con una cuenta. Revócalo si deja de ser necesario.'}</p>
        <button className="btn outline" disabled={busy} onClick={()=>void run(async()=>{const r=await action<{code:string}>('invite',{leagueId:league.id});setCodes(v=>[{code:r.code},...v])},'Invitación creada')}><Plus size={17}/> Generar invitación</button>
        {codes.map(x=><div className="invite card" key={x.code}><code>{x.code}</code><div className="actions compact"><button className="btn outline small" onClick={()=>void run(()=>navigator.clipboard.writeText(demo?x.code:urlFor(undefined,x.code)),demo?'Código copiado':'Enlace copiado')}><Clipboard size={16}/> Copiar</button>{!demo&&<button className="btn outline small" onClick={()=>shareWhatsapp('Únete a nuestra liga privada en Liga de Changuitas.\n'+urlFor(undefined,x.code))}><Share2 size={16}/> WhatsApp</button>}<button className="btn outline small" disabled={busy} onClick={()=>setConfirmation({title:'¿Revocar invitación?',description:'El código dejará de permitir nuevas incorporaciones. No elimina miembros actuales.',button:'Revocar',task:async()=>{await action('revokeInvite',{leagueId:league.id,code:x.code});setCodes(v=>v.filter(c=>c.code!==x.code))}})}>Revocar</button></div></div>)}
      </div>
      <div className="card block"><h3>Temporadas</h3>{data.seasons.length>0&&<ul className="event-list">{data.seasons.map(s=><li key={s.id}>{s.name}</li>)}</ul>}<form className="form" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);void run(async()=>{await action('createSeason',{leagueId:league.id,name:String(f.get('season')).trim()});form.reset()},'Temporada creada')}}><label>Nueva temporada<input name="season" required maxLength={60} placeholder="Ej. Verano 2027"/></label><button disabled={busy} className="btn outline">Crear temporada</button></form></div>
      <div className="card block stack"><h3>Miembros y permisos</h3><p className="muted">Los anotadores pueden llevar el marcador. No cuentan como jugadores a menos que participen.</p>
      {data.members.map(m=><div className="member" key={m.id}><span><b>{m.name}</b><small>{labelRole(m.role)}{m.id===user.uid?' · Tú':''}</small></span>{m.id!==user.uid&&<button className="btn outline small" onClick={()=>setSelected(m.id)}>Gestionar</button>}</div>)}</div>
    </>}
    <div className="card block"><h3>Tu membresía</h3><button className="btn outline" onClick={()=>setLeave(true)}><LogOut size={17}/> Abandonar liga</button></div>
    {edit&&<Modal title="Editar liga" onClose={()=>setEdit(false)}><LeagueForm initial={league} busy={busy} submit={fields=>void run(async()=>{await action('updateLeague',{leagueId:league.id,...fields});setEdit(false)},'Liga actualizada')}/></Modal>}
    {leave&&<Confirm title="¿Abandonar la liga?" description="La liga ya no aparecerá en Mis ligas. Tus partidos anteriores no se borrarán." button="Abandonar" busy={busy} onClose={()=>setLeave(false)} onConfirm={()=>void run(async()=>{await action('leaveLeague',{leagueId:league.id});setLeave(false);back()},'Saliste de la liga')}/>}
    {selected&&!confirmation&&<Modal title="Gestionar miembro" onClose={()=>setSelected('')}><form className="form" key={selected} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{await action('setMemberRole',{leagueId:league.id,uid:selected,role:f.get('role')});setSelected('')},'Permisos actualizados')}}>
      <label>Rol<select name="role" defaultValue={data.members.find(m=>m.id===selected)?.role}><option value="player">Jugador</option><option value="scorer">Anotador</option><option value="admin">Admin</option></select></label><button className="btn primary" disabled={busy}>Guardar rol</button></form>
      <form className="form top-gap" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{await action('linkPlayer',{leagueId:league.id,uid:selected,playerId:f.get('player')});setSelected('')},'Historial vinculado')}}><label>Vincular perfil de invitado<select name="player" required defaultValue=""><option value="">Elige un perfil</option>{data.players.filter(p=>!p.uid).map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label><button className="btn outline" disabled={busy||!data.players.some(p=>!p.uid)}>Vincular</button></form>
      <button className="btn outline top-gap" onClick={()=>setConfirmation({title:'¿Retirar de la liga?',description:'Perderá acceso. Sus partidos previos no se borran.',button:'Retirar',task:async()=>{await action('removeMember',{leagueId:league.id,uid:selected});setSelected('')}})}>Retirar miembro</button>
    </Modal>}
    {confirmation&&<Confirm title={confirmation.title} description={confirmation.description} button={confirmation.button} onClose={()=>setConfirmation(null)} busy={busy} onConfirm={()=>void run(async()=>{await confirmation.task();setConfirmation(null)},'Cambio guardado')}/>}
  </section>
}
function LeaguePanel({league,route,go,user,run,busy,demo,invite}: {league:League;route:Route;go:(r:Route)=>void;user:User;run:Operation;busy:boolean;demo:boolean;invite:()=>void}){
  const {data,err}=useLeague(league.id,league.role)
  const nav=(view:View, match?:string,player?:string)=>go({league:league.id,view,match,player})
  const canScore=league.role!=='player', match=data?.matches.find(m=>m.id===route.match), player=data?.players.find(p=>p.id===route.player)
  const active=data?.matches.find(m=>m.status==='live')
  const latest=data?.matches.filter(m=>m.status==='final').sort((a,b)=>b.when-a.when)[0]
  const mine=data?ranking(data.players,data.matches).find(x=>x.player.id===league.playerId):undefined
  const open=(m:Match)=>nav(m.status==='live'?'live':'match',m.id)
  const goPlayer=(id:string)=>nav('player',undefined,id)
  return <>
    <div className="section-title league-top"><button className="text-button" onClick={()=>(route.view==='overview'||route.view==='players')?go({view:'overview'}):route.view==='player'?nav('players'):route.view==='match'?nav('history'):nav('overview')}><ArrowLeft size={17}/> {(route.view==='overview'||route.view==='players')?'Mis ligas':route.view==='player'?'Jugadores':route.view==='match'?'Historial':league.name}</button><IconButton label="Configuración" onClick={()=>nav('admin')}><Menu size={20}/></IconButton></div>
    {err?<p className="alert" role="alert">{err}</p>:!data?<p className="info" role="status">Cargando la liga…</p>:<>
      {route.view==='overview'&&<div className="stack">
        <section className="league-hero"><Badge shield={league.shield} name={league.name}/><div><p className="eyebrow"><span/> LIGA PRIVADA</p><h1>{league.name}</h1>{league.description&&<p className="muted">{league.description}</p>}</div></section>
        <div className="quick-grid">
          {canScore&&<button className="btn primary" onClick={()=>active?open(active):nav('new')}><Plus size={22}/> {active?'Volver al partido':'Nuevo partido'}</button>}
          <button className="btn outline" onClick={()=>nav('players')}><Users size={19}/> Jugadores</button>
          <button className="btn outline" onClick={()=>nav('ranking')}><Trophy size={19}/> Ranking</button>
          <button className="btn outline" onClick={()=>nav('history')}><CalendarDays size={19}/> Historial</button>
        </div>
        {active&&!canScore&&<MatchCard m={active} open={()=>open(active)}/>}
        <div className="card block"><h3>Tus números en la liga</h3><div className="stats-grid">{[['Goles',mine?.goals],['Partidos',mine?.played],['Victorias',mine?.wins],['Promedio',mine?.average]].map(([name,val])=><div key={name}><strong>{num(Number(val??0))}</strong><small>{name}</small></div>)}</div>{!league.playerId&&<p className="muted small-text">Aún no tienes perfil de jugador en esta liga.</p>}</div>
        {latest&&<><div className="section-title"><h3>Último resultado</h3><button className="text-button" onClick={()=>nav('history')}>Ver todos <ArrowRight size={16}/></button></div><MatchCard m={latest} open={()=>open(latest)}/></>}
        {league.role==='admin'&&<button className="btn outline" onClick={invite}><Share2 size={17}/> Invitar amigos</button>}
      </div>}
      {route.view==='new'&&(canScore?<NewMatch league={league} data={data} busy={busy} run={run} done={id=>nav('live',id)}/>:<Empty title="Solo para anotadores">Pide a un administrador que te autorice.</Empty>)}
      {route.view==='ranking'&&<Ranking league={league} data={data} go={goPlayer} demo={demo}/>}
      {route.view==='history'&&<History data={data} go={open}/>}
            {route.view==='players'&&<div className="stack">
        <section className="league-hero"><Badge shield={league.shield} name={league.name}/><div><p className="eyebrow"><span/> LIGA PRIVADA</p><h1>{league.name}</h1></div></section>
        <div className="actions compact">
          {canScore&&<button className="btn primary" onClick={()=>active?open(active):nav('new')}><Plus size={20}/> {active?'Volver al partido':'Nuevo partido'}</button>}
          <button className="btn outline" onClick={()=>nav('overview')}>Ver resumen</button>
          {league.role==='admin'&&<button className="btn outline" onClick={invite}><Share2 size={17}/> Invitar amigos</button>}
        </div>
        <Players league={league} data={data} go={goPlayer} run={run} busy={busy}/>
      </div>}
      {(route.view==='match'||route.view==='live')&&(match?<MatchView key={match.id} m={match} league={league} players={data.players} run={run} busy={busy} onFinish={()=>nav('match',match.id)} goPlayer={goPlayer} demo={demo}/>:<Empty title="Partido no disponible">Revisa el enlace o vuelve al historial.</Empty>)}
      {route.view==='player'&&(player?<PlayerProfile key={player.id} player={player} league={league} data={data} open={open} run={run} busy={busy} demo={demo}/>:<Empty title="Jugador no disponible">Puedes buscarlo en la lista de jugadores.</Empty>)}
      {route.view==='admin'&&<Admin league={league} data={data} user={user} run={run} busy={busy} demo={demo} back={()=>go({view:'overview'})}/>}
    </>}
  </>
}
function QuickInvite({league,run,busy,demo,close}:{league:League;run:Operation;busy:boolean;demo:boolean;close:()=>void}) {
  const [code,setCode]=useState('')
  return <Modal title="Invitar amigos" onClose={close}><div className="stack">
    {!code?<><p className="muted">{demo?'Este código solo funciona en el navegador donde lo creas.':'La invitación permite unirse con una cuenta. Puedes revocarla en configuración.'}</p>
      <button className="btn primary" disabled={busy} onClick={()=>void run(async()=>{const r=await action<{code:string}>('invite',{leagueId:league.id});setCode(r.code)},'Invitación lista')}>Generar invitación</button></>:
      <><div className="info"><code>{code}</code></div><button className="btn outline" onClick={()=>void run(()=>navigator.clipboard.writeText(demo?code:urlFor(undefined,code)),'Invitación copiada')}><Clipboard size={17}/> Copiar {demo?'código':'enlace'}</button>
      {!demo&&<button className="btn primary" onClick={()=>shareWhatsapp('Únete a nuestra liga privada en Liga de Changuitas.\n'+urlFor(undefined,code))}><Share2 size={17}/> Compartir por WhatsApp</button>}</>}
  </div></Modal>
}
type InstallEvent=Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>}
function useInstall() {
  const [event,setEvent]=useState<InstallEvent|null>(null)
  useEffect(()=>{const f=(e:Event)=>{e.preventDefault();setEvent(e as InstallEvent)};const installed=()=>setEvent(null);window.addEventListener('beforeinstallprompt',f);window.addEventListener('appinstalled',installed);return()=>{window.removeEventListener('beforeinstallprompt',f);window.removeEventListener('appinstalled',installed)}},[])
  return {event,prompt:async()=>{if(event){await event.prompt();await event.userChoice;setEvent(null)}}}
}
const INTRO_KEY='changuitas-intro:'
function introWasPlayed(key:string){try{return sessionStorage.getItem(key)==='yes'}catch{return false}}
function IntroScreen({finish}:{finish:()=>void}){
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const video=useRef<HTMLVideoElement>(null)
  useEffect(()=>{
    if(!reduced)void video.current?.play().catch(()=>{})
    const timer=window.setTimeout(finish,reduced?450:5000)
    return ()=>window.clearTimeout(timer)
  },[finish,reduced])
  return <main className="intro-screen">
    <h1 className="sr-only">Liga de Changuitas</h1>
    {!reduced&&<video ref={video} muted playsInline autoPlay preload="auto" src={import.meta.env.BASE_URL+'intro-logo.mp4'} onEnded={finish} onError={finish} aria-hidden="true"/>}
    {reduced&&<BrandLogo size={100}/>}
    <button className="btn outline intro-skip" onClick={finish}>Saltar intro <ArrowRight size={18}/></button>
  </main>
}
function VerificationScreen({email,busy,run,feedback}:{email:string;busy:boolean;run:Operation;feedback:{text:string;bad:boolean}|null}){
  return <main className="shell verify-shell">
    <section className="card block stack">
      <BrandLogo size={52}/>
      <h1>Confirma tu correo</h1>
      <p>Abre el enlace de verificación que enviamos a <strong>{email}</strong>. Después vuelve acá y toca <strong>Ya confirmé</strong>.</p>
      {feedback&&<p className={feedback.bad?'alert':'success'} role={feedback.bad?'alert':'status'}>{feedback.text}</p>}
      <button className="btn primary" disabled={busy} onClick={()=>void run(checkVerification)}>Ya confirmé <ArrowRight size={18}/></button>
      <div className="actions compact">
        <button className="btn outline" disabled={busy} onClick={()=>void run(resendVerification,'Te envié otro enlace. Revisa también la carpeta de spam.')}>Reenviar correo</button>
        <button className="text-button" disabled={busy} onClick={()=>void run(signOut)}>Usar otra cuenta</button>
      </div>
    </section>
  </main>
}
export default function App() {
  const [user,setUser]=useState<SessionUser|null|undefined>(undefined),[leagues,setLeagues]=useState<League[]>([]),[loading,setLoading]=useState(true),[route,setRoute]=useState(getRoute)
  const initialInvite=new URLSearchParams(location.search).get('invite')||''
  const [modal,setModal]=useState<null|'create'|'join'|'profile'|'invite'|'install'>(null),[code,setCode]=useState(initialInvite)
  const [busy,setBusy]=useState(false),[message,setMessage]=useState<{text:string;bad:boolean}|null>(null)
  const working=useRef(false),invitedPrompt=useRef(false)
  const demo=demoMode(),install=useInstall()
  const uid=user?.pendingEmail?undefined:user?.uid
  const [introPlayed,setIntroPlayed]=useState<string|null>(null)
  const introKey=uid?INTRO_KEY+uid:''
  const showIntro=Boolean(uid&&introPlayed!==uid&&!introWasPlayed(introKey))
  const finishIntro=React.useCallback(()=>{
    if(!uid)return
    try{sessionStorage.setItem(introKey,'yes')}catch{/* Sin almacenamiento, basta el estado actual. */}
    setIntroPlayed(uid)
  },[uid,introKey])
  function leaveIntroSession(){
    if(!uid)return
    try{sessionStorage.removeItem(introKey)}catch{/* No hay almacenamiento que limpiar. */}
    setIntroPlayed(null)
  }
  useEffect(()=>watchUser(setUser),[])
  useEffect(()=>{if(!uid||pilotEnabled){setLeagues([]);setLoading(false);return}setLoading(true);return watchLeagues(v=>{setLeagues(v);setLoading(false)},e=>{setMessage({text:errorText(e),bad:true});setLoading(false)})},[uid,demo])
  useEffect(()=>{const f=()=>setRoute(getRoute());window.addEventListener('popstate',f);return()=>window.removeEventListener('popstate',f)},[])
  useEffect(()=>{if(uid&&!pilotEnabled&&!showIntro&&code&&!invitedPrompt.current&&new URLSearchParams(location.search).has('invite')){invitedPrompt.current=true;setModal('join')}},[uid,showIntro,code])
  useEffect(()=>{if(!message||message.bad)return;const timer=setTimeout(()=>setMessage(null),3800);return()=>clearTimeout(timer)},[message])
  const run:Operation=async(work,success)=>{if(working.current)return false;working.current=true;setBusy(true);setMessage(null)
    try{await work();if(success)setMessage({text:success,bad:false});return true}catch(e){setMessage({text:errorText(e),bad:true});return false}finally{working.current=false;setBusy(false)}}
  function go(r:Route){setRoute(r);if(urlFor(r)!==location.href)history.pushState({},'',urlFor(r));window.scrollTo({top:0,behavior:'instant'})}
  function closeModal(){setModal(null);setMessage(null)}
  const league=leagues.find(l=>l.id===route.league)
  if(showIntro)return <IntroScreen finish={finishIntro}/>
  if(user?.pendingEmail)return <VerificationScreen email={user.pendingEmail} busy={busy} run={run} feedback={message}/>
  if(pilotEnabled&&user)return <PilotLeague user={user} onSignOut={()=>void run(async()=>{await signOut();leaveIntroSession()})}/>
  const notice=message&&<div className={message.bad?'alert':'success'} role={message.bad?'alert':'status'}><span>{message.text}</span><IconButton label="Cerrar aviso" onClick={()=>setMessage(null)}><X size={16}/></IconButton></div>
  return <>
    <header className="site-header"><div className="shell top-bar"><button className="brand" onClick={()=>go({view:'overview'})}><BrandLogo size={42}/><span>{BRAND}<small>FÚTBOL ENTRE AMIGOS</small></span></button>
      {user?<IconButton label="Mi perfil" onClick={()=>setModal('profile')}><Avatar name={user.name||user.nickname} avatar={user.avatar}/></IconButton>:<ShieldCheck aria-label="Ligas privadas" size={22}/>}
    </div></header>
    <DialogNotice.Provider value={notice}><div className="shell"><Offline/>{demo&&user&&<div className="demo-banner"><CircleHelp size={16}/> Modo demo · Datos guardados solo en este dispositivo</div>}{notice}</div>
    {user===undefined?<main className="shell"><p className="info" role="status">Abriendo Liga de Changuitas…</p></main>:!user?<Welcome run={run} busy={busy} invite={code}/>:<main className="shell main-content">
      {route.league&&league?<LeaguePanel key={league.id} league={league} route={route} go={go} user={user} run={run} busy={busy} demo={demo} invite={()=>setModal('invite')}/>:<>
        {route.league&&!loading&&<p className="info"><LockKeyhole size={17}/> La liga del enlace no está en tu cuenta. Pide una invitación válida.</p>}
        <Home loading={loading} leagues={leagues} user={user} open={id=>go({league:id,view:'players'})} create={()=>setModal('create')} join={()=>{setCode('');setModal('join')}}/>
      </>}
    </main>}
    {user&&<nav className="bottom-nav" aria-label="Navegación inferior"><div className="shell">
      <button onClick={()=>go({view:'overview'})} aria-current={!league?'page':undefined}><House size={21}/> Mis ligas</button>
      {league&&<><button aria-current={route.view==='players'?'page':undefined} onClick={()=>go({league:league.id,view:'players'})}><Users size={21}/> Jugadores</button><button aria-current={route.view==='ranking'?'page':undefined} onClick={()=>go({league:league.id,view:'ranking'})}><Trophy size={21}/> Ranking</button><button aria-current={route.view==='history'?'page':undefined} onClick={()=>go({league:league.id,view:'history'})}><CalendarDays size={21}/> Historial</button></>}
      {!league&&<><button onClick={()=>setModal('install')}><Plus size={21}/> Instalar</button><button onClick={()=>setModal('profile')}><UserRound size={21}/> Perfil</button></>}
    </div></nav>}
    {user&&modal==='create'&&<Modal title="Crear liga" onClose={closeModal}><LeagueForm busy={busy} submit={fields=>void run(async()=>{const r=await action<{leagueId:string}>('createLeague',fields);closeModal();go({league:r.leagueId,view:'players'})},'Liga creada')}/></Modal>}
    {user&&modal==='join'&&<Modal title="Unirse a una liga" onClose={closeModal}><form className="form" onSubmit={e=>{e.preventDefault();let c=code.trim();try{c=new URL(c).searchParams.get('invite')||c}catch{/* A bare invitation code is valid too. */}void run(async()=>{const r=await action<{leagueId:string}>('joinLeague',{code:c});setCode('');closeModal();go({league:r.leagueId,view:'players'})},'Ya estás en la liga')}}><label>Código o enlace de invitación<input required autoCapitalize="none" autoCorrect="off" value={code} onChange={e=>setCode(e.target.value)} placeholder="Pega tu invitación"/></label><button className="btn primary wide" disabled={busy}>Unirme <ArrowRight size={17}/></button></form></Modal>}
    {user&&league&&modal==='invite'&&<QuickInvite league={league} run={run} busy={busy} demo={demo} close={closeModal}/>}
    {modal==='install'&&<Modal title="Instalar la aplicación" onClose={closeModal}><div className="stack">{install.event?<button className="btn primary" onClick={()=>void run(install.prompt)}>Instalar Liga de Changuitas</button>:<p>En iPhone, abre la página en Safari, toca Compartir y elige <strong>Agregar a pantalla de inicio</strong>. En Android, busca <strong>Instalar aplicación</strong> en el menú del navegador.</p>}<p className="muted">La instalación requiere un sitio HTTPS o el entorno local de desarrollo.</p></div></Modal>}
    {user&&modal==='profile'&&<Modal title="Mi perfil" onClose={closeModal}><form className="form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{await action('saveProfile',{name:String(f.get('name')).trim(),nickname:String(f.get('nickname')).trim(),avatar:String(f.get('avatar')).trim()});closeModal()},'Perfil actualizado')}}>
      <label>Nombre<input required name="name" maxLength={60} defaultValue={user.name}/></label>
      <label>Apodo<input name="nickname" maxLength={35} defaultValue={user.nickname}/></label>
      <label>Emoji de perfil<input name="avatar" maxLength={12} defaultValue={user.avatar&&user.avatar.length<=12?user.avatar:''} placeholder="Ej. ⚽"/></label>
      <button className="btn primary wide" disabled={busy}>Guardar perfil</button>
    </form><button className="btn outline top-gap" disabled={busy} onClick={()=>void run(async()=>{await signOut();leaveIntroSession();invitedPrompt.current=false;closeModal();go({view:'overview'})})}><LogOut size={17}/> {demo?'Salir de la demo':'Cerrar sesión'}</button></Modal>}
  </DialogNotice.Provider></>
}

export { App }
