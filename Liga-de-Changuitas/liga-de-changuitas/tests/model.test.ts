import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ranking,score} from '../src/model'
import {seedDemo} from '../src/demo'
test('solo finalizados y presentes; autogol y gol sin asignar no suman al jugador',()=>{
 const data=seedDemo().rooms['demo-panas'],match=structuredClone(data.matches[0])
 match.goals.push({id:'o',team:'a',playerId:match.b[0],kind:'own',at:0,by:'test'},{id:'u',team:'a',playerId:null,kind:'unassigned',at:0,by:'test'})
 assert.deepEqual(score(match),{a:5,b:1})
 const rows=ranking(data.players,[match,{...match,id:'live',status:'live'}])
 assert.equal(rows.length,10)
 assert.equal(rows.find(s=>s.player.id===match.a[0])?.goals,2)
 assert.equal(rows.find(s=>s.player.id===match.b[0])?.goals,1)
 assert.equal(rows.find(s=>s.player.id===match.b[0])?.losses,1)
 assert.equal(rows.find(s=>s.player.id===match.a[0])?.played,1)
 assert.equal(ranking(data.players,[match],'average',2).length,0)
})
test('no se contabilizan los partidos a los que faltó el jugador',()=>{
 const data=seedDemo().rooms['demo-panas']
 assert.equal(ranking(data.players,data.matches).find(x=>x.player.id==='p0')?.played,2)
 assert.equal(ranking(data.players,[]).length,0)
 assert.equal(ranking(data.players,[data.matches[1]]).find(x=>x.player.id==='p0'),undefined)
})
