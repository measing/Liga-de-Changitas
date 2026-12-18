import { useEffect, useId, useRef, useState } from 'react'
import { Medal } from 'lucide-react'
import { score, type League, type Match, type Player } from './model'
import { action } from './service'
import './vote.css'

type Props = { league: League; match: Match; players: Player[] }

export default function VotePanel({ league, match, players }: Props) {
 const selectId = useId()
 const {a,b} = score(match)
 const own = league.playerId
 const team = own && match.a.includes(own) ? match.a : own && match.b.includes(own) ? match.b : null
 const canVote = match.status === 'final' && !!team && team.length > 1
 const name = (id:string) => players.find(p => p.id === id)?.name || 'Jugador anterior'
 const [selected,setSelected] = useState('')
 const [saved,setSaved] = useState<string|null>(null)
 const [loading,setLoading] = useState(canVote)
 const [busy,setBusy] = useState(false)
 const [error,setError] = useState('')
 const [readFailed,setReadFailed] = useState(false)
 const [attempt,setAttempt] = useState(0)
 const lock = useRef(false)
 useEffect(() => {
  setSelected('');setSaved(null);setError('');setReadFailed(false)
  if (!canVote) {setLoading(false);return}
  let active = true
  setLoading(true)
  void action<{playerId:string|null}>('myMvpVote',{leagueId:league.id,matchId:match.id})
   .then(result => {if(active)setSaved(result.playerId)})
   .catch(() => {if(active){setReadFailed(true);setError('No pudimos consultar tu voto.')}})
   .finally(() => {if(active)setLoading(false)})
  return () => {active=false}
 }, [canVote,league.id,match.id,own,attempt])
 if (match.status !== 'final') return null
 const mvp = match.mvp
 const status = a === b ? 'draw' : mvp?.status === 'draw' ? 'waiting' : mvp?.status || 'waiting'
 const winner = status === 'winner' && mvp?.playerId ? name(mvp.playerId) : null
 const teamLabel = a > b ? 'A' : 'B'
 return <section className="card block vote-panel" aria-label="Votación del partido">
  <div className="vote-header"><span className="vote-icon" aria-hidden="true"><Medal size={22}/></span>
   <div><h3>Mejor del partido</h3><p className="muted small-text">Solo cuenta la votación del equipo ganador.</p></div>
  </div>
  <p className="vote-result" role="status">{status==='draw'?'Partido empatado. No se elige mejor del partido.':status==='tie'?'Votos empatados. No hay un mejor del partido.':winner?winner+' · Equipo '+teamLabel:'El equipo ganador todavía no registra votos.'}</p>
  {canVote ? loading ? <p className="muted small-text">Cargando tu voto…</p> : saved ? <p className="muted small-text">Votaste por <strong>{name(saved)}</strong>.</p> : !readFailed ? (
   <form onSubmit={e=>{
    e.preventDefault()
    if (!selected || !team?.includes(selected) || selected===own || lock.current) return
    lock.current=true;setBusy(true);setError('')
    void action('voteMvp',{leagueId:league.id,matchId:match.id,playerId:selected})
     .then(() => setSaved(selected))
     .catch((e:unknown) => setError(e instanceof Error ? e.message : 'No pudimos guardar el voto. Inténtalo otra vez.'))
     .finally(() => {lock.current=false;setBusy(false)})
   }} className="vote-form">
    <label htmlFor={selectId}>Vota por tu mejor compañero</label>
    <p className="muted small-text">{status==='draw'?'Tu voto no cambia que el partido terminó empatado.':'Puedes votar una sola vez y no por ti mismo.'}</p>
    <select id={selectId} required value={selected} onChange={e => setSelected(e.target.value)} disabled={busy}>
     <option value="">Elige a un compañero</option>
     {team?.filter(id=>id!==own).map(id=><option key={id} value={id}>{name(id)}</option>)}
    </select>
    <button type="submit" className="btn primary" disabled={!selected||busy}>{busy?'Guardando…':'Guardar voto'}</button>
   </form>
  ) : <button type="button" className="btn outline" onClick={()=>setAttempt(n=>n+1)}>Volver a consultar</button> : <p className="muted small-text">Solo pueden votar quienes jugaron con un perfil vinculado a su cuenta.</p>}
  {error&&<p role="alert" className="alert">{error}</p>}
 </section>
}
