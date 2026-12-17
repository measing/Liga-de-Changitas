import {test} from 'node:test'
import assert from 'node:assert/strict'
import {seedDemo,demoAction} from '../src/demo'
import {score,ranking} from '../src/model'
test('ligas independientes e invitación revocable',()=>{
 const s=seedDemo(),id=demoAction(s,'createLeague',{name:'Los de la plaza'})?.leagueId
 assert.ok(id);assert.equal(s.leagues.length,2);assert.equal(s.rooms[id].matches.length,0)
 const code=demoAction(s,'invite',{leagueId:id})?.code
 assert.ok(code);assert.equal(demoAction(s,'joinLeague',{code})?.leagueId,id)
 demoAction(s,'revokeInvite',{leagueId:id,code})
 assert.throws(()=>demoAction(s,'joinLeague',{code}))
})
for(const format of [5,6,7])test('ciclo de gol y cierre idempotente en formato '+format,()=>{
 const s=seedDemo(),leagueId='demo-panas',room=s.rooms[leagueId],ids=room.players.map(p=>p.id)
 const draft={leagueId,format,a:ids.slice(0,format),b:ids.slice(format,format*2),colorA:'#123456',colorB:'multicolor'}
 assert.throws(()=>demoAction(s,'startMatch',{...draft,b:draft.a}))
 const matchId=demoAction(s,'startMatch',draft)?.matchId;assert.ok(matchId)
 const m=room.matches.find(x=>x.id===matchId);assert.ok(m)
 const scope={leagueId,matchId},goal={...scope,eventId:'e1',team:'a',kind:'goal',playerId:draft.a[0]}
 demoAction(s,'goal',goal);demoAction(s,'goal',goal)
 assert.throws(()=>demoAction(s,'goal',{...goal,eventId:'e2',playerId:draft.b[0]}))
 assert.deepEqual(score(m),{a:1,b:0})
 demoAction(s,'undo',{...scope,eventId:'e1'});assert.deepEqual(score(m),{a:0,b:0})
 demoAction(s,'goal',{...goal,eventId:'e3'})
 demoAction(s,'finish',scope);demoAction(s,'finish',scope)
 assert.equal(ranking(room.players,[m])[0].goals,1)
 assert.throws(()=>demoAction(s,'goal',{...goal,eventId:'e4'}))
 demoAction(s,'correct',{...scope,eventId:'e3'});assert.deepEqual(score(m),{a:0,b:0})
})
