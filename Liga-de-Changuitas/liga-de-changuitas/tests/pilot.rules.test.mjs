// Run with firebase emulators:exec --only auth,firestore --project demo-liga-changuitas "node --test tests/pilot.rules.test.mjs".
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
const project=process.env.GCLOUD_PROJECT || 'demo-liga-changuitas';
const authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST;
const dbHost=process.env.FIRESTORE_EMULATOR_HOST;
if(!project.startsWith('demo-')||!/^127\.0\.0\.1:\d+$/.test(authHost)||!/^127\.0\.0\.1:\d+$/.test(dbHost)) throw Error('Use isolated local Firebase emulators.');
const db='projects/'+project+'/databases/(default)/documents';
const fire='http://'+dbHost+'/v1/'+db;
const auth='http://'+authHost+'/identitytoolkit.googleapis.com/v1';
const headers=token=>({'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})});
const id=()=>randomBytes(16).toString('hex');
function val(v){
 if(v instanceof Date)return {timestampValue:v.toISOString()};
 if(v && typeof v==='object' && 'exactTimestamp' in v)return {timestampValue:v.exactTimestamp};
 if(Array.isArray(v))return {arrayValue:{values:v.map(val)}};
 if(typeof v==='object')return {mapValue:{fields:fields(v)}};
 if(typeof v==='number')return {integerValue:String(v)};
 return {[typeof v==='string'?'stringValue':'booleanValue']:v};
}
const fields=d=>Object.fromEntries(Object.entries(d).map(([k,v])=>[k,val(v)]));
async function request(url, method, token, data, status=200) {
 const r=await fetch(url,{method,headers:headers(token),body:data===undefined?undefined:JSON.stringify(data)});
 const body=await r.text();
 assert.equal(r.status,status,method+' '+new URL(url).pathname+': '+body);
 return body?JSON.parse(body):null;
}
const get=(p,token,status)=>request(fire+'/'+p,'GET',token,undefined,status);
const put=(p,d,token,status)=>request(fire+'/'+p,'PATCH',token,{fields:fields(d)},status);
const cross=(p,d,transform)=>({update:{name:db+'/'+p,fields:fields(d)},...(transform?{updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}]}:{})});
const commit=(writes,token,status)=>request(fire+':commit','POST',token,{writes},status);
async function account(){
 const email=randomUUID()+'@example.test', password=randomUUID();
 return {...await request(auth+'/accounts:signUp?key=fake','POST',null,{email,password,returnSecureToken:true}),email,password};
}
async function verify(u){
 await request(auth+'/accounts:sendOobCode?key=fake','POST',null,{requestType:'VERIFY_EMAIL',idToken:u.idToken});
 const {oobCodes}=await request('http://'+authHost+'/emulator/v1/projects/'+project+'/oobCodes','GET');
 await request(auth+'/accounts:update?key=fake','POST',null,{oobCode:oobCodes.find(x=>x.email===u.email).oobCode});
 const {idToken}=await request(auth+'/accounts:signInWithPassword?key=fake','POST',null,{email:u.email,password:u.password,returnSecureToken:true});
 return {...u,idToken};
}
test('Spark: correo verificado, altas atómicas, privacidad, partido válido y cierre', {timeout:60000}, async()=>{
 const [rawAdmin,rawMember,rawOut]=await Promise.all([account(),account(),account()]);
 await put('pilotConfig/access',{adminEmail:rawAdmin.email,enabled:true},'owner');
 await get('pilotConfig/access',rawAdmin.idToken,403);
 const [admin,member,out]=await Promise.all([verify(rawAdmin),verify(rawMember),verify(rawOut)]);
 const at=admin.idToken, mt=member.idToken, ot=out.idToken;
 await get('pilotConfig/access',at);
 await get('pilotConfig/access',mt,403);
 await put('pilotConfig/access',{adminEmail:out.email,enabled:true},ot,403);
 await get('pilotMembers/'+member.localId,mt,404);
 await get('pilotMembers/'+member.localId,ot,403);
 await get('pilotPlayers',ot,403);
 const invite={enabled:true,expiresAt:new Date(Date.now()+48*3600e3)};
 const code=id(), revoked=id(), expired=id();
 await put('pilotInvites/'+code,invite,ot,403);
 await put('pilotInvites/'+code,{...invite,extra:'no'},at,403);
 await put('pilotInvites/'+code,invite,at);
 await put('pilotInvites/'+revoked,invite,at);
 await put('pilotInvites/'+revoked,{...invite,enabled:false},at);
 await put('pilotInvites/'+expired,{...invite,expiresAt:new Date(Date.now()-3600e3)},'owner');
 await get('pilotInvites/'+code,mt);
 await get('pilotInvites/'+code,rawMember.idToken,403);
 await get('pilotInvites',at,403);
 await get('pilotInvites/'+revoked,mt,403);
 const enroll=(u,joinCode,name='Participante',extras={})=>[
   cross('pilotMembers/'+u.localId,{name,joinCode,...extras}),cross('pilotPlayers/'+u.localId,{name})
 ];
 await commit(enroll(admin,''),at);
 await commit(enroll(member,code),rawMember.idToken,403);
 await commit(enroll(member,''),mt,403);
 await commit(enroll(member,revoked),mt,403);
 await commit(enroll(member,expired),mt,403);
 await commit(enroll(member,code,'Participante',{role:'admin'}),mt,403);
 await commit([enroll(member,code)[0]],mt,403);
 await commit([enroll(member,code)[1]],mt,403);
 await commit(enroll(member,code),ot,403);
 await commit(enroll(member,code),mt);
 await get('pilotMembers/'+admin.localId,mt,403);
 await get('pilotMembers',at,403);
 await get('pilotPlayers',mt);
 await get('pilotPlayers',ot,403);
 const guests=Array.from({length:8},id);
 await put('pilotPlayers/'+guests[0],{name:'Invitado'},mt,403);
 for(const guest of guests) await put('pilotPlayers/'+guest,{name:'Invitado'},at);
 const teams=[admin.localId,member.localId,...guests];
 const start={format:5,a:teams.slice(0,5),b:teams.slice(5),state:'live',goals:[]};
 const match='pilotMatches/'+id();
 await put(match,{...start,createdAt:new Date()},at,403);
 await commit([cross(match,start,true)],mt,403);
 await commit([cross(match,{...start,b:start.a},true)],at,403);
 await commit([cross(match,start,true)],at);
 await get(match,mt);
 await get(match,ot,403);
 await get(match,null,403);
 const doc=await get(match,at);
 const expected={...start,createdAt:{exactTimestamp:doc.fields.createdAt.timestampValue}};
 const goal={team:'a',playerId:start.a[0]};
 await put(match,{...expected,goals:[{team:'b',playerId:goal.playerId}]},at,403);
 await put(match,{...expected,goals:[{...goal,id:'extra'}]},at,403);
 await put(match,{...expected,goals:[goal]},mt,403);
 await put(match,{...expected,goals:[goal],b:[...start.b].reverse()},at,403);
 await put(match,{...expected,goals:Array(16).fill({team:"b",playerId:start.b[0]})},at);
 await put(match,{...expected,goals:Array(17).fill(goal)},at,403);
 await put(match,{...expected,goals:[goal],state:'final'},at);
 await put(match,expected,at,403);
 await put('pilotConfig/access',{adminEmail:admin.email,enabled:false},'owner');
 await get('pilotConfig/access',at);
 await get(match,at,403);
 await get(match,mt,403);
 await commit([cross('pilotMatches/'+id(),start,true)],at,403);
});
