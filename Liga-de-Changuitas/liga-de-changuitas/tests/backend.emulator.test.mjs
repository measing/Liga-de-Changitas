// End-to-end con Auth + Functions + Firestore reales, pero aislados en emuladores.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
const project = 'demo-liga-changuitas';
const authURL = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const fn = 'http://127.0.0.1:5001/'+project+'/us-central1/leagueAction';
const fire = 'http://127.0.0.1:8080/v1/projects/'+project+'/databases/(default)/documents';
// Alternate test entry when the sandbox blocks the Functions emulator's Unix socket.
const direct = process.env.CHANGUITAS_TEST_DIRECT === 'true';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
let callable, verify;
if (direct) {
  if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') {
    throw new Error('La prueba directa requiere los emuladores locales activos.');
  }
  process.env.GCLOUD_PROJECT = project;
  callable = require('./index.cjs').leagueAction;
  verify = token => require('firebase-admin/auth').getAuth().verifyIdToken(token);
}
const headers = token => ({'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})});
async function account() {
  const email = randomUUID()+'@example.test', password = 'TestSecret-'+randomUUID();
  const registration = await fetch(authURL+'/accounts:signUp?key=local',{method:'POST',headers:headers(),body:JSON.stringify({email,password,returnSecureToken:true})});
  assert.equal(registration.status,200);
  const {idToken,localId}=await registration.json();
  return {email,password,idToken,localId};
}
async function login({email,password}) {
  const r=await fetch(authURL+'/accounts:signInWithPassword?key=local',{method:'POST',headers:headers(),body:JSON.stringify({email,password,returnSecureToken:true})});
  assert.equal(r.status,200);
  return (await r.json()).idToken;
}
async function call(auth,action,data={},expected=null) {
  if (direct) {
    const token = auth ? await verify(auth.idToken) : null;
    const req = {data:{...data,action},auth:token ? {uid:token.uid,token} : undefined};
    if(expected) {
      await assert.rejects(callable.run(req), e=>e.httpErrorCode?.canonicalName===expected, action);
      return;
    }
    return callable.run(req);
  }
  const response = await fetch(fn,{method:'POST',headers:headers(auth?.idToken),body:JSON.stringify({data:{...data,action}})});
  const x=await response.json();
  if(expected){assert.equal(x.error?.status,expected,action+' '+JSON.stringify(x));return}
  assert.equal(response.status,200,action+' '+JSON.stringify(x));
  return x.result;
}
async function read(auth,path,expected=200) {
  const r=await fetch(fire+'/'+path,{headers:headers(auth?.idToken)});
  assert.equal(r.status,expected,path+' '+await r.clone().text());
  return r.json();
}
test('membresías, permisos, partidos, marcador concurrente y correcciones', {timeout:110000}, async()=>{
  const [admin,friend,other]=await Promise.all([account(),account(),account()]);
  await call(null,'createLeague',{name:'No'},'UNAUTHENTICATED');
  await call(admin,'saveProfile',{name:'Capitana',nickname:'Capi',avatar:''});
  const {leagueId}=await call(admin,'createLeague',{name:'Fútbol de prueba',shield:'⚽'});
  const separate=(await call(other,'createLeague',{name:'Otra liga'})).leagueId;
  const m=extra=>({leagueId,...extra});
  const room='rooms/'+leagueId;
  await read(null, room,403);
  await read(other,room,403);
  await read(other,'rooms',403);
  await read(admin,room);
  await read(admin,'rooms/'+separate,403);
  await call(other,'addPlayer',m({name:'Intruso'}),'PERMISSION_DENIED');
  const {code}=await call(admin,'invite',m());
  await read(admin,'invitations',403);
  await call(friend,'joinLeague',{code});
  assert.equal((await call(friend,'joinLeague',{code})).leagueId,leagueId);
  const token2=await login(friend);
  const reopened={...friend,idToken:token2};
  await read(reopened,'users/'+friend.localId+'/leagues/'+leagueId);
  const ownLeague=(await call(friend,'createLeague',{name:'Otra del mismo usuario'})).leagueId;
  assert.equal((await read(reopened,'users/'+friend.localId+'/leagues')).documents.length,2);
  await read(reopened,'users/'+admin.localId+'/leagues',403);
  await read(friend,room+'/members',403);
  await read(friend,room+'/members/'+friend.localId);
  await read(admin,room+'/members');
  await call(admin,'revokeInvite',m({code}));
  await call(other,'joinLeague',{code},'NOT_FOUND');
  await call(admin,'leaveLeague',m(),'FAILED_PRECONDITION');
  await call(friend,'setMemberRole',m({uid:friend.localId,role:'admin'}),'PERMISSION_DENIED');

  const hostPlayer=(await read(admin,room+'/members/'+admin.localId)).fields.playerId.stringValue;
  const newPlayer = async name => (await call(admin,'addPlayer',m({name}))).playerId;
  const guest=await newPlayer('Invitada');
  await call(admin,'linkPlayer',m({uid:friend.localId,playerId:guest}));
  assert.equal((await read(friend,'users/'+friend.localId+'/leagues/'+leagueId)).fields.playerId.stringValue,guest);
  const players=await Promise.all(Array.from({length:12},(_,i)=>newPlayer('Jugador '+i)));
  const full=[hostPlayer,guest,...players];
  const roster=(n)=>m({format:n,when:Date.now(),a:full.slice(0,n),b:full.slice(n,2*n),
      colorA:'#062657',colorB:'multicolor:#e84032,#f0ecde',venue:'Cancha de prueba'});
  await call(friend,'startMatch',roster(5),'PERMISSION_DENIED');
  await call(admin,'startMatch',{...roster(5),b:[guest,...full.slice(6,10)]},'INVALID_ARGUMENT');
  const {matchId}=await call(admin,'startMatch',roster(5));
  const match=room+'/matches/'+matchId;
  const goal=(id,team='a',playerId=hostPlayer,kind='goal')=>m({matchId,eventId:id,team,playerId,kind});
  await read(friend,match);
  await read(other,match,403);
  await call(friend,'goal',goal('denied'),'PERMISSION_DENIED');
  await call(admin,'setMemberRole',m({uid:friend.localId,role:'scorer'}));
  await call(admin,'goal',goal('invalid','b'),'INVALID_ARGUMENT');
  await Promise.all([call(friend,'goal',goal('first')),call(admin,'goal',goal('second','b',null,'unassigned'))]);
  await call(friend,'goal',goal('first')); // retry must not double-count
  let fields=(await read(friend,match)).fields;
  assert.equal(fields.scoreA.integerValue,'1');
  assert.equal(fields.scoreB.integerValue,'1');
  await call(admin,'goal',goal('own','b',hostPlayer,'own'));
  assert.equal((await read(friend,match)).fields.scoreB.integerValue,'2');
  await call(friend,'undo',m({matchId,eventId:'own'}));
  await call(friend,'undo',m({matchId,eventId:'own'}));
  const fake=await fetch(fire+'/'+match,{method:'PATCH',headers:headers(admin.idToken),body:JSON.stringify({fields:{scoreA:{integerValue:'99'}}})});
  assert.equal(fake.status,403);
  await Promise.all([call(admin,'finish',m({matchId})),call(friend,'finish',m({matchId}))]);
  assert.equal((await read(friend,match)).fields.status.stringValue,'final');
  await call(friend,'goal',goal('too-late'),'FAILED_PRECONDITION');
  await call(friend,'correct',m({matchId,eventId:'first'}),'PERMISSION_DENIED');
  await call(admin,'correct',m({matchId,eventId:'first'}));
  await call(admin,'correct',{...goal('replacement'),mode:'add'});
  fields=(await read(friend,match)).fields;
  assert.equal(fields.scoreA.integerValue,'1');
  assert.equal(fields.scoreB.integerValue,'1');
  assert.equal((await read(admin,match+'/audit')).documents.length,2);
  await read(friend,match+'/audit',403);
  for(const n of [6,7]){
    const next=(await call(admin,'startMatch',roster(n))).matchId;
    await call(admin,'finish',m({matchId:next}));
  }
  await call(admin,'removeMember',m({uid:friend.localId}));
  await read(reopened,room,403);
  await read(reopened,'users/'+friend.localId+'/leagues/'+leagueId,404);
  await read(reopened,'rooms/'+ownLeague);
  await read(admin,match);
});
