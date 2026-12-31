// Controllo rigoroso di cio' che arriva dalla rete: uno stato malformato viene scartato e il gioco va avanti
// con quello buono che ha gia'. Qui si controlla tutto cio' che il motore poi usa senza farsi domande.

import { GOAL } from './board.js';
import { PAWNS, MAX_PLAYERS, SCHEMA, ACK_RING, MAX_CLAIMS, PHASE_CELLS, STATS, HISTORY } from './engine.js';
import { cleanName } from './names.js';

/** Identificativi generati da noi: p/s/c piu' 9 caratteri non ambigui. Nessun nome di proprieta' JS ha questa forma. */
const ID = /^[psc][A-HJ-NP-Za-km-z2-9]{9}$/;
export const isId = x => typeof x === 'string' && ID.test(x);

export const CODE_CHARS = 'CDFGHJKMNPQRTVWXY34679';
export const CODE_LEN = 6;
const CODE = new RegExp(`^[${CODE_CHARS}]{${CODE_LEN}}$`);
export const isCode = x => typeof x === 'string' && CODE.test(x);

const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const isTime = x => typeof x === 'number' && x > 1.5e12 && x < 1e14;
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isStr = (x, max) => typeof x === 'string' && x.length <= max;
const unique = l => new Set(l).size === l.length;
const list = (x, max, ok) => Array.isArray(x) && x.length <= max && x.every(ok);

const PHASES = ['lobby', 'seats', 'play', 'end'];
const FX = ['turn', 'die', 'walk', 'fly', 'note', 'skip', 'out', 'bath', 'join', 'left', 'kick', 'win'];
const TASK_LEN = { land: 2, fly: 3, again: 2, back: 2, pause: 2 };

export function validCmd(m) {
  return isObj(m) && isId(m.p) && isId(m.id) && isStr(m.k, 12)
    && (m.st === undefined || isInt(m.st, 0, 1e9)) && (m.n === undefined || isInt(m.n, 0, 1e9)) && (m.at === undefined || isTime(m.at)) && (m.a === undefined || isObj(m.a)) && JSON.stringify(m.a || {}).length < 900;
}

function validPhase(ph, has) {
  if (!isObj(ph) || !has(ph.a)) return false;
  if (ph.k === 'roll') return has(ph.by) && (ph.again === undefined || ph.again === 1);
  if (!Object.prototype.hasOwnProperty.call(PHASE_CELLS, ph.k) || !PHASE_CELLS[ph.k].includes(ph.c)) return false;
  // mappa { giocatore: intero ammesso }, con soli giocatori presenti
  const map = (o, ok) => isObj(o) && Object.keys(o).every(id => has(id) && ok(o[id]));
  switch (ph.k) {
    case 'die': case 'opt': case 'info': case 'go': return has(ph.by);
    case 'pick': return has(ph.by) && list(ph.from, MAX_PLAYERS, has) && ph.from.length > 0 && unique(ph.from)
      && isInt(ph.max, 1, ph.from.length) && isInt(ph.min, 0, ph.max) && (ph.sg === undefined || (ph.sg === 'b' && ph.c === 52));
    case 'drink': return map(ph.d, n => isInt(n, 1, 99)) && Object.keys(ph.d).length > 0 && map(ph.ok, n => n === 1)
      && Object.keys(ph.ok).every(id => ph.d[id]) && (ph.sel === undefined || isId(ph.sel));
    case 'ask': return map(ph.r, n => n === 0 || n === 1 || (n === 3 && (ph.c === 26 || ph.c === 27)));
    case 'all': return map(ph.r, n => isInt(n, 1, 6));
    case 'kiss': return list(ph.who, 2, has) && ph.who.length === 2 && unique(ph.who)
      && list(ph.r, 2, id => ph.who.includes(id)) && unique(ph.r) && ph.no === undefined;
    case 'pause': return isTime(ph.until);
    default: return false;
  }
}

