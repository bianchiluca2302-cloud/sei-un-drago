// Controllo rigoroso di cio' che arriva dalla rete: uno stato malformato non entra mai nel gioco.

import { GOAL } from './board.js';
import { PAWNS, MAX_PLAYERS, SCHEMA } from './engine.js';
import { cleanName } from './names.js';

const ID = /^[A-Za-z0-9_-]{4,24}$/;
const isId = x => typeof x === 'string' && ID.test(x);
const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const isTime = x => typeof x === 'number' && x > 1.5e12 && x < 1e14;
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const PHASES = ['lobby', 'seats', 'play', 'end'];
const KINDS = ['roll', 'die', 'all', 'pick', 'opt', 'ask', 'drink', 'kiss', 'pause', 'info', 'go'];
const TASKS = ['land', 'drink', 'walk', 'fly', 'again', 'back', 'pause'];

export const CODE_CHARS = 'CDFGHJKMNPQRTVWXY34679';
export const CODE_LEN = 5;
const CODE = new RegExp(`^[${CODE_CHARS}]{${CODE_LEN}}$`);
export const isCode = x => typeof x === 'string' && CODE.test(x);
export { isId };

export function validCmd(m) {
  return isObj(m) && isId(m.p) && isId(m.id) && typeof m.k === 'string' && m.k.length < 12
    && (m.st === undefined || isInt(m.st, 0, 1e9)) && (m.a === undefined || isObj(m.a)) && JSON.stringify(m.a || {}).length < 900;
}

export function validState(s) {
  try {
    if (!isObj(s) || s.v !== SCHEMA || !isCode(s.code)) return false;
    if (!isInt(s.term, 0, 1e9) || !isInt(s.rev, 0, 1e9) || !isInt(s.step, 0, 1e9)) return false;
    if (!isId(s.host) || !isId(s.owner) || !PHASES.includes(s.phase) || !isTime(s.born) || !isTime(s.upd)) return false;
    if (typeof s.seed !== 'string' || s.seed.length > 48 || !isObj(s.opt)) return false;
    if (!Array.isArray(s.players) || s.players.length > MAX_PLAYERS) return false;
    const ids = new Set();
    const pawns = new Set();
    for (const p of s.players) {
      if (!isObj(p) || !isId(p.id) || ids.has(p.id)) return false;
      ids.add(p.id);
      if (typeof p.name !== 'string' || !p.name || p.name !== cleanName(p.name)) return false;
      if (p.pawn !== null && (!PAWNS.includes(p.pawn) || pawns.has(p.pawn))) return false;
      if (p.pawn) pawns.add(p.pawn);
      if (!isInt(p.pos, 0, GOAL) || !isInt(p.sips, 0, 1e5) || !isInt(p.skip, 0, 99)) return false;
    }
    const has = id => ids.has(id);
    if (!Array.isArray(s.gone) || s.gone.length > 40 || !s.gone.every(isId)) return false;
    if (!Array.isArray(s.q) || s.q.length > 80 || !s.q.every(t => Array.isArray(t) && TASKS.includes(t[0]) && isId(t[1]))) return false;
    if (!Array.isArray(s.fx) || s.fx.length > 40 || !s.fx.every(f => isObj(f) && isInt(f.i, 0, 1e9) && typeof f.k === 'string')) return false;
    if (!Array.isArray(s.extra) || !s.extra.every(x => isObj(x) && has(x.p) && isInt(x.n, 1, 999) && typeof x.id === 'string')) return false;
    if (!Array.isArray(s.claims) || s.claims.length > 8 || !s.claims.every(x => isObj(x) && isId(x.id) && isId(x.by) && isId(x.target))) return false;
    if (!isObj(s.acks)) return false;
    if (s.seats !== null && !(isObj(s.seats) && Array.isArray(s.seats.acts) && s.seats.acts.every(a => Array.isArray(a) && has(a[0])))) return false;
    if (s.phase === 'play') {
      const ph = s.ph;
      if (!has(s.turn) || !isObj(ph) || !KINDS.includes(ph.k) || !has(ph.a)) return false;
      if (ph.by !== undefined && !has(ph.by)) return false;
      if (ph.k !== 'roll' && !isInt(ph.c, 1, GOAL)) return false;
      if (ph.k === 'drink' && !(isObj(ph.d) && isObj(ph.ok) && Object.keys(ph.d).every(has))) return false;
      if (ph.k === 'pick' && !(Array.isArray(ph.from) && ph.from.every(has) && isInt(ph.min, 0, 12) && isInt(ph.max, 1, 12))) return false;
      if ((ph.k === 'ask' || ph.k === 'all') && !(isObj(ph.r) && Object.keys(ph.r).every(has))) return false;
      if (ph.k === 'kiss' && !(Array.isArray(ph.who) && ph.who.every(has) && Array.isArray(ph.r))) return false;
      if (ph.k === 'pause' && !isTime(ph.until)) return false;
    }
    if (s.phase === 'seats' && !s.seats) return false;
    return true;
  } catch { return false; }
}
