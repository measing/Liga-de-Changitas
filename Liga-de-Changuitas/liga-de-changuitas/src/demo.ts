import {emptyLeague,voteOutcome,type Format,type Goal,type League,type LeagueData,type Match,type Role,type User} from './model'
export const DEMO_UID='demo-changuitas'
export const demoUser:User={uid:DEMO_UID,name:'Alexis (demo)',nickname:'Alex',avatar:''}
export interface DemoState {user:User;leagues:League[];rooms:Record<string,LeagueData>;invites:Record<string,{leagueId:string;createdAt:number}>; retired?:Record<string,string[]>;mvpVotes?:Record<string,Record<string,string>>}
const names=['Alexis','Diego','Martín','Jorge','Felipe','Nico','Matías','Javi','Sebastián','Cami','Fran','Vicente','Seba','Pablo']
const key=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
export function seedDemo():DemoState{
 const id='demo-panas', now=Date.now()
 const players=names.map((name,i)=>({id:'p'+i,name,active:true,uid:i===0?DEMO_UID:null}))
 const matches:Match[]=([5,6,7] as const).map((format,i)=>{
  const roster=i===0?[0,1,2,3,4,5,6,7,8,9]:i===1?[1,2,3,4,5,6,7,8,9,10,11,12]:[0,3,6,9,12,1,4,2,5,8,11,13,7,10]
  const when=now-(3-i)*7*86400000
  const a=roster.slice(0,format).map(n=>'p'+n),b=roster.slice(format).map(n=>'p'+n)
  const goals:Goal[]=[a[0],b[0],a[1],a[0],...(i===1?[b[1],b[0]]:[])].map((playerId,j)=>({id:'g'+j,team:a.includes(playerId)?'a':'b',playerId,kind:'goal',at:when+j*60000,by:DEMO_UID}))
  return {id:'demo-'+format,format,when,venue:'Cancha Los Panas',location:'',seasonId:'verano',a,b,colorA:['#26a66b','#427bed','#f0e9d9'][i],colorB:['#f16855','multicolor','#9b5cd0'][i],status:'final',goals,createdBy:DEMO_UID}
 })
 return {user:{...demoUser},leagues:[{id,name:'Fútbol de los panas',description:'Liga ficticia para probar la app.',shield:'⚽',role:'admin',playerId:'p0',createdAt:now}],rooms:{[id]:{players,matches,members:[{id:DEMO_UID,name:demoUser.name,role:'admin',playerId:'p0'}],seasons:[{id:'verano',name:'Temporada de prueba'}]}},invites:{}}
}
export function demoAction(s:DemoState,action:string,p:Record<string,unknown>){
 const str=(k:string)=>typeof p[k]==='string'?String(p[k]).trim():''
 const roster=(k:string)=>Array.isArray(p[k])?(p[k] as unknown[]).filter((x):x is string=>typeof x==='string'):[]
 const uid=DEMO_UID
 const now=Date.now()
 const uuid=()=>crypto.randomUUID()
 const must=(value:unknown,message:string)=>{if(!value)throw new Error(message)}
 const leagueId=str('leagueId')
 const league=s.leagues.find(l=>l.id===leagueId)
 const room=s.rooms[leagueId]
 const name=str('name')
 if(action==='saveProfile'){must(name,'Escribe tu nombre.');s.user={...s.user,name,nickname:str('nickname'),avatar:str('avatar')};return {}}
 if(action==='createLeague'){
  must(name,'Escribe un nombre para la liga.')
  const leagueId=uuid(),playerId=uuid()
  s.leagues.push({id:leagueId,name,description:str('description'),shield:str('shield')||'⚽',role:'admin',playerId,createdAt:now})
  s.rooms[leagueId]={...emptyLeague(),members:[{id:uid,name:s.user.name,role:'admin',playerId}],players:[{id:playerId,name:s.user.nickname||s.user.name,active:true,uid}]}
  return {leagueId}
 }
 if(action==='joinLeague'){
  const invite=s.invites[str('code').toLowerCase()]
  must(invite,'Código inválido o revocado. La demo solo acepta códigos creados aquí.')
  return {leagueId:invite.leagueId}
 }
 must(league&&room,'Esta liga no está disponible.')
 if(!league||!room)throw new Error('Esta liga no está disponible.')
 const admin=()=>must(league.role==='admin','Solo puede hacerlo quien administra la liga.')
 if(action==='updateLeague'){admin();must(name,'Escribe un nombre.');Object.assign(league,{name,description:str('description'),shield:str('shield')||'⚽'});return {}}
 if(action==='invite'){admin();const code=uuid().replaceAll('-','');s.invites[code]={leagueId,createdAt:now};return {code}}
 if(action==='listInvites'){admin();return {invites:Object.entries(s.invites).filter(([,v])=>v.leagueId===leagueId).map(([code,v])=>({code,createdAt:v.createdAt}))}}
 if(action==='revokeInvite'){admin();const code=str('code').toLowerCase();if(s.invites[code]?.leagueId===leagueId)delete s.invites[code];return {}}
 if(action==='addPlayer'){admin();must(name,'Escribe el nombre del jugador.');must(!room.players.some(x=>key(x.name)===key(name)),'Ya existe un jugador con ese nombre.');const playerId=uuid();room.players.push({id:playerId,name,active:true,uid:null});return {playerId}}
 if(action==='playerActive'){admin();const player=room.players.find(x=>x.id===str('playerId'));if(!player)throw new Error('Jugador no encontrado.');player.active=p.active===true;return {}}
 if(action==='createSeason'){admin();must(name,'Escribe un nombre.');const seasonId=uuid();room.seasons.push({id:seasonId,name});return {seasonId}}
 if(action==='leaveLeague'||action==='removeMember'||action==='setMemberRole'||action==='linkPlayer'){
  const member=room.members.find(x=>x.id===(action==='leaveLeague'?uid:str('uid')))
  if(action!=='leaveLeague')admin()
  if(!member)throw new Error('Integrante no encontrado.')
  if(action==='linkPlayer'){
   const player=room.players.find(x=>x.id===str('playerId'));if(!player||player.uid&&player.uid!==member.id)throw new Error('Jugador no disponible.')
   const old=room.players.find(x=>x.id===member.playerId)
   if(old&&old.id!==player.id){if(room.matches.some(m=>m.a.includes(old.id)||m.b.includes(old.id)))throw new Error('Este integrante ya tiene partidos en su perfil actual.');old.uid=null;old.active=false}
   player.uid=member.id;member.playerId=player.id;if(member.id===uid)league.playerId=player.id;return {}
  }
  const remaining=room.members.filter(x=>x.id!==member.id&&x.role==='admin').length
  if(member.role==='admin'&&p.role!=='admin'&&!remaining)throw new Error('La liga necesita al menos un administrador.')
  if(action==='setMemberRole'){must(['admin','scorer','player'].includes(str('role')),'Permiso inválido.');member.role=str('role') as Role;if(member.id===uid)league.role=member.role;return {}}
  room.members=room.members.filter(x=>x.id!==member.id);if(member.id===uid)s.leagues=s.leagues.filter(x=>x.id!==leagueId);return {}
 }
 if(action==='startMatch'){
  must(league.role!=='player','No tienes permiso para iniciar un partido.')
  must(!room.matches.some(match=>match.status==='live'),'Termina el partido en curso antes de iniciar otro.')
  const format=Number(p.format) as Format,a=roster('a'),b=roster('b'), ids=[...a,...b]
  must([5,6,7].includes(format)&&a.length===format&&b.length===format&&new Set(ids).size===ids.length&&ids.every(id=>room.players.some(player=>player.id===id&&player.active)),'Revisa los jugadores de cada equipo.')
  const matchId=uuid(), when=Number(p.when)||now
  room.matches.unshift({id:matchId,format,when,venue:str('venue'),location:str('location'),a,b,seasonId:str('seasonId')||null,colorA:str('colorA'),colorB:str('colorB'),status:'live',goals:[],createdBy:uid})
  return {matchId}
 }
 const m=room.matches.find(x=>x.id===str('matchId'));if(!m)throw new Error('Partido no encontrado.')
 const updateMvp=()=>{if(m.status==='final')m.mvp=voteOutcome(m,s.mvpVotes?.[m.id]||{})}
 if(action==='myMvpVote'||action==='voteMvp'){
  const voter=league.playerId
  const team=voter&&m.a.includes(voter)?m.a:voter&&m.b.includes(voter)?m.b:null
  const votes=s.mvpVotes?.[m.id]
  if(action==='myMvpVote')return {playerId:voter&&votes?.[voter]||null}
  if(m.status!=='final'||!voter||!team)throw new Error('Solo pueden votar quienes jugaron el partido.')
  const candidate=str('playerId')
  must(voter!==candidate&&team.includes(candidate),'Elige a un compañero distinto de ti.')
  must(!votes?.[voter],'Ya registraste tu voto.')
  s.mvpVotes??={};(s.mvpVotes[m.id]??={})[voter]=candidate
  updateMvp();return {ok:true}
 }
 must(league.role!=='player','No tienes permiso para anotar.')
 if(action==='correct'){admin();must(m.status==='final','Usa el marcador para editar un partido en juego.')}
 else if(action!=='finish')must(m.status==='live','Este partido ya terminó.')
 const eventId=str('eventId')
 if(action==='goal'||(action==='correct'&&p.mode==='add')){
  const team=str('team') as Goal['team'],kind=str('kind') as Goal['kind'],playerId=str('playerId')||null
  must(team==='a'||team==='b','Elige un equipo.')
  must(['goal','own','unassigned'].includes(kind),'Tipo de gol inválido.')
  must(eventId&&(kind==='goal'?!!playerId&&m[team].includes(playerId):!playerId||kind==='own'&&m[team==='a'?'b':'a'].includes(playerId)),'El goleador no corresponde a ese equipo.')
  if(!(s.retired?.[m.id]??[]).includes(eventId)&&!m.goals.some(g=>g.id===eventId))m.goals.push({id:eventId,team,playerId,kind,at:now,by:uid})
  updateMvp()
  return {}
 }
 if(action==='undo'||action==='correct'){
  const id=eventId||(action==='undo'?m.goals.at(-1)?.id:undefined)
  if(id&&m.goals.some(g=>g.id===id)){
   if(action==='undo')must(m.goals.at(-1)?.id===id,'Solo se puede deshacer el último gol.')
   s.retired??={};(s.retired[m.id]??=[]).push(id);m.goals=m.goals.filter(g=>g.id!==id);updateMvp()
  }
  return {}
 }
 if(action==='finish'){m.status='final';updateMvp();return {}}
 throw new Error('Acción no disponible.')
}