function validFx(f) {
  return isObj(f) && isInt(f.i, 1, 1e9) && FX.includes(f.k)
    && ['p', 'a'].every(k => f[k] === undefined || isId(f[k]))
    && ['f', 't', 'c'].every(k => f[k] === undefined || isInt(f[k], 0, GOAL))
    && (f.v === undefined || isInt(f.v, 1, 6)) && (f.m === undefined || isStr(f.m, 12))
    && (f.n === undefined || isStr(f.n, 48)) && (f.who === undefined || list(f.who, 2, isId))
    && (!['turn', 'die', 'walk', 'fly', 'skip', 'out', 'bath', 'join', 'win'].includes(f.k) || isId(f.p))
    && (!['walk', 'fly'].includes(f.k) || (f.f !== undefined && f.t !== undefined))
    && (f.k !== 'die' || f.v !== undefined) && (f.k !== 'note' || (f.m !== undefined && f.c !== undefined && f.a !== undefined));
}

function check(s) {
  if (!isObj(s) || s.v !== SCHEMA || !isCode(s.code)) return false;
  if (!['term', 'rev', 'step', 'game', 'turnNo', 'chain', 'fxn'].every(k => isInt(s[k], 0, 1e9)) || !isInt(s.quake, 0, 1)) return false;
  if (!isId(s.host) || !isId(s.owner) || !PHASES.includes(s.phase) || !isTime(s.born) || !isTime(s.upd)) return false;
  if (s.hs !== undefined && !isInt(s.hs, 1, 1e6)) return false;
  if (!isStr(s.seed, 48) || !s.seed || !isObj(s.opt) || typeof s.opt.exact !== 'boolean') return false;
  if (!Array.isArray(s.players) || s.players.length > MAX_PLAYERS) return false;

  const ids = new Set();
  const pawns = new Set();
  for (const p of s.players) {
    if (!isObj(p) || !isId(p.id) || ids.has(p.id)) return false;
    ids.add(p.id);
    if (!isStr(p.name, 48) || !p.name || p.name !== cleanName(p.name)) return false;
    if (p.pawn !== null && (!PAWNS.includes(p.pawn) || pawns.has(p.pawn))) return false;
    if (p.pawn) pawns.add(p.pawn);
    if (!isInt(p.pos, 0, GOAL) || !isInt(p.sips, 0, 1e6) || !isInt(p.skip, 0, 999) || !isInt(p.beer, 0, 1) || !isInt(p.bath, 0, 1) || !isInt(p.n, 0, 1e9)) return false;
    // campi nuovi della versione 8: chi riprende una partita piu' vecchia non li ha
    if (p.sex !== undefined && ![null, 'm', 'f'].includes(p.sex)) return false;
    if (p.h !== undefined && !list(p.h, HISTORY + 2, x => isInt(x, 0, GOAL))) return false;
    if (p.st !== undefined && !(isObj(p.st) && STATS.every(k => isInt(p.st[k], 0, 1e6)))) return false;
  }
  const has = id => typeof id === 'string' && ids.has(id);

  if (!list(s.gone, 40, isId) || !list(s.fx, 40, validFx)) return false;
  if (!list(s.extra, MAX_PLAYERS * 2, x => isObj(x) && isStr(x.id, 40) && has(x.p) && isInt(x.n, 1, 9999) && ['attesa', 'bagno'].includes(x.w))) return false;
  if (!list(s.claims, MAX_CLAIMS, x => isObj(x) && isId(x.id) && isId(x.by) && isId(x.target) && isTime(x.at) && [null, 0, 1].includes(x.ok))) return false;
  if (!isObj(s.acks) || !Object.keys(s.acks).every(id => has(id) && list(s.acks[id], ACK_RING, r => Array.isArray(r) && r.length === 2 && isId(r[0]) && isStr(r[1], 12)))) return false;
  if (!list(s.q, 80, t => Array.isArray(t) && Object.prototype.hasOwnProperty.call(TASK_LEN, t[0]) && t.length === TASK_LEN[t[0]] && has(t[1]) && (t[0] !== 'fly' || isInt(t[2], 0, GOAL)))) return false;
  if (s.win !== null && !isId(s.win)) return false;
  if (s.seats !== null) {
    if (!isObj(s.seats) || !list(s.seats.acts, MAX_PLAYERS, a => Array.isArray(a) && a.length === 2 && has(a[0]) && (a[1] === 0 || a[1] === 1))) return false;
    if (!unique(s.seats.acts.map(a => a[0]))) return false;
  }
  if (s.phase === 'seats' && !s.seats) return false;
  if (s.phase === 'play') return has(s.turn) && s.players.length >= 2 && validPhase(s.ph, has);
  return s.ph === null;
}

export function validState(s) {
  try { return check(s); } catch { return false; }
}
