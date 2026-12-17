/* eslint-disable @typescript-eslint/no-require-imports -- Firebase Functions package uses CommonJS. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { formation, goalFrom, tally, readCode, inviteCode, hashCode, avatar, shield, DomainError } = require('./domain.cjs');

const input = (n=5)=>({format:n,when:Date.now(),colorA:'#ffffff',colorB:'multicolor:#223344,#556677',
  a:Array.from({length:n},(_,i)=>'a'+i),b:Array.from({length:n},(_,i)=>'b'+i)});
const isInvalid = e => e instanceof DomainError && e.code === 'invalid-argument';
test('validates exact and unique rosters for every format',()=>{
  for(const n of [5,6,7]) assert.equal(formation(input(n)).a.length,n);
  assert.throws(()=>formation(input(11)),isInvalid);
  const d=input(); d.b[0]=d.a[4]; assert.throws(()=>formation(d),isInvalid);
  assert.throws(()=>formation({...input(),a:['p']}),isInvalid);
});
test('allows safe color presets or CSS hex; rejects injection and bad dates',()=>{
  assert.equal(formation({...input(),colorA:'Azul'}).colorA,'Azul');
  assert.throws(()=>formation({...input(),colorA:'url(https://x.invalid)'}),isInvalid);
  assert.throws(()=>formation({...input(),when:NaN}),isInvalid);
  assert.throws(()=>avatar('javascript:alert(1)'),isInvalid);
});
test('goal beneficiary and scorer must match the team, with own and unassigned variants',()=>{
  const m=formation(input()), at=Date.now();
  const normal=goalFrom({eventId:'n',team:'a',playerId:'a0',kind:'goal'},m,'scorer',at);
  const own=goalFrom({eventId:'o',team:'b',playerId:'a1',kind:'own'},m,'scorer',at);
  const unassigned=goalFrom({eventId:'u',team:'b',playerId:null,kind:'unassigned'},m,'scorer',at);
  assert.deepEqual(tally([normal,own,unassigned]),{scoreA:1,scoreB:2,winner:'b'});
  assert.equal(tally([]).winner,'draw');
  assert.throws(()=>goalFrom({eventId:'x',team:'a',playerId:'b0',kind:'goal'},m,'s',at),isInvalid);
  assert.throws(()=>goalFrom({eventId:'x',team:'a',playerId:'a0',kind:'unassigned'},m,'s',at),isInvalid);
  assert.throws(()=>goalFrom({eventId:'x',team:'a',playerId:'a0',kind:'own'},m,'s',at),isInvalid);
});
test('invitations use 144 random bits and validated document fingerprints',()=>{
  const candidates=new Set(Array.from({length:30},()=>inviteCode()));
  assert.equal(candidates.size,30);
  for(const code of candidates){
    assert.equal(readCode(' '+code),code);
    assert.match(hashCode(code),/^[a-f0-9]{64}$/);
  }
  assert.throws(()=>readCode('short'),isInvalid);
});

test('supports approved shields and HTTPS crests without embedded credentials',()=>{
  for (const icon of ['⚽','🏆','🦁','🐺','🦅','🔥','⚡','🌙','⛰️','🇨🇱']) assert.equal(shield(icon),icon);
  assert.equal(shield('https://example.test/escudo.png'),'https://example.test/escudo.png');
  assert.throws(()=>shield('https://nombre:secreto@example.test/escudo.png'),isInvalid);
});
