import test from 'node:test'
import assert from 'node:assert/strict'
import {demoAction,seedDemo} from '../src/demo'
import {voteOutcome} from '../src/model'

test('demo lets a player vote once, only for a teammate and not for themselves',()=>{
 const s=seedDemo(), leagueId=s.leagues[0].id, matchId='demo-5'
 const vote=(playerId:string,id=matchId)=>demoAction(s,'voteMvp',{leagueId,matchId:id,playerId})
 assert.deepEqual(demoAction(s,'myMvpVote',{leagueId,matchId}),{playerId:null})
 assert.throws(()=>vote('p0'),/compañero/)
 assert.throws(()=>vote('p8'),/compañero/)
 assert.throws(()=>vote('p1','demo-6'),/quienes jugaron/)
 assert.deepEqual(vote('p1'),{ok:true})
 assert.throws(()=>vote('p2'),/Ya registraste/)
 assert.deepEqual(demoAction(s,'myMvpVote',{leagueId,matchId}),{playerId:'p1'})
 assert.deepEqual(s.rooms[leagueId].matches[0].mvp,{status:'winner',playerId:'p1'})
 for(const eventId of ['correction-one','correction-two'])demoAction(s,'correct',{leagueId,matchId,mode:'add',eventId,team:'b',kind:'unassigned'})
 assert.deepEqual(s.rooms[leagueId].matches[0].mvp,{status:'draw',playerId:null})
 demoAction(s,'correct',{leagueId,matchId,eventId:'correction-two'})
 assert.deepEqual(s.rooms[leagueId].matches[0].mvp,{status:'winner',playerId:'p1'})
})

test('official MVP ignores losing-team votes and does not break voting ties',()=>{
 const s=seedDemo(),match=s.rooms[s.leagues[0].id].matches[0]
 assert.deepEqual(voteOutcome(match,{p5:'p6',p6:'p7',p7:'p6'}),{status:'waiting',playerId:null})
 assert.deepEqual(voteOutcome(match,{p0:'p1',p2:'p3',p5:'p6'}),{status:'tie',playerId:null})
 assert.deepEqual(voteOutcome(match,{p0:'p1',p2:'p1',p3:'p0',p4:'p4'}),{status:'winner',playerId:'p1'})
})
