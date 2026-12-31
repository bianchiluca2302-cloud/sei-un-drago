// Motore di gioco puro: riceve uno stato e un comando, restituisce lo stato nuovo.
// Non conosce ne' rete ne' grafica. Lo stato e' solo JSON, quindi si puo' salvare e spedire.
//
// Garanzie su cui si appoggia il resto:
//  - ogni comando ha un id: lo stesso id non viene mai eseguito due volte (state.acks);
//  - i comandi di gioco sono legati al passo (state.step): se il passo e' cambiato valgono 'stale';
//  - il dado dipende solo da seme, passo e giocatore: chiunque faccia da arbitro ottiene lo stesso numero.

import { GOAL, CELLS } from './board.js';
import { cleanName, sameName } from './names.js';

export const SCHEMA = 1;
export const MAX_PLAYERS = 12;
export const MIN_PLAYERS = 2;
export const PAUSE_MS = 120000;
export const CLAIM_MS = 180000;
export const PAWNS = ['papera', 'boccale', 'peperoncino', 'cocktail', 'polpo', 'razzo', 'fantasma', 'gatto', 'cactus', 'uovo', 'elmo', 'fungo', 'ciambella', 'avocado'];

const MAX_CHAIN = 12;
export const ACK_RING = 10;
const FX_RING = 28;
const GONE_RING = 30;
export const MAX_CLAIMS = 6;

const clone = o => JSON.parse(JSON.stringify(o));
/** Solo proprieta' proprie: "constructor" e "__proto__" non devono mai pescare dal prototipo. */
const owns = Object.hasOwn || ((o, k) => Object.prototype.hasOwnProperty.call(o, k));

