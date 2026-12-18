import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronRight, Clipboard, Flag, Lock, LogOut, Plus, ShieldCheck, Trophy, Users, WifiOff } from 'lucide-react'
import type { User } from './model'
import { addPilotPlayer, finishPilotMatch, invitePilot, joinPilot, recordPilotGoal, startPilotMatch, watchPilot, type PilotMatch, type PilotState } from './pilotService'
import './pilot.css'

type Props={user:User;onSignOut:()=>void}
type Team='a'|'b'
const teams=['a','b'] as const
const label=(s:Team)=>'Equipo '+s.toUpperCase()
const date=new Intl.DateTimeFormat('es-CL',{dateStyle:'medium',timeStyle:'short'})
const stat=(m:PilotMatch)=>m.goals.reduce((r,g)=>{r[g.team]++;return r},{a:0,b:0})
const dateLabel=(stamp:number)=>Number.isFinite(stamp)&&stamp>0?date.format(stamp):'Fecha sin registrar'
const prettyError=(e:unknown)=>e instanceof Error && e.message?e.message:'No se pudo guardar el cambio. Inténtalo de nuevo.'

export default function PilotLeague({user,onSignOut}:Props){
 const [state,setState]=useState<PilotState|null>(null),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(''),[retry,setRetry]=useState(0)
 const [tab,setTab]=useState<'players'|'matches'|'rank'>('players'),[code,setCode]=useState(()=>new URLSearchParams(location.search).get('invite')||'')
 const [invite,setInvite]=useState(''),[addName,setAddName]=useState(''),[format,setFormat]=useState<5|6|7>(5),[squad,setSquad]=useState<Record<string,Team>>({}),[side,setSide]=useState<Team>('a'),[setup,setSetup]=useState(false)
 const [online,setOnline]=useState(navigator.onLine)
 const [finish,setFinish]=useState<string|null>(null)
 const lock=useRef(false)
 useEffect(()=>{
  const refresh=()=>setOnline(navigator.onLine)
  window.addEventListener('online',refresh);window.addEventListener('offline',refresh)
  return()=>{window.removeEventListener('online',refresh);window.removeEventListener('offline',refresh)}
 },[])
 useEffect(()=>{setState(null);setError('');return watchPilot(user,s=>{setState(s);if(s.member){const url=new URL(location.href);if(url.searchParams.has('invite')){url.searchParams.delete('invite');history.replaceState(null,'',url)}}},e=>setError(prettyError(e)))},[user,retry])
 const run=async(id:string,work:()=>Promise<unknown>,success?:string)=>{
  if(lock.current)return
  lock.current=true;setError('');setMessage('');setBusy(id)
  try{await work();if(success)setMessage(success)}
  catch(e){setError(prettyError(e))}
  finally{lock.current=false;setBusy('')}
 }
 const players=[...(state?.players||[])].sort((a,b)=>a.name.localeCompare(b.name,'es-CL'))
 const final=(state?.matches||[]).filter(m=>m.state==='final').sort((a,b)=>b.createdAt-a.createdAt)
 const live=(state?.matches||[]).filter(m=>m.state==='live').sort((a,b)=>b.createdAt-a.createdAt)
 const name=(id:string)=>players.find(p=>p.id===id)?.name||'Jugador'
 const list=(team:Team)=>players.filter(p=>squad[p.id]===team).map(p=>p.id)
 const rosterA=list('a'),rosterB=list('b')
 const scores=players.map(p=>({id:p.id,name:p.name,goals:final.reduce((n,m)=>n+m.goals.filter(g=>g.playerId===p.id).length,0)})).filter(p=>p.goals>0).sort((a,b)=>b.goals-a.goals||a.name.localeCompare(b.name,'es-CL'))
 const changeSide=(id:string)=>{
  if(squad[id]===side){setSquad(prev=>{const next={...prev};delete next[id];return next});return}
  if(list(side).length>=format)return
  setSquad(prev=>({...prev,[id]:side}))
 }
 function start(){
  if(rosterA.length!==format||rosterB.length!==format||live.length) return
  void run('start',async()=>{await startPilotMatch(format,rosterA,rosterB);setSetup(false);setSquad({});setTab('matches')},'Partido iniciado.')
 }
 function readyInvite(){
  void run('invite',async()=>{
   const value=await invitePilot(),u=new URL(location.href)
   u.search='';u.hash='';u.searchParams.set('invite',value);setInvite(u.toString())
  },'Invitación lista.')
 }
 const ready=rosterA.length===format&&rosterB.length===format
 const disabled=Boolean(busy)||!online
 const goMatches=()=>{setTab('matches');setSetup(false)}
 return <main className="pilot shell">
  <div className="pilot-head">
   <div><p className="eyebrow">FÚTBOL ENTRE AMIGOS</p><h1>Liga de Changuitas</h1><p className="muted">Tu fútbol, tus amigos, tus estadísticas.</p></div>
   <button type="button" className="icon-btn" title="Cerrar sesión" aria-label="Cerrar sesión" onClick={onSignOut}><LogOut size={18}/></button>
  </div>
  {!online&&<p className="offline" role="status"><WifiOff size={17}/> Sin conexión. No se pueden guardar cambios.</p>}
  {error&&<p role="alert" className="alert">{error}</p>}
  {message&&<p role="status" className="success">{message}</p>}
  {!state?<section className="card block" aria-busy={!error}><h2>{error?'No se pudo abrir la liga':'Cargando la liga…'}</h2>{error&&<button type="button" className="btn outline" onClick={()=>setRetry(n=>n+1)}>Volver a intentar</button>}</section>:!state.member?
  <section className="card block pilot-join">
   <Lock size={24}/><h2>Liga privada</h2><p className="muted">Pega el código o el enlace que te compartió quien organiza los partidos.</p>
   <form className="form" onSubmit={e=>{e.preventDefault();void run('join',()=>joinPilot(user,code.trim()),'Te uniste a la liga.')}}>
    <label>Código o enlace<input required value={code} maxLength={700} autoCapitalize="none" autoCorrect="off" onChange={e=>setCode(e.target.value)}/></label>
    <button className="btn primary" disabled={disabled||!code.trim()}>{busy==='join'?'Uniéndote…':'Unirme'}</button>
   </form>
  </section>:<>
   <div className="pilot-label"><ShieldCheck size={17}/> Liga privada de prueba {state.admin&&<b>· Admin</b>}</div>
   {live.length>0&&tab!=='matches'&&<button type="button" className="btn primary" onClick={goMatches}><Flag size={18}/> Ver partido en vivo</button>}
   <nav className="pilot-tabs" aria-label="Secciones de la liga">
    <button type="button" className="btn outline" aria-current={tab==='players'?'page':undefined} onClick={()=>setTab('players')}><Users size={18}/> Jugadores</button>
    <button type="button" className="btn outline" aria-current={tab==='matches'?'page':undefined} onClick={goMatches}><CalendarDays size={18}/> Partidos</button>
    <button type="button" className="btn outline" aria-current={tab==='rank'?'page':undefined} onClick={()=>setTab('rank')}><Trophy size={18}/> Goleadores</button>
   </nav>
   {tab==='players'&&<>
    <section className="card block pilot-section"><div className="section-title"><h2>Jugadores</h2><span>{players.length} en la liga</span></div>
     {!players.length?<p className="muted">{state.admin?'Agrega a quienes se juntan a jugar.':'Todavía no se agregan jugadores.'}</p>:<ul className="pilot-roster">{players.map(p=><li key={p.id}><span className="avatar" aria-hidden="true">{Array.from(p.name)[0]?.toUpperCase()||'?'}</span>{p.name}</li>)}</ul>}
     {state.admin&&<form className="form" onSubmit={e=>{e.preventDefault();void run('add',async()=>{await addPilotPlayer(addName.trim());setAddName('')},'Jugador agregado.')}}><label>Nombre o apodo<input required maxLength={60} value={addName} onChange={e=>setAddName(e.target.value)} placeholder="Ej. Nico"/></label><button className="btn primary" disabled={disabled||!addName.trim()}><Plus size={18}/> Agregar jugador</button></form>}
    </section>
    {state.admin&&<details className="card block pilot-section"><summary>Invitar amigos</summary>
     <p className="muted">El enlace permite que tus amigos se unan con su cuenta verificada. Compártelo solo con ellos.</p>
     <button type="button" className="btn outline" disabled={disabled} onClick={readyInvite}>{invite?'Obtener enlace':'Preparar invitación'}</button>
     {invite&&<><label className="pilot-invite">Enlace privado<input readOnly value={invite} onFocus={e=>e.currentTarget.select()}/></label><button type="button" className="btn outline" disabled={Boolean(busy)} onClick={()=>void run('copy',()=>navigator.clipboard.writeText(invite),'Enlace copiado.')}><Clipboard size={17}/> Copiar enlace</button></>}
    </details>}
   </>}
   {tab==='matches'&&<>
    {live.map(m=>{
     const s=stat(m)
     return <section key={m.id} className="card block pilot-section pilot-live"><p className="pill live">En vivo · {m.format} vs. {m.format}</p>
      <h2 className="pilot-score" aria-label={label('a')+' '+s.a+', '+label('b')+' '+s.b}>{s.a} <span>:</span> {s.b}</h2>
      {state.admin&&<p className="muted">Toca el nombre de quien hizo el gol.</p>}
      <div className="pilot-sides">{teams.map(t=><div className={'pilot-side pilot-side-'+t} key={t}><h3>{label(t)}</h3>{m[t].map(id=>{
       const goals=m.goals.filter(g=>g.team===t&&g.playerId===id).length
       return state.admin?<button type="button" disabled={disabled} className="player-goal" aria-label={'Gol de '+name(id)} key={id} onClick={()=>void run('goal',()=>recordPilotGoal(m.id,t,id))}><span>{name(id)}</span><b>{goals}</b><Plus size={16}/></button>:<p key={id} className="pilot-read-goal"><span>{name(id)}</span> <strong>{goals}</strong></p>
      })}</div>)}</div>
      {state.admin&&(finish===m.id?<div className="actions"><button type="button" className="btn outline" disabled={disabled} onClick={()=>setFinish(null)}>Cancelar</button><button type="button" className="btn primary" disabled={disabled} onClick={()=>void run('finish',async()=>{await finishPilotMatch(m.id);setFinish(null)},'Resultado guardado.')}>Confirmar final</button></div>:<button type="button" className="btn outline" disabled={disabled} onClick={()=>setFinish(m.id)}><Flag size={18}/> Finalizar partido</button>)}
     </section>
    })}
    {state.admin&&!live.length&&<section className="card block pilot-section">
     {!setup?<button type="button" className="btn primary" onClick={()=>setSetup(true)}><Plus size={18}/> Nuevo partido</button>:<>
      <h2>Nuevo partido</h2>
      <label className="pilot-invite">Formato<select value={format} onChange={e=>{setFormat(Number(e.target.value) as 5|6|7);setSquad({})}}>{[5,6,7].map(n=><option key={n} value={n}>{n} vs. {n}</option>)}</select></label>
      <div className="pilot-sides" role="group" aria-label="Equipo que estás formando">{teams.map(t=><button type="button" key={t} aria-pressed={side===t} className={'btn outline '+(t===side?'chosen':'')} onClick={()=>setSide(t)}>{label(t)} · {list(t).length}/{format}</button>)}</div>
      <p className="muted small-text">Selecciona al equipo arriba y toca los jugadores que irán en él.</p>
      {players.length<format*2&&<p className="info">Se necesitan {format*2} jugadores. Agrega a los que faltan en Jugadores.</p>}
      <div className="pilot-select">{players.map(p=><button type="button" className={'btn outline '+(squad[p.id]===side?'chosen':'')} key={p.id} onClick={()=>changeSide(p.id)} disabled={list(side).length>=format&&squad[p.id]!==side} aria-pressed={squad[p.id]===side}>{p.name}{squad[p.id]&&<small>{squad[p.id].toUpperCase()}</small>}</button>)}</div>
      <div className="actions"><button type="button" className="btn outline" onClick={()=>{setSetup(false);setSquad({});setSide('a')}}>Cancelar</button><button type="button" className="btn primary" disabled={!ready||disabled} onClick={start}>Iniciar partido <ChevronRight size={18}/></button></div>
     </>}
    </section>}
    <section className="card block pilot-section"><h2>Historial</h2>
     {final.length===0?<p className="muted">Los resultados aparecerán al terminar el primer partido.</p>:final.map(m=>{const s=stat(m);return <details key={m.id} className="pilot-history"><summary><span><strong>{s.a} : {s.b}</strong> · {m.format} vs. {m.format}</span><small>{dateLabel(m.createdAt)}</small></summary>
      <p className="muted">{s.a===s.b?'Empate':'Ganó '+label(s.a>s.b?'a':'b')}</p><div className="pilot-sides">{teams.map(t=><div key={t} className={'pilot-side pilot-side-'+t}><h3>{label(t)}</h3><ul>{m[t].map(id=><li key={id} className="pilot-read-goal"><span>{name(id)}</span><strong>{m.goals.filter(g=>g.team===t&&g.playerId===id).length}</strong></li>)}</ul></div>)}</div></details>})}
    </section>
   </>}
   {tab==='rank'&&<section className="card block pilot-section"><h2>Goleadores</h2><p className="muted">Cuenta los partidos finalizados dentro de los 30 encuentros más recientes.</p>
    {scores.length>0?<ol className="pilot-ranking">{scores.map(p=><li key={p.id}><span>{scores.findIndex(v=>v.goals===p.goals)+1}</span><strong>{p.name}</strong><b>{p.goals} {p.goals===1?'gol':'goles'}</b></li>)}</ol>:<p className="muted">Todavía no hay goles registrados en partidos finalizados.</p>}
   </section>}
  </>}
 </main>
}
