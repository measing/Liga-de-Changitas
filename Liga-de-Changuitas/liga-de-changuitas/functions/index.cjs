/* eslint-disable @typescript-eslint/no-require-imports -- Firebase Functions package uses CommonJS. */
'use strict';
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { error: logError } = require('firebase-functions/logger');
const {
  DomainError, fail, choice, text, id, avatar, shield, inviteCode, readCode, hashCode,
  formation, goalFrom, tally, roles, maxGoals,
} = require('./domain.cjs');

initializeApp();
const db = getFirestore();
const adminOnly = ['admin'];
const canRecord = ['admin', 'scorer'];
const maxInvites = 20;
const oneWeek = 7 * 24 * 60 * 60 * 1000;
const user = uid => db.collection('users').doc(uid);
const room = leagueId => db.collection('rooms').doc(id(leagueId));
const rows = (r, collection) => r.collection(collection);
const home = (uid, leagueId) => user(uid).collection('leagues').doc(leagueId);

const nameFor = (profile, auth) => {
  const name = profile?.nickname || profile?.name || auth.token?.name;
  return typeof name === 'string' && name.trim() ? Array.from(name.trim().replace(/\p{Cc}/gu,' ')).slice(0,60).join('') : 'Jugador';
};
async function membership(tx, r, uid, allowed = roles) {
  const snap = await tx.get(rows(r,'members').doc(uid));
  if (!snap.exists || !allowed.includes(snap.data().role)) fail('permission-denied', 'No tienes permiso para hacer eso en esta liga.');
  return snap;
}
function linkedPlayer(uid, name, profile, now) {
  return {uid,name,avatar:profile?.avatar ?? '',active:true,createdAt:now};
}
function saveMembership(tx, r, uid, playerId, name, role, now) {
  const record = {name,role,playerId,joinedAt:now};
  tx.set(rows(r,'members').doc(uid),record);
  tx.set(home(uid,r.id),{role,playerId,joinedAt:now});
}
function leagueUpdate(d) {
  return {name:text(d.name,70,'Nombre de la liga'),description:text(d.description,250,'Descripción',true),shield:shield(d.shield) || '⚽'};
}
const ok = {ok:true};

