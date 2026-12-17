/* eslint-disable @typescript-eslint/no-require-imports -- Firebase Functions package uses CommonJS. */
'use strict';
const { randomBytes, createHash } = require('node:crypto');

const roles = ['admin', 'scorer', 'player'];
const kinds = ['goal', 'own', 'unassigned'];
const sides = ['a', 'b'];
const presets = new Set('negro blanco rojo azul verde amarillo naranjo naranja morado rosado gris celeste multicolor raya rayas franjas black white red blue green yellow orange purple pink gray grey sky stripes striped teal emerald slate violet amber cyan lime navy rainbow multi stripe'.split(' '));
const maxGoals = 300;
const shieldIcons = new Set(['⚽','🏆','🦁','🐺','🦅','🔥','⚡','🌙','⛰️','🇨🇱']);

class DomainError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, message) => { throw new DomainError(code, message); };
const choice = (value, options, label) => {
  if (!options.includes(value)) fail('invalid-argument', label + ' inválido.');
  return value;
};
const text = (value, max, label, optional = false) => {
  if (optional && value == null) return '';
  if (typeof value !== 'string' || value.length > max * 2) fail('invalid-argument', label + ' no es válido.');
  const clean = value.trim();
  if ((!optional && !clean) || Array.from(clean).length > max || /\p{Cc}/u.test(clean)) {
    fail('invalid-argument', label + ' no es válido.');
  }
  return clean;
};
const id = value => {
  if (typeof value !== 'string' || (!/^[A-Za-z0-9_-]{1,128}$/.test(value) || /^__.*__$/.test(value))) fail('invalid-argument', 'Identificador inválido.');
  return value;
};
function color(value) {
  // Only known presets and safe CSS hex values reach the UI.
  const s = text(value, 48, 'Color');
  if (presets.has(s.toLowerCase()) || /^(?:multi|multicolor|rayas|franjas|stripe|stripes|striped)(?::#[0-9a-f]{6}(?:(?:,|:|\/|\|)#[0-9a-f]{6}){1,2})?$/i.test(s) || /^#[0-9a-f]{6}$/i.test(s)) return s;
  fail('invalid-argument', 'Elige un color de camiseta válido.');
}
const avatar = value => {
  const s = text(value, 420, 'Avatar', true);
  if (!s || /^(?:\p{Emoji_Presentation}|\p{Emoji_Modifier}|\u200d|\ufe0f){1,12}$/u.test(s)) return s;
  try {
    const url = new URL(s);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* invalid URL: show the validation message below */ }
  fail('invalid-argument', 'Usa un ícono o un enlace HTTPS para el avatar.');
};
const shield = value => {
  const s = text(value, 420, 'Escudo', true);
  if (shieldIcons.has(s) || /^[A-Za-z0-9_-]{1,24}$/.test(s)) return s;
  return avatar(s);
};
const inviteCode = () => randomBytes(18).toString('base64url');
const hashCode = value => createHash('sha256').update(value).digest('hex');
const readCode = value => {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{24}$/.test(value.trim())) fail('invalid-argument', 'El código de invitación no es válido.');
  return value.trim();
};
function formation(data) {
  const format = choice(data.format, [5,6,7], 'Formato');
  if (!Array.isArray(data.a) || !Array.isArray(data.b) || data.a.length !== format || data.b.length !== format) {
    fail('invalid-argument', 'Cada equipo debe tener ' + format + ' jugadores.');
  }
  const a = data.a.map(id), b = data.b.map(id);
  if (new Set([...a,...b]).size !== 2 * format) fail('invalid-argument', 'Un jugador no puede repetirse.');
  if (!Number.isSafeInteger(data.when) || data.when < Date.UTC(2000,0,1) || data.when >= Date.UTC(2100,0,1)) {
    fail('invalid-argument', 'La fecha del partido no es válida.');
  }
  return {format,a,b,when:data.when,colorA:color(data.colorA),colorB:color(data.colorB),
    venue:text(data.venue,100,'Cancha',true),location:text(data.location,150,'Ubicación',true),
    seasonId:data.seasonId ? id(data.seasonId) : null};
}
function goalFrom(data, match, by, at) {
  const eventId = id(data.eventId);
  const team = choice(data.team, sides, 'Equipo');
  const kind = choice(data.kind, kinds, 'Tipo de gol');
  const playerId = data.playerId == null ? null : id(data.playerId);
  if (kind === 'goal' && (!playerId || !match[team].includes(playerId))) {
    fail('invalid-argument', 'Ese jugador no pertenece al equipo que anotó.');
  }
  if (kind === 'own' && playerId && !match[team === 'a' ? 'b' : 'a'].includes(playerId)) {
    fail('invalid-argument', 'El autogol debe corresponder al equipo contrario.');
  }
  if (kind === 'unassigned' && playerId !== null) fail('invalid-argument', 'Un gol sin asignar no puede tener jugador.');
  return {id:eventId,team,playerId,kind,at,by};
}
function tally(goals) {
  const scoreA = goals.filter(g => g.team === 'a').length;
  const scoreB = goals.filter(g => g.team === 'b').length;
  return {scoreA,scoreB,winner:scoreA === scoreB ? 'draw' : scoreA > scoreB ? 'a' : 'b'};
}

module.exports = {DomainError,fail,choice,text,id,avatar,shield,inviteCode,readCode,hashCode,formation,goalFrom,tally,roles,maxGoals};
