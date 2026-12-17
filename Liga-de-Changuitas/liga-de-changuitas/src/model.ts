export type Role = 'admin'|'scorer'|'player'
export type Team = 'a'|'b'
export type Format = 5|6|7
export interface User {uid:string;name:string;nickname:string;avatar:string}
export interface League {id:string;name:string;description:string;shield:string;role:Role;playerId:string|null;createdAt:number}
export interface Member {id:string;name:string;role:Role;playerId:string|null}
export interface Player {id:string;name:string;avatar?:string;active:boolean;uid?:string|null}
export interface Goal {id:string;team:Team;playerId:string|null;kind:'goal'|'own'|'unassigned';at:number;by:string}
export interface Match {id:string;format:Format;when:number;venue:string;location:string;seasonId?:string|null;a:string[];b:string[];colorA:string;colorB:string;status:'live'|'final';goals:Goal[];createdBy:string}
export interface Season {id:string;name:string}
export interface LeagueData {players:Player[];matches:Match[];members:Member[];seasons:Season[]}
export interface Stat {player:Player;goals:number;played:number;wins:number;draws:number;losses:number;average:number;rate:number;max:number;position:number}
export const emptyLeague=():LeagueData=>({players:[],matches:[],members:[],seasons:[]})
export function score(m:Match){return m.goals.reduce((res,g)=>{res[g.team]++;return res},{a:0,b:0})}
export function ranking(players:Player[],matches:Match[],sort:'goals'|'average'|'wins'|'played'|'rate'='goals',minimum=1):Stat[]{
 const table=new Map(players.map(player=>[player.id,{player,goals:0,played:0,wins:0,draws:0,losses:0,average:0,rate:0,max:0,position:0}]))
 for(const match of matches){
  if(match.status!=='final') continue
  const {a,b}=score(match)
  const personal = new Map<string,number>()
  for(const goal of match.goals) if(goal.kind==='goal' && goal.playerId && match[goal.team].includes(goal.playerId)) personal.set(goal.playerId,(personal.get(goal.playerId)??0)+1)
  for(const team of ['a','b'] as const) for(const id of new Set(match[team])){
   const row=table.get(id);if(!row)continue
   const count=personal.get(id)??0
   row.played++;row.goals+=count;row.max=Math.max(row.max,count)
   if(a===b)row.draws++;else if((team==='a'&&a>b)||(team==='b'&&b>a))row.wins++;else row.losses++
  }
 }
 const rows=[...table.values()].filter(row=>row.played>0 && (sort!=='average'||row.played>=minimum))
 for(const row of rows){row.average=row.goals/row.played;row.rate=row.wins/row.played*100}
 return rows.sort((a,b)=>b[sort]-a[sort]||b.goals-a.goals||b.wins-a.wins||a.player.name.localeCompare(b.player.name,'es')||a.player.id.localeCompare(b.player.id))
  .map((row,i)=>({...row,position:i+1}))
}