async function run(auth, d) {
  const uid = auth.uid, now = Date.now(), action = d.action;
  if (action === 'saveProfile') {
    const name = text(d.name,60,'Nombre'), nickname = text(d.nickname,35,'Apodo',true), image = avatar(d.avatar);
    await db.runTransaction(async tx => {
      const u = user(uid), old = await tx.get(u);
      tx.set(u,{name,nickname,avatar:image,createdAt:old.data()?.createdAt ?? now,updatedAt:now},{merge:true});
    });
    return ok;
  }

  if (action === 'createLeague') {
    const r = db.collection('rooms').doc(), p = rows(r,'players').doc(), metadata = leagueUpdate(d);
    await db.runTransaction(async tx => {
      const profile = (await tx.get(user(uid))).data();
      const name = nameFor(profile,auth);
      tx.create(r,{...metadata,createdAt:now,createdBy:uid,adminIds:[uid],activeMatchId:null,inviteRevision:0});
      tx.create(p,linkedPlayer(uid,name,profile,now));
      saveMembership(tx,r,uid,p.id,name,'admin',now);
    });
    return {leagueId:r.id};
  }

  if (action === 'joinLeague') {
    const invRef = db.collection('invitations').doc(hashCode(readCode(d.code)));
    return db.runTransaction(async tx => {
      const invite = (await tx.get(invRef)).data();
      if (!invite) fail('not-found','La invitación no está disponible.');
      const r = room(invite.leagueId), me = await tx.get(rows(r,'members').doc(uid));
      if (me.exists) return {leagueId:r.id};
      if (now >= invite.expiresAt) fail('not-found','La invitación venció. Pide un enlace nuevo.');
      const league = await tx.get(r);
      if (!league.exists) fail('not-found','La liga no está disponible.');
      const profile = (await tx.get(user(uid))).data();
      const former = await tx.get(rows(r,'players').where('uid','==',uid).limit(1));
      const p = former.empty ? rows(r,'players').doc() : former.docs[0].ref;
      const name = former.empty ? nameFor(profile,auth) : former.docs[0].data().name;
      if (former.empty) tx.create(p,linkedPlayer(uid,name,profile,now));
      else tx.update(p,{active:true});
      saveMembership(tx,r,uid,p.id,name,'player',now);
      return {leagueId:r.id};
    });
  }

  const r = room(d.leagueId);
  switch (action) {
    case 'updateLeague': {
      const next = leagueUpdate(d);
      await db.runTransaction(async tx => {
        await membership(tx,r,uid,adminOnly);
        tx.update(r,next);
      });
      return ok;
    }
    case 'invite':
    case 'listInvites':
    case 'revokeInvite': {
      const invites = db.collection('invitations');
      return db.runTransaction(async tx => {
        await membership(tx,r,uid,adminOnly);
        if (action === 'revokeInvite') {
          const ref = invites.doc(hashCode(readCode(d.code))), snap = await tx.get(ref);
          if (!snap.exists || snap.data().leagueId !== r.id) fail('not-found','Invitación no encontrada.');
          const league = (await tx.get(r)).data();
          tx.delete(ref);
          tx.update(r,{inviteRevision:(league.inviteRevision ?? 0)+1});
          return ok;
        }
        // Invitation records are never readable from a client. Codes expire after seven days.
        const existing = await tx.get(invites.where('leagueId','==',r.id).limit(maxInvites));
        const valid = existing.docs.filter(s => s.data().expiresAt > now);
        if (action === 'listInvites') return {invites:valid.map(s => {
          const {code,createdAt,expiresAt} = s.data(); return {code,createdAt,expiresAt};
        }).sort((a,b)=>b.createdAt-a.createdAt)};
        const league = (await tx.get(r)).data();
        if (valid.length >= maxInvites) fail('resource-exhausted','Revoca una invitación antes de crear otra.');
        for (const old of existing.docs) if (old.data().expiresAt <= now) tx.delete(old.ref);
        const code = inviteCode(), expiresAt = now + oneWeek;
        tx.update(r,{inviteRevision:(league.inviteRevision ?? 0)+1});
        tx.create(invites.doc(hashCode(code)),{leagueId:r.id,code,createdAt:now,expiresAt,createdBy:uid});
        return {code,expiresAt};
      });
    }
    case 'addPlayer': {
      const name = text(d.name,60,'Nombre'), image = avatar(d.avatar), p = rows(r,'players').doc();
      await db.runTransaction(async tx => {
        await membership(tx,r,uid,adminOnly);
        tx.create(p,{uid:null,name,avatar:image,active:true,createdAt:now});
      });
      return {playerId:p.id};
    }
    case 'playerActive': {
      if (typeof d.active !== 'boolean') fail('invalid-argument','El estado del jugador no es válido.');
      const p = rows(r,'players').doc(id(d.playerId));
      await db.runTransaction(async tx => {
        await membership(tx,r,uid,adminOnly);
        const snap = await tx.get(p);
        if (!snap.exists) fail('not-found','No encontré al jugador.');
        tx.update(p,{active:d.active});
      });
      return ok;
    }
    case 'leaveLeague':
    case 'removeMember':
    case 'setMemberRole': {
      const target = action === 'leaveLeague' ? uid : id(d.uid);
      const newRole = action === 'setMemberRole' ? choice(d.role,roles,'Permiso') : null;
      await db.runTransaction(async tx => {
        const operator = await membership(tx,r,uid,action === 'leaveLeague' ? roles : adminOnly);
        const subject = uid === target ? operator : await membership(tx,r,target);
        const currentRole = subject.data().role;
        const adminIds = (await tx.get(r)).data().adminIds;
        const remaining = adminIds.filter(x => x !== target);
        const nextAdmins = newRole === 'admin' ? [...remaining,target] : remaining;
        if (!nextAdmins.length) fail('failed-precondition','Deja a otro administrador antes de salir o cambiar este permiso.');
        if (currentRole === 'admin' || newRole === 'admin') tx.update(r,{adminIds:nextAdmins});
        const index = home(target,r.id);
        if (newRole) {
          tx.update(subject.ref,{role:newRole});
          tx.update(index,{role:newRole});
        } else {
          const playerId = subject.data().playerId;
          if (playerId) tx.update(rows(r,'players').doc(playerId),{active:false});
          tx.delete(subject.ref);
          tx.delete(index);
        }
      });
      return ok;
    }
    case 'linkPlayer': {
      const target = id(d.uid), newId = id(d.playerId);
      await db.runTransaction(async tx => {
        await membership(tx,r,uid,adminOnly);
        const subject = await membership(tx,r,target);
        const formerId = subject.data().playerId;
        if (formerId === newId) return;
        const player = rows(r,'players').doc(newId), record = await tx.get(player);
        if (!record.exists) fail('not-found','No encontré al jugador invitado.');
        if (record.data().uid) fail('failed-precondition','Ese jugador ya está vinculado a una cuenta.');
        if (formerId) {
          const matches = rows(r,'matches');
          const former = await tx.get(rows(r,'players').doc(formerId));
          const inA = await tx.get(matches.where('a','array-contains',formerId).limit(1));
          const inB = await tx.get(matches.where('b','array-contains',formerId).limit(1));
          if (!inA.empty || !inB.empty) fail('failed-precondition','La cuenta ya tiene partidos en otro perfil. No se puede fusionar sin revisar el historial.');
          if (former.exists) tx.delete(former.ref);
        }
        tx.update(player,{uid:target,active:true});
        tx.update(subject.ref,{playerId:newId,name:record.data().name});
        tx.update(home(target,r.id),{playerId:newId});
      });
      return ok;
    }
    case 'createSeason': {
      const name = text(d.name,70,'Nombre de la temporada'), season = rows(r,'seasons').doc();
      await db.runTransaction(async tx => {
        await membership(tx,r,uid,adminOnly);
        tx.create(season,{name,createdAt:now});
      });
      return {seasonId:season.id};
    }
    case 'startMatch': {
      const config = formation(d);
      const ref = rows(r,'matches').doc();
      return db.runTransaction(async tx => {
        await membership(tx,r,uid,canRecord);
        const league = (await tx.get(r)).data();
        if (league.activeMatchId) {
          const pending = await tx.get(rows(r,'matches').doc(league.activeMatchId));
          if (pending.data()?.status === 'live') fail('failed-precondition','Termina el partido en curso antes de iniciar otro.');
        }
        if (config.seasonId && !(await tx.get(rows(r,'seasons').doc(config.seasonId))).exists) {
          fail('invalid-argument','La temporada no pertenece a esta liga.');
        }
        const roster = await tx.getAll(...[...config.a,...config.b].map(p=>rows(r,'players').doc(p)));
        if (roster.some(p=>!p.exists || !p.data().active)) fail('invalid-argument','Hay jugadores que no están activos en esta liga.');
        const playerNames = Object.fromEntries(roster.map(p=>[p.id,p.data().name]));
        tx.create(ref,{...config,playerNames,leagueId:r.id,status:'live',goals:[],...tally([]),
          createdAt:now,updatedAt:now,createdBy:uid,startedAt:now});
        tx.update(r,{activeMatchId:ref.id});
        return {matchId:ref.id};
      });
    }
    case 'goal':
    case 'undo':
    case 'finish':
    case 'correct':
      return matchAction(r,d,uid,now);
    default:
      fail('invalid-argument','Acción no reconocida.');
  }
}