/** Dado a sei facce, deterministico: stesso seme, passo e giocatore danno sempre lo stesso numero. */
export function die(seed, step, pid) {
  const s = `${seed}|${step}|${pid}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) % 6 + 1;
}

/** Conti della partita: t turni, r tiri, d somma dei dadi, x sei usciti, up/dn caselle avanti e indietro, b bevute, m la piu' grossa, g sorsi fatti bere scegliendo. */
export const STATS = ['t', 'r', 'd', 'x', 'up', 'dn', 'b', 'm', 'g'];
const blank = () => Object.fromEntries(STATS.map(k => [k, 0]));
/** h = casella a intervalli regolari di turni (ogni s.hs turni), per disegnare l'andamento a fine partita. */
const fresh = () => ({ pos: 0, sips: 0, skip: 0, beer: 0, bath: 0, st: blank(), h: [] });
export const HISTORY = 40;
/** 'm', 'f' oppure null se non si sa (partite cominciate con una versione vecchia). */
const cleanSex = x => (x === 'm' || x === 'f' ? x : null);

export function newPlayer(id, name, sex) {
  return { id, name, sex: cleanSex(sex), pawn: null, ...fresh(), n: 0 };
}

export function newRoom({ code, id, name, seed, now, sex }) {
  return {
    v: SCHEMA, code, term: 0, rev: 0, host: id, owner: id,
    phase: 'lobby', born: now, upd: now, game: 0, opt: { exact: false },
    seed, step: 1, players: [newPlayer(id, name, sex)], gone: [], seats: null,
    turn: null, turnNo: 0, ph: null, q: [], chain: 0, quake: 0,
    fx: [], fxn: 0, extra: [], claims: [], acks: {}, win: null,
  };
}

// ---------------------------------------------------------------- letture

export const playerOf = (s, id) => s.players.find(p => p.id === id) || null;
const idxOf = (s, id) => s.players.findIndex(p => p.id === id);

/** Chi viene dopo nell'ordine siede alla SINISTRA, chi viene prima alla DESTRA (giro in senso orario). */
export function leftOf(s, id, k = 1) {
  const i = idxOf(s, id); const n = s.players.length;
  return i < 0 ? null : s.players[(i + k) % n].id;
}
export function rightOf(s, id, k = 1) {
  const i = idxOf(s, id); const n = s.players.length;
  return i < 0 ? null : s.players[((i - k) % n + n) % n].id;
}
/** Tutti gli altri, a partire dalla sinistra. */
export function othersOf(s, id) {
  const out = [];
  for (let k = 1; k < s.players.length; k++) out.push(leftOf(s, id, k));
  return out;
}

/** La persona accanto: destra e sinistra sono ugualmente vicine, quindi tra le due decide la sorte (uguale per ogni arbitro). */
export const nearOf = (s, id) => (die(s.seed, s.step, id + '~') % 2 ? leftOf(s, id) : rightOf(s, id));
/** Chi siede dall'altra parte del tavolo tondo: una persona sola, oppure tutte quelle nel terzo di tavolo opposto. */
export function facingOf(s, id, all = false) {
  const n = s.players.length; const off = k => Math.abs(2 * k - n);
  const seats = Array.from({ length: n - 1 }, (_, i) => i + 1);
  if (all) return seats.filter(k => 3 * off(k) <= n).map(k => leftOf(s, id, k));
  const best = seats.filter(k => off(k) === n % 2);
  return [leftOf(s, id, best[die(s.seed, s.step, id + '~') % best.length])];
}

/** Chi ha i comandi da capotavola: chi ha creato la stanza, o un sostituto se e' assente. */
export function managerOf(s, online) {
  const on = id => !online || online.has(id);
  if (playerOf(s, s.owner) && on(s.owner)) return s.owner;
  if (playerOf(s, s.host) && on(s.host)) return s.host;
  const p = s.players.find(q => on(q.id));
  return p ? p.id : s.owner;
}

/** Da chi si aspetta un'azione adesso. */
export function awaited(s) {
  const ph = s.ph;
  if (s.phase !== 'play' || !ph) return [];
  switch (ph.k) {
    case 'drink': return Object.keys(ph.d).filter(id => !ph.ok[id]);
    case 'ask': return s.players.map(p => p.id).filter(id => ph.r[id] === undefined);
    case 'all': return s.players.map(p => p.id).filter(id => !ph.r[id]);
    case 'kiss': return ph.who.filter(id => !ph.r.includes(id));
    case 'pause': return [];
    default: return [ph.by];
  }
}

/** Puo' far proseguire il gioco senza aspettare chi manca? */
export function mayForce(s, id, online) {
  const ph = s.ph;
  if (s.phase !== 'play' || !ph || !playerOf(s, id)) return false;
  const wait = awaited(s);
  if (online && wait.length && wait.every(w => !online.has(w))) return true;
  if (id === managerOf(s, online)) return true;
  return ['drink', 'ask', 'all', 'pause', 'kiss', 'info', 'go'].includes(ph.k) && (id === s.turn || id === ph.a);
}

export const freePawns = s => PAWNS.filter(w => !s.players.some(p => p.pawn === w));

export const seatOrder = s => s.seats ? [...s.seats.acts.filter(a => !a[1]), ...s.seats.acts.filter(a => a[1])].map(a => a[0]) : [];
export const seatsDone = s => !!s.seats && s.seats.acts.length === s.players.length;

/** Classifica: piu' avanti prima; a pari casella vince chi ha bevuto meno. */
export function ranking(s) {
  return [...s.players].sort((a, b) => (b.id === s.win) - (a.id === s.win) || b.pos - a.pos || a.sips - b.sips);
}

// ---------------------------------------------------------------- motore

class Game {
  constructor(s, env) { this.s = s; this.env = env; }

  get now() { return this.env.now; }
  on(id) { return !this.env.online || this.env.online.has(id); }
  P(id) { return playerOf(this.s, id); }
  isManager(id) { return id === managerOf(this.s, this.env.online); }

  fx(k, data) {
    this.s.fx.push({ i: ++this.s.fxn, k, ...data });
    if (this.s.fx.length > FX_RING) this.s.fx.splice(0, this.s.fx.length - FX_RING);
  }
  ack(p, id, code) {
    if (!owns(this.s.acks, p)) this.s.acks[p] = [];
    const ring = this.s.acks[p];
    ring.push([id, code]);
    if (ring.length > ACK_RING) ring.splice(0, ring.length - ACK_RING);
  }

  phase(ph) { this.s.ph = ph; this.s.step++; }
  then(...tasks) { this.s.q.unshift(...tasks); }

  /** Avanza finche' non serve l'azione di qualcuno. */
  run() {
    const s = this.s;
    let guard = 0;
    while (s.phase === 'play' && !s.ph) {
      if (++guard > 400) { s.q = []; this.endTurn(); return; }
      const t = s.q.shift();
      if (!t) { this.endTurn(); continue; }
      TASKS[t[0]](this, ...t.slice(1));
    }
  }

  start() {
    const s = this.s;
    for (const p of s.players) Object.assign(p, fresh());
    s.hs = 1; s.phase = 'play'; s.game++; s.win = null; s.seats = null; s.extra = []; s.q = []; s.ph = null;
    s.seed = `${s.seed.split('.')[0]}.${s.game}`; s.turnNo = 0;
    this.turn(s.players[0].id);
  }

  turn(id) {
    const s = this.s;
    s.turn = id; s.turnNo++; s.chain = 0; s.quake = 0; s.q = [];
    this.count(id, 't'); this.sample();
    this.fx('turn', { p: id });
    this.phase({ k: 'roll', by: id, a: id });
  }

  /** Aggiunge al conto di un giocatore. */
  count(id, k, n = 1) { const p = this.P(id); if (p) { p.st ||= blank(); p.st[k] += n; } }
  rolled(id, v) { this.count(id, 'r'); this.count(id, 'd', v); if (v === 6) this.count(id, 'x'); }
  /** Sorsi bevuti davvero. */
  sip(id, n) {
    const p = this.P(id);
    if (!n) return;
    p.sips += n; this.count(id, 'b'); p.st.m = Math.max(p.st.m, n);
  }
  /** Segna dove sono tutti. Quando i punti diventano troppi se ne tiene uno su due: lo stato resta piccolo. */
  sample(last) {
    const s = this.s; s.hs ||= 1;
    if (!last && (s.turnNo - 1) % s.hs) return;
    for (const p of s.players) (p.h ||= []).push(p.pos);
    if (last || s.players[0].h.length <= HISTORY) return;
    for (const p of s.players) p.h = p.h.filter((_, i) => i % 2 === 0);
    s.hs *= 2;
  }

  endTurn() {
    const s = this.s;
    let i = idxOf(s, s.turn);
    for (let k = 0; k < 200; k++) {
      i = (i + 1) % s.players.length;
      const p = s.players[i];
      if (p.skip > 0) { p.skip--; this.fx('skip', { p: p.id }); continue; }
      this.turn(p.id);
      return;
    }
  }

  /** Sposta una pedina. how: 'walk' casella per casella, 'fly' salto diretto. */
  move(id, to, how) {
    const p = this.P(id);
    if (!p || p.pos === to) return;
    this.fx(how, { p: id, f: p.pos, t: to });
    this.count(id, to > p.pos ? 'up' : 'dn', Math.abs(to - p.pos));
    p.pos = to;
  }

  /** Avanza con il dado, rispettando l'arrivo esatto se richiesto. */
  advance(id, v) {
    const p = this.P(id);
    const raw = p.pos + v;
    if (raw > GOAL && this.s.opt.exact) {
      this.move(id, GOAL, 'walk');
      this.move(id, GOAL - (raw - GOAL), 'walk');
    } else this.move(id, Math.min(GOAL, raw), 'walk');
    this.then(['land', id]);
  }

  win(id) {
    const s = this.s;
    this.sample(true);
    s.win = id; s.phase = 'end'; s.ph = null; s.q = []; s.extra = []; s.step++;
    this.fx('win', { p: id });
  }

  // --- mattoncini degli effetti

  /** Fa bere: d = { id: quante volte }. Chi non c'e' viene ignorato. */
  drink(c, a, d, sel) {
    const ok = {};
    for (const id of Object.keys(d)) if (this.P(id) && d[id] > 0) ok[id] = d[id];
    if (!Object.keys(ok).length) return this.note('nessuno', c, a);
    const ph = { k: 'drink', c, a, d: ok, ok: {} };
    if (sel) { ph.sel = sel; for (const id of Object.keys(ok)) if (id !== sel) this.count(sel, 'g', ok[id]); }
    this.phase(ph);
  }
  drinkAll(c, a, ids, n = 1, sel) {
    const d = {};
    for (const id of ids) d[id] = n;
    this.drink(c, a, d, sel);
  }

  /** Scelta di persone: si adatta a quanti sono al tavolo e si risolve da sola se non c'e' alternativa. */
  pick(c, a, by, from, min, max, stage) {
    const list = [...new Set(from)].filter(id => this.P(id));
    max = Math.min(max, list.length); min = Math.min(min, max);
    if (!max) return this.note('nessuno', c, a);
    if (min === max && list.length === max) return ON_PICK[c](this, a, list, by, stage);
    const ph = { k: 'pick', c, a, by, from: list, min, max };
    if (stage) ph.sg = stage;
    this.phase(ph);
  }

  option(c, a) { this.phase({ k: 'opt', c, a, by: a }); }
  ask(c, a) { this.phase({ k: 'ask', c, a, r: {} }); }
  cellDie(c, a) { this.phase({ k: 'die', c, a, by: a }); }
  everyoneRolls(c, a) { this.phase({ k: 'all', c, a, r: {} }); }
  info(c, a) { this.phase({ k: 'info', c, a, by: a }); }
  go(c, a) { this.phase({ k: 'go', c, a, by: a }); }
  note(m, c, a, extra) { this.fx('note', { m, c, a, ...extra }); }

  addExtra(id, n, why) {
    const s = this.s;
    const old = why === 'attesa' && s.extra.find(x => x.p === id && x.w === 'attesa');
    if (old) old.n += n;
    else s.extra.push({ id: `${s.step}.${s.fxn}.${s.extra.length}`, p: id, n, w: why });
  }

  /** Chi non ha confermato tiene l'avviso in sospeso: lo ritrova quando riprende il telefono. */
  leavePending() {
    const ph = this.s.ph;
    if (ph && ph.k === 'drink') for (const id of awaited(this.s)) this.addExtra(id, ph.d[id], 'attesa');
  }

  finishAll() {
    const { c, a, r } = this.s.ph;
    const hit = this.s.players.map(p => p.id).filter(id => r[id] && ALL_HIT[c](r[id]));
    this.s.ph = null;
    if (!hit.length) this.note('salvi', c, a);
    else {
      this.drinkAll(c, a, hit);
      if (c === 59) for (const id of hit) this.move(id, 0, 'fly');
    }
  }

  /**
   * Le risposte del bacio restano nella memoria privata dell'arbitro (env.vault) e non entrano mai nello stato
   * pubblicato: li' si vede solo chi ha risposto e, alla fine, l'esito unico per tutti e due.
   */
  votes() {
    const key = `${this.s.code}.${this.s.game}.${this.s.step}`;
    const v = this.env.vault;
    if (!v.kiss || v.kiss.key !== key) v.kiss = { key, yes: new Map() };
    return v.kiss.yes;
  }
  finishKiss(forced) {
    const { c, a, who } = this.s.ph;
    const votes = this.votes();
    const missing = who.some(id => !votes.has(id));
    if (missing && !forced) return;
    this.s.ph = null;
    if (missing || who.some(id => !votes.get(id))) this.drinkAll(c, a, who, 3);
    else this.note('bacio', c, a, { who });
  }

  /** Dopo ogni risposta: se hanno risposto tutti si va avanti. */
  settle() {
    const ph = this.s.ph;
    if (!ph || awaited(this.s).length) return;
    if (ph.k === 'all') this.finishAll();
    else if (ph.k === 'kiss') this.finishKiss(false);
    else if (ph.k === 'drink' || ph.k === 'ask') this.s.ph = null;
    this.run();
  }

  /** Toglie un giocatore dal tavolo senza lasciare la partita bloccata. */
  drop(id) {
    const s = this.s;
    const i = idxOf(s, id);
    if (i < 0) return;
    const prev = s.players[(i - 1 + s.players.length) % s.players.length].id;
    const wasTurn = s.turn === id;
    const quake = s.quake === 1; // a terremoto in corso il giro degli altri va finito lo stesso
    if (wasTurn && !quake) { this.leavePending(); s.extra = s.extra.filter(x => x.p !== id); }
    const after = othersOf(s, id);
    s.players.splice(i, 1);
    s.gone.push(id);
    if (s.gone.length > GONE_RING) s.gone.shift();
    delete s.acks[id];
    s.extra = s.extra.filter(x => x.p !== id);
    s.claims = s.claims.filter(x => x.target !== id);
    if (s.owner === id && s.players.length) s.owner = after.find(x => this.on(x)) || after[0];
    if (s.seats) { s.seats.acts = s.seats.acts.filter(x => x[0] !== id); s.step++; }
    if (s.phase === 'seats' && s.players.length < MIN_PLAYERS) { s.phase = 'lobby'; s.seats = null; s.step++; }
    if (s.phase !== 'play') return;
    if (s.players.length < MIN_PLAYERS) return this.toLobby();
    s.q = s.q.map(t => t[0] === 'pause' && t[1] === id ? ['pause', prev] : t).filter(t => t[1] !== id);
    const ph = s.ph;
    if (wasTurn) {
      s.turn = prev; // il giro riparte da chi viene dopo quella persona
      if (!quake) { s.q = []; s.ph = null; this.endTurn(); return; }
    }
    if (ph && ph.k === 'pause' && ph.a === id) ph.a = prev;
    if (!ph) return this.run();
    if (ph.by === id || ph.a === id) { this.leavePending(); s.ph = null; return this.run(); }
    if (ph.k === 'drink') { delete ph.d[id]; delete ph.ok[id]; }
    if (ph.k === 'ask' || ph.k === 'all') delete ph.r[id];
    if (ph.k === 'kiss' && ph.who.includes(id)) { s.ph = null; this.note('nessuno', ph.c, ph.a); return this.run(); }
    if (ph.k === 'pick') {
      ph.from = ph.from.filter(x => x !== id);
      ph.max = Math.min(ph.max, ph.from.length); ph.min = Math.min(ph.min, ph.max);
      if (!ph.from.length) { s.ph = null; return this.run(); }
    }
    this.settle();
  }

  toLobby() {
    const s = this.s;
    s.phase = 'lobby'; s.seats = null; s.ph = null; s.q = []; s.extra = []; s.turn = null; s.win = null; s.step++;
    for (const p of s.players) Object.assign(p, fresh());
  }
}

// ---------------------------------------------------------------- compiti in coda

const TASKS = {
  land(g, id) {
    const p = g.P(id);
    if (!p) return;
    if (p.pos >= GOAL) return g.win(id);
    if (p.pos === 0) return;
    const s = g.s;
    if (++s.chain > MAX_CHAIN) return g.note('giri', p.pos, id);
    EFFECTS[p.pos](g, id, p.pos);
  },
  fly(g, id, to) { g.move(id, to, 'fly'); },
  again(g, id) { if (g.P(id)) g.phase({ k: 'roll', by: id, a: id, again: 1 }); },
  /** Casella 65: arretra di uno e risolvi; chi e' o finisce a START non fa nulla. */
  back(g, id) {
    const p = g.P(id);
    if (!p || p.pos === 0) return;
    g.s.chain = 0; // ognuno ha la sua catena; la 65 non si ripete, quindi i giri restano finiti
    g.move(id, p.pos - 1, 'walk');
    if (p.pos > 0) TASKS.land(g, id);
  },
  pause(g, id) { g.phase({ k: 'pause', c: 65, a: id, until: g.now + PAUSE_MS }); },
};

// ---------------------------------------------------------------- effetti delle caselle

const drinkSelf = (g, a, c) => g.drinkAll(c, a, [a]);
const free = (g, a, c) => g.note('libera', c, a);
const askAll = (g, a, c) => g.ask(c, a);
const rollSelf = (g, a, c) => g.cellDie(c, a);
const rollAll = (g, a, c) => g.everyoneRolls(c, a);
const choose = (g, a, c) => g.option(c, a);
const others = (g, a) => othersOf(g.s, a);
const everyone = (g, a) => [a, ...othersOf(g.s, a)];
/** Maschi o ragazze: si sa da quando si scrive il nome. Se di qualcuno manca, si chiede a tutti come una volta. */
const bySex = (x, none) => (g, a, c) => {
  if (g.s.players.some(p => !p.sex)) return g.ask(c, a);
  const ids = everyone(g, a).filter(id => g.P(id).sex === x);
  if (ids.length) g.drinkAll(c, a, ids); else g.note(none, c, a);
};
const pickOther = (min, max) => (g, a, c) => g.pick(c, a, a, others(g, a), min, max);

const EFFECTS = {
  1: (g, a, c) => g.drinkAll(c, a, everyone(g, a)),
  2: (g, a, c) => g.drinkAll(c, a, [a, nearOf(g.s, a)]),
  3: (g, a, c) => g.drinkAll(c, a, [nearOf(g.s, a)]),
  4: (g, a, c) => g.drinkAll(c, a, facingOf(g.s, a)),
  5: (g, a, c) => g.go(c, a),
  6: drinkSelf,
  7: (g, a, c) => g.drinkAll(c, a, facingOf(g.s, a, true)),
  8: free,
  9: pickOther(1, 1),
  10: bySex('m', 'nessuno'),
  11: (g, a, c) => g.drinkAll(c, a, [leftOf(g.s, a)]),
  12: pickOther(1, 1),
  13: (g, a, c) => { g.then(['fly', a, 0]); drinkSelf(g, a, c); },
  14: (g, a, c) => {
    const pos = g.s.players.map(p => p.pos);
    const hi = Math.max(...pos), lo = Math.min(...pos);
    g.drinkAll(c, a, everyone(g, a).filter(id => [hi, lo].includes(g.P(id).pos)));
  },
  15: (g, a, c) => {
    const ids = others(g, a).filter(id => g.P(id).sex !== 'm'); const sure = ids.every(id => g.P(id).sex);
    if (ids.length) g.pick(c, a, a, ids, sure ? 1 : 0, 1); else g.note('nessuna', c, a);
  },
  16: pickOther(0, 1),
  17: (g, a, c) => { g.P(a).skip++; drinkSelf(g, a, c); },
  18: free,
  19: bySex('f', 'nessuna'),
  20: (g, a, c) => { g.then(['again', a]); drinkSelf(g, a, c); },
  21: (g, a, c) => { g.P(a).beer = 1; g.info(c, a); },
  22: (g, a, c) => {
    const n = g.s.players.length;
    if (n > 5) g.option(c, a); else g.drinkAll(c, a, [a], 2 * (n - 1));
  },
  23: rollSelf,
  24: rollSelf,
  25: drinkSelf,
  26: askAll,
  27: askAll,
  28: free,
  29: choose,
  30: drinkSelf,
  31: rollSelf,
  32: pickOther(2, 2),
  33: pickOther(3, 3),
  34: pickOther(1, 1),
  35: (g, a, c) => g.go(c, a),
  36: drinkSelf,
  37: (g, a, c) => {
    const ids = others(g, a).filter(id => g.P(id).pos > g.P(a).pos);
    if (ids.length) g.drinkAll(c, a, ids); else g.note('primo', c, a);
  },
  38: free,
  39: (g, a, c) => { g.P(a).bath = 1; g.info(c, a); },
  40: rollSelf,
  41: drinkSelf,
  42: rollAll,
  43: askAll,
  44: (g, a, c) => g.pick(c, a, leftOf(g.s, a), others(g, a), 1, 1),
  45: drinkSelf,
  46: choose,
  47: choose,
  48: free,
  49: (g, a, c) => g.go(c, a),
  50: pickOther(1, 1),
  51: (g, a, c) => g.drinkAll(c, a, [leftOf(g.s, a), leftOf(g.s, a, 2)].filter(id => id !== a)),
  52: (g, a, c) => g.pick(c, a, a, everyone(g, a), 1, 1),
  53: (g, a, c) => g.drinkAll(c, a, [rightOf(g.s, a), leftOf(g.s, a)]),
  54: (g, a, c) => { const r = rightOf(g.s, a); g.pick(c, a, r, others(g, r), 1, 1); },
  55: rollAll,
  56: (g, a, c) => { g.then(['fly', a, 11], ['land', a]); drinkSelf(g, a, c); },
  57: rollAll,
  58: free,
  59: rollAll,
  60: askAll,
  61: askAll,
  62: rollSelf,
  63: askAll,
  64: choose,
  65: (g, a, c) => {
    if (g.s.quake) return g.note('gia', c, a);
    g.s.quake = 1;
    g.then(...everyone(g, a).map(id => ['back', id]), ['pause', a]);
    g.note('terremoto', c, a);
  },
  66: askAll,
  67: (g, a, c) => g.drinkAll(c, a, facingOf(g.s, a, true), 2),
  68: free,
  69: (g, a, c) => g.pick(c, a, a, everyone(g, a), 2, 2),
  70: askAll,
};

/** Dopo la scelta di una o piu' persone. 2, 3, 4, 7 e 67 non si scelgono piu': restano per chi riprende una partita salvata prima. */
const ON_PICK = {
  2: (g, a, ids) => g.drinkAll(2, a, [a, ...ids], 1, a),
  3: (g, a, ids) => g.drinkAll(3, a, ids, 1, a),
  4: (g, a, ids) => g.drinkAll(4, a, ids, 1, a),
  7: (g, a, ids) => g.drinkAll(7, a, ids, 1, a),
  9: (g, a, ids) => g.drinkAll(9, a, [a, ...ids], 1, a),
  12: (g, a, ids) => g.drinkAll(12, a, ids, 2, a),
  15: (g, a, ids) => ids.length ? g.drinkAll(15, a, ids, 1, a) : g.note('nessuna', 15, a),
  16: (g, a, ids) => g.drinkAll(16, a, [a, ...ids], 1, a),
  32: (g, a, ids) => g.drinkAll(32, a, ids, 1, a),
  33: (g, a, ids) => g.drinkAll(33, a, ids, 1, a),
  34: (g, a, ids) => { for (const id of ids) g.move(id, 6, 'fly'); g.drinkAll(34, a, [a, ...ids], 1, a); },
  44: (g, a, ids, by) => g.drinkAll(44, a, [a, ...ids], 1, by),
  50: (g, a, ids) => { for (const id of ids) g.move(id, 0, 'fly'); g.drinkAll(50, a, ids, 1, a); },
  52: (g, a, ids, by, stage) => stage
    ? g.drinkAll(52, a, [by, ...ids], 1, by)
    : g.pick(52, a, ids[0], others(g, ids[0]), 1, 1, 'b'),
  54: (g, a, ids, by) => g.drinkAll(54, a, [by, ...ids], 1, by),
  67: (g, a, ids) => g.drinkAll(67, a, ids, 2, a),
  69: (g, a, ids) => ids.length === 2 ? g.phase({ k: 'kiss', c: 69, a, who: ids, r: [] }) : g.note('nessuno', 69, a),
};

/** Dopo la decisione tra due possibilita'. */
const ON_OPTION = {
  22: (g, a, i) => {
    if (i === 0) g.drinkAll(22, a, [a], g.s.players.length - 1);
    else { g.move(a, 17, 'walk'); g.then(['land', a]); }
  },
  29: (g, a, i) => {
    if (i === 0) g.drinkAll(29, a, [a], 2);
    else { g.move(a, 9, 'fly'); g.then(['land', a]); }
  },
  46: (g, a, i) => g.drinkAll(46, a, i === 0 ? others(g, a) : [a]),
  47: (g, a, i) => g.drinkAll(47, a, i === 0 ? others(g, a) : [a]),
  64: (g, a, i) => {
    if (i !== 0) return g.note('rinuncia', 64, a);
    const d = { [a]: 3 };
    for (const id of others(g, a)) d[id] = 5;
    g.drink(64, a, d);
  },
};

/** Dopo il tiro richiesto dalla casella. */
const ON_DIE = {
  23: (g, a, v) => v <= 3 ? g.drinkAll(23, a, [a]) : g.note('salvo', 23, a, { v }),
  24: (g, a, v) => v >= 4 ? g.drinkAll(24, a, [a]) : g.note('salvo', 24, a, { v }),
  31: (g, a, v) => g.drinkAll(31, a, v % 2 === 0 ? [a] : others(g, a)),
  40: (g, a, v) => g.drinkAll(40, a, [a], v),
  62: (g, a, v) => { g.move(a, 62 - v, 'walk'); g.then(['land', a]); },
};

const ALL_HIT = { 42: v => v === 1, 55: v => v === 6, 57: v => v % 2 === 1, 59: v => v === 3 };

/** Dopo il "vai" di una casella di spostamento. */
const ON_GO = {
  5: (g, a) => { g.move(a, 32, 'fly'); g.then(['land', a]); },
  35: (g, a) => { g.move(a, 6, 'fly'); g.then(['land', a]); },
  49: (g, a) => { g.move(a, 7, 'fly'); g.then(['again', a]); },
};

// ---------------------------------------------------------------- comandi

const isStr = x => typeof x === 'string';
const inPlay = (g, cmd) => g.s.phase === 'play' && g.s.ph && cmd.st === g.s.step;

const COMMANDS = {
  // --- ingresso, uscita, posti
  join(g, p, a) {
    const s = g.s;
    if (g.P(p)) return 'ok';
    if (s.gone.includes(p)) return 'gone';
    if (s.players.length >= MAX_PLAYERS) return 'full';
    const name = cleanName(a.name);
    if (!name) return 'noname';
    if (s.players.some(q => sameName(q.name, name))) return 'name';
    const pl = newPlayer(p, name, a.sex);
    if (s.phase === 'play' || s.phase === 'end') {
      const i = idxOf(s, a.after);
      if (i < 0) return 'where';
      pl.h = (s.players[0].h || []).map(() => 0); // l'andamento parte da START, allineato agli altri
      s.players.splice(i + 1, 0, pl);
    } else s.players.push(pl);
    if (s.phase !== 'lobby') pl.pawn = freePawns(s).includes(a.w) ? a.w : freePawns(s)[0];
    if (s.phase === 'seats') s.step++;
    g.fx('join', { p });
  },
  leave(g, p) { const n = g.P(p).name; g.drop(p); g.fx('left', { n }); },
  kick(g, p, a) {
    if (!g.isManager(p) || a.p === p) return 'no';
    const q = g.P(a.p);
    if (!q) return 'ok';
    g.drop(a.p); g.fx('kick', { n: q.name });
  },
  rename(g, p, a) {
    if (g.s.phase !== 'lobby') return 'no';
    const name = cleanName(a.name);
    if (!name) return 'noname';
    if (g.s.players.some(q => q.id !== p && sameName(q.name, name))) return 'name';
    g.P(p).name = name;
    if (cleanSex(a.sex)) g.P(p).sex = a.sex;
  },
  pawn(g, p, a) {
    if (g.s.phase !== 'lobby') return 'no';
    if (!PAWNS.includes(a.w)) return 'no';
    if (g.s.players.some(q => q.id !== p && q.pawn === a.w)) return 'taken';
    g.P(p).pawn = a.w;
  },
  opt(g, p, a) {
    if (!g.isManager(p) || g.s.phase !== 'lobby') return 'no';
    g.s.opt.exact = !!a.exact;
  },

  // --- riprendere il proprio posto da un altro telefono
  claim(g, p, a, cmd) {
    const s = g.s;
    if (g.P(p)) return 'ok';
    if (s.gone.includes(p)) return 'gone';
    if (!isStr(a.target) || !g.P(a.target)) return 'nobody';
    const same = s.claims.find(x => x.id === cmd.id);
    if (same) return same.by === p && same.target === a.target ? 'dup' : 'no';
    if (g.on(a.target)) return 'online';
    s.claims = s.claims.filter(x => x.by !== p && g.now - x.at < CLAIM_MS); // una richiesta per telefono
    if (s.claims.length >= MAX_CLAIMS) return 'busy';                      // quelle in attesa non si toccano
    s.claims.push({ id: cmd.id, by: p, target: a.target, at: g.now, ok: null });
  },
  claimRes(g, p, a) {
    if (!g.isManager(p)) return 'no';
    // Si conferma esattamente la richiesta vista a schermo: stesso id, stesso telefono, stesso posto.
    const x = g.s.claims.find(y => y.id === a.id && y.by === a.by && y.target === a.target);
    if (!x) return 'stale';
    if (x.ok !== null) return 'ok';
    x.ok = a.yes === true ? 1 : 0;
    if (x.ok) for (const y of g.s.claims) if (y !== x && y.target === x.target && y.ok === null) y.ok = 0;
  },

  // --- giro dei posti a tavola
  seats(g, p) {
    const s = g.s;
    if (!g.isManager(p) || (s.phase !== 'lobby' && s.phase !== 'end')) return 'no';
    if (s.players.length < MIN_PLAYERS) return 'few';
    for (const q of s.players) if (!q.pawn) q.pawn = freePawns(s)[0];
    s.phase = 'seats'; s.seats = { acts: [] }; s.ph = null; s.step++;
  },
  tap(g, p, a, cmd) {
    const s = g.s;
    if (s.phase !== 'seats' || seatsDone(s)) return 'stale';
    const mine = s.seats.acts.find(x => x[0] === p);
    if (mine && !mine[1]) return 'ok';
    if (cmd.st !== s.step) return 'late';
    if (!s.seats.acts.some(x => !x[1]) && !g.isManager(p)) return 'wait';
    s.seats.acts = s.seats.acts.filter(x => x[0] !== p);
    s.seats.acts.push([p, 0]);
    s.step++;
  },
  seatSkip(g, p, a) {
    const s = g.s;
    if (s.phase !== 'seats' || !g.isManager(p)) return 'no';
    if (!g.P(a.p) || s.seats.acts.some(x => x[0] === a.p)) return 'ok';
    s.seats.acts.push([a.p, 1]); // il passo non cambia: l'ultimo che ha toccato e' lo stesso, i tocchi in viaggio restano buoni
  },
  seatUndo(g, p) {
    const s = g.s;
    if (s.phase !== 'seats' || !g.isManager(p)) return 'no';
    if (s.seats.acts.pop()) s.step++;
  },
  seatReset(g, p) {
    const s = g.s;
    if (s.phase !== 'seats' || !g.isManager(p)) return 'no';
    s.seats.acts = []; s.step++;
  },
  /** Chi guida il tavolo mette i posti nell'ordine che vuole: o = tutti i giocatori, una volta ciascuno. */
  seatSort(g, p, a) {
    const s = g.s;
    if (s.phase !== 'seats' || !g.isManager(p)) return 'no';
    if (!seatsDone(s) || !Array.isArray(a.o) || a.o.length !== s.players.length || new Set(a.o).size !== a.o.length || !a.o.every(id => typeof id === 'string' && g.P(id))) return 'stale';
    s.seats.acts = a.o.map(id => [id, 0]); s.step++;
  },
  seatOk(g, p) {
    const s = g.s;
    if (s.phase !== 'seats' || !g.isManager(p)) return 'no';
    if (!seatsDone(s) || s.players.length < MIN_PLAYERS) return 'stale';
    s.players = seatOrder(s).map(id => g.P(id));
    g.start();
  },
  lobby(g, p) {
    if (!g.isManager(p) || (g.s.phase !== 'seats' && g.s.phase !== 'end')) return 'no';
    g.toLobby();
  },
  rematch(g, p) {
    if (!g.isManager(p) || g.s.phase !== 'end') return 'no';
    if (g.s.players.length < MIN_PLAYERS) return 'few';
    g.start();
  },

  // --- partita
  roll(g, p, a, cmd) {
    if (!inPlay(g, cmd)) return 'stale';
    const s = g.s, ph = s.ph;
    if (ph.k === 'all') {
      if (!ph.r[p]) { ph.r[p] = die(s.seed, s.step, p); g.rolled(p, ph.r[p]); g.settle(); }
      return;
    }
    if (ph.by !== p || (ph.k !== 'roll' && ph.k !== 'die')) return 'no';
    const v = die(s.seed, s.step, p);
    s.ph = null; g.rolled(p, v);
    g.fx('die', ph.k === 'die' ? { p, v, c: ph.c } : { p, v });
    if (ph.k === 'roll') g.advance(p, v); else ON_DIE[ph.c](g, ph.a, v);
    g.run();
  },
  pick(g, p, a, cmd) {
    if (!inPlay(g, cmd)) return 'stale';
    const ph = g.s.ph;
    if (ph.k !== 'pick' || ph.by !== p) return 'no';
    const ids = Array.isArray(a.ids) ? a.ids : [];
    if (new Set(ids).size !== ids.length || ids.some(id => !ph.from.includes(id)) || ids.length < ph.min || ids.length > ph.max) return 'no';
    g.s.ph = null;
    ON_PICK[ph.c](g, ph.a, ids, p, ph.sg);
    g.run();
  },
  choose(g, p, a, cmd) {
    if (!inPlay(g, cmd)) return 'stale';
    const ph = g.s.ph;
    if (ph.k !== 'opt' || ph.by !== p || (a.i !== 0 && a.i !== 1)) return 'no';
    g.s.ph = null;
    ON_OPTION[ph.c](g, ph.a, a.i);
    g.run();
  },
  go(g, p, a, cmd) {
    if (!inPlay(g, cmd)) return 'stale';
    const ph = g.s.ph;
    if ((ph.k !== 'go' && ph.k !== 'info') || ph.by !== p) return 'no';
    g.s.ph = null;
    if (ph.k === 'go') ON_GO[ph.c](g, ph.a);
    g.run();
  },
  /** "Ho bevuto": conferma e conta i sorsi. */
  ok(g, p, a, cmd) {
    if (!inPlay(g, cmd)) {
      // Il turno e' andato avanti mentre il tocco viaggiava: vale per la bevuta rimasta in sospeso.
      const x = g.s.extra.find(y => y.p === p && y.w === 'attesa');
      if (!x) return 'stale';
      return COMMANDS.okx(g, p, { id: x.id });
    }
    const ph = g.s.ph;
    if (ph.k !== 'drink' || !ph.d[p]) return 'no';
    if (ph.ok[p]) return 'ok';
    ph.ok[p] = 1;
    g.sip(p, ph.d[p]);
    g.settle();
  },
  okx(g, p, a) {
    const s = g.s;
    const x = s.extra.find(y => y.id === a.id && y.p === p);
    if (!x) return 'ok';
    s.extra = s.extra.filter(y => y !== x);
    g.sip(p, x.n);
  },
  ans(g, p, a, cmd) {
    if (!inPlay(g, cmd)) return 'stale';
    const ph = g.s.ph;
    if (ph.k !== 'ask') return 'no';
    if (ph.r[p] !== undefined) return 'ok';
    const v = a.v;
    if (v !== 0 && v !== 1 && !(v === 3 && (ph.c === 26 || ph.c === 27))) return 'no';
    ph.r[p] = v;
    g.sip(p, v);
    g.settle();
  },
  kiss(g, p, a, cmd) {
    if (!inPlay(g, cmd)) return 'stale';
    const ph = g.s.ph;
    if (ph.k !== 'kiss' || !ph.who.includes(p)) return 'no';
    if (ph.r.includes(p)) return 'ok';
    g.votes().set(p, a.yes === true);
    ph.r.push(p); ph.r.sort();
    g.settle();
  },
  bath(g, p) {
    const q = g.P(p);
    if (g.s.phase !== 'play' || !q.bath) return 'no';
    if (g.s.extra.some(x => x.p === p && x.w === 'bagno')) return 'ok';
    g.addExtra(p, 3, 'bagno');
    g.fx('bath', { p });
  },
  /** "Prosegui" o "Salta": va avanti senza aspettare chi manca. */
  next(g, p, a, cmd) {
    if (!inPlay(g, cmd)) return 'stale';
    const s = g.s;
    if (!mayForce(s, p, g.env.online)) return 'no';
    const ph = s.ph;
    switch (ph.k) {
      case 'all': g.finishAll(); break;
      case 'kiss': g.finishKiss(true); break;
      case 'go': s.ph = null; ON_GO[ph.c](g, ph.a); break;
      case 'drink': g.leavePending(); s.ph = null; break;
      case 'roll': case 'die': case 'pick': case 'opt': g.fx('out', { p: ph.by }); s.ph = null; break;
      default: s.ph = null;
    }
    g.run();
  },
};

// ---------------------------------------------------------------- punto d'ingresso

/**
 * Applica un comando { id, p, k, a, st, n }. Non modifica lo stato ricevuto.
 * n e' il numero progressivo del giocatore: deve valere uno in piu' dell'ultimo eseguito (players[].n), cosi' un
 * vecchio messaggio ripetuto non viene mai rieseguito, in nessuna fase. Il conto sta nello stato e quindi regge
 * ricarica, cambio di arbitro e ripresa del posto da un altro telefono.
 * env: { now, online, vault, onError }
 *   online  Set di identificativi presenti (null = tutti)
 *   vault   memoria privata dell'arbitro, da passare sempre uguale: contiene le risposte segrete
 * Un errore imprevisto scarta il comando e lascia lo stato com'era: la partita non si ferma mai.
 */
export function apply(state, cmd, env = {}) {
  try { return applyRaw(state, cmd, { now: Date.now(), online: null, vault: {}, ...env }); }
  catch (err) { env.onError?.(err); return { state, code: 'error', changed: false }; }
}

function applyRaw(state, cmd, e) {
  const no = code => ({ state, code, changed: false });
  if (!cmd || !isStr(cmd.p) || !isStr(cmd.id) || !isStr(cmd.k) || !owns(COMMANDS, cmd.k)) return no('no');
  const member = !!playerOf(state, cmd.p);
  if (!member && cmd.k !== 'join' && cmd.k !== 'claim') return no('out');
  const ring = member && owns(state.acks, cmd.p) && Array.isArray(state.acks[cmd.p]) ? state.acks[cmd.p] : [];
  const seen = ring.find(r => r[0] === cmd.id);
  if (seen) return { state, code: 'dup', was: seen[1], changed: false };
  if (member) {
    const due = playerOf(state, cmd.p).n + 1;
    if (cmd.n !== due) return no(Number.isInteger(cmd.n) && cmd.n > due ? 'early' : 'old');
  }

  const a = cmd.a && typeof cmd.a === 'object' ? cmd.a : {};
  let g = new Game(clone(state), e);
  const code = COMMANDS[cmd.k](g, cmd.p, a, cmd) || 'ok';
  if (code !== 'ok') g = new Game(clone(state), e); // rifiutato: resta solo la ricevuta
  if (g.P(cmd.p)) { g.ack(cmd.p, cmd.id, code); g.P(cmd.p).n = member ? cmd.n : 0; }
  else if (code !== 'ok') return no(code);
  g.s.upd = e.now;
  return { state: g.s, code, changed: true };
}

/** Eventi a tempo: fine della pausa di due minuti e richieste scadute. */
export function tick(state, env = {}) {
  try { return tickRaw(state, { now: Date.now(), online: null, vault: {}, ...env }); }
  catch (err) { env.onError?.(err); return { state, changed: false }; }
}

function tickRaw(state, e) {
  const { now, online } = e;
  const pauseOver = state.phase === 'play' && state.ph && state.ph.k === 'pause' && now >= state.ph.until;
  // Orologio dell'arbitro corretto all'indietro: la pausa riparte da due minuti, non dura un'eternita'.
  const adrift = state.phase === 'play' && state.ph && state.ph.k === 'pause' && state.ph.until - now > PAUSE_MS + 1000;
  const gone = x => now - x.at >= CLAIM_MS || x.at - now > CLAIM_MS || (online && online.has(x.target));
  const stale = state.claims.some(gone);
  if (!pauseOver && !stale && !adrift) return { state, changed: false };
  const g = new Game(clone(state), e);
  if (stale) g.s.claims = g.s.claims.filter(x => !gone(x));
  if (adrift) g.s.ph.until = now + PAUSE_MS;
  if (pauseOver) { g.s.ph = null; g.run(); }
  g.s.upd = now;
  return { state: g.s, changed: true };
}

/** Nuovo arbitro: le risposte segrete date al precedente non ci sono piu', quindi si richiedono. */
export function takeover(state) {
  const s = clone(state);
  if (s.phase === 'play' && s.ph && s.ph.k === 'kiss' && s.ph.r.length) { s.ph.r = []; s.step++; }
  return s;
}

const cells = o => Object.keys(o).map(Number);
/** Quali caselle possono trovarsi in ciascuna fase: lo usa il controllo degli stati ricevuti. */
export const PHASE_CELLS = {
  pick: cells(ON_PICK), opt: cells(ON_OPTION), die: cells(ON_DIE), all: cells(ALL_HIT), go: cells(ON_GO),
  ask: [10, 19, 26, 27, 43, 60, 61, 63, 66, 70], info: [21, 39], kiss: [69], pause: [65],
  drink: [1, 2, 3, 4, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20, 22, 23, 24, 25, 29, 30, 31, 32, 33, 34, 36, 37, 40, 41, 42, 44, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 59, 64, 67, 69],
};
export const TASK_KINDS = Object.keys(TASKS);

export { EFFECTS, CELLS };