async function matchAction(roomRef, d, uid, now) {
  const ref = rows(roomRef,'matches').doc(id(d.matchId));
  const action = d.action;
  return db.runTransaction(async tx => {
    await membership(tx,roomRef,uid,action === 'correct' ? adminOnly : canRecord);
    const snap = await tx.get(ref);
    if (!snap.exists) fail('not-found','No encontré el partido.');
    const match = snap.data();
    if (action === 'finish') {
      if (match.status === 'final') return ok;
      const league = (await tx.get(roomRef)).data();
      tx.update(ref,{status:'final',...tally(match.goals),finishedAt:now,finishedBy:uid,updatedAt:now});
      if (league.activeMatchId === ref.id) tx.update(roomRef,{activeMatchId:null});
      return ok;
    }
    const correction = action === 'correct';
    if (match.status !== (correction ? 'final' : 'live')) {
      fail('failed-precondition',correction ? 'Finaliza el partido antes de hacer una corrección.' : 'El partido ya terminó.');
    }
    const mode = correction ? choice(d.mode ?? (d.team ? 'add' : 'remove'),['add','remove'],'Corrección') : action === 'goal' ? 'add' : 'remove';
    const eventId = d.eventId == null && action === 'undo' ? match.goals.at(-1)?.id : id(d.eventId);
    if (!eventId) return ok;
    const eventRef = rows(ref,'events').doc(eventId);
    const existing = await tx.get(eventRef);
    let goals;
    if (mode === 'add') {
      const e = goalFrom({...d,eventId},match,uid,now);
      if (existing.exists) {
        const earlier = existing.data();
        if (earlier.by === uid && earlier.team === e.team && earlier.kind === e.kind && earlier.playerId === e.playerId) return ok;
        fail('already-exists','Ya existe un registro distinto con ese identificador.');
      }
      if (match.goals.length >= maxGoals) fail('resource-exhausted','Este partido alcanzó el límite de goles.');
      goals = [...match.goals,e];
      tx.create(eventRef,{...e,active:true});
      if (correction) tx.create(rows(ref,'audit').doc(),{action:'add',eventId,after:e,by:uid,at:now});
    } else {
      if (existing.exists && existing.data().active === false) return ok;
      const event = match.goals.find(g=>g.id === eventId);
      if (!event || !existing.exists) fail('not-found','No encontré ese gol.');
      if (!correction && match.goals.at(-1)?.id !== eventId) fail('failed-precondition','El marcador cambió. Revisa el último gol y vuelve a intentar.');
      goals = match.goals.filter(g=>g.id !== eventId);
      tx.update(eventRef,{active:false,removedBy:uid,removedAt:now});
      if (correction) tx.create(rows(ref,'audit').doc(),{action:'remove',eventId,before:event,by:uid,at:now});
    }
    tx.update(ref,{goals,...tally(goals),updatedAt:now});
    return ok;
  });
}

exports.leagueAction = onCall({region:'us-central1',maxInstances:5},async request => {
  if (!request.auth) throw new HttpsError('unauthenticated','Necesitas iniciar sesión.');
  const d = request.data;
  if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.action !== 'string' || d.action.length > 40) {
    throw new HttpsError('invalid-argument','La solicitud no es válida.');
  }
  try {
    return await run(request.auth,d);
  } catch(err) {
    if (err instanceof DomainError) throw new HttpsError(err.code,err.message);
    logError('Error al procesar una acción de Liga de Changuitas',{action:d.action,code:err?.code});
    throw new HttpsError('internal','No pudimos guardar el cambio. Revisa la conexión y vuelve a intentar.');
  }
});
