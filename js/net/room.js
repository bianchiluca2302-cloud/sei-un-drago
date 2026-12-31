// La stanza: chi e' collegato, chi fa da arbitro, quale stato vale.
//
//  - Un solo arbitro alla volta applica i comandi. Ogni incarico ha un "term" unico (sedicine crescenti + posto),
//    quindi due arbitri non possono mai avere lo stesso: vince sempre il piu' alto e l'altro si fa da parte.
//  - Lo stato piu' recente e' quello con (term, rev) maggiore. Ogni telefono ne tiene una copia locale.
//  - I tocchi finiscono in una coda salvata in locale e si rispediscono finche' l'arbitro non ne dà ricevuta.

import { apply, tick as engineTick, takeover, playerOf, newRoom } from '../engine/engine.js';
import { validState, validCmd, isId } from '../engine/validate.js';
import { rid } from './crypto.js';

export const HB_MS = 2500;
export const OFFLINE_MS = 9000;
const HIDDEN_MS = 8000;
const RESEND_MS = 1400;
const NOTFOUND_MS = 8000;
const CMD_MAX_AGE = 15 * 60000;
const JOIN_SKEW_MS = 180000;
const SEEN_MAX = 800;
const SPARE_EPOCHS = 2000;
const SUCCESSORS = 64;

const vCmp = (a, b) => a[0] - b[0] || a[1] - b[1];
const ver = s => s ? [s.term, s.rev] : [-1, -1];

/**
 * Un incarico dura almeno un secondo, quindi il term non puo' correre piu' dell'eta' della stanza. Un valore
 * gonfiato viene ignorato; chi rientra dopo ore non ha problemi, perche' il confronto e' con l'eta' e non con
 * l'ultimo valore visto. I successori immediati del term che si ha gia' (known) passano sempre: anche uno
 * stato arrivato proprio al limite puo' quindi avere un arbitro dopo di lui.
 */
export function plausibleTerm(term, born, now = Date.now(), known = -1, spare = SPARE_EPOCHS) {
  if (!Number.isSafeInteger(term) || term < 0) return false;
  const epoch = Math.floor(term / 16);
  return epoch <= spare + Math.min(Math.max(0, now - born), 48 * 3600e3) / 1000 || (known >= 0 && epoch <= Math.floor(known / 16) + SUCCESSORS);
}

export class Room {
  /**
   * me: { pid, sid, boot }  store: { save(S), outbox(list) }  on: (evento, dati) => {}
   * link: transport con send/tick/kick/up/lastRx   codec: { seal, open }
   */
  constructor({ code, me, state = null, outbox = [], build = 1, on, store }) {
    Object.assign(this, { code, me, build, on, store });
    this.S = state;
    this.role = 'guest';
    this.peers = new Map();
    this.outbox = outbox;
    this.recent = [];
    this.active = true;
    this.visible = true;
    this.upSince = 0;
    this.lostSince = 0;
    this.hostSince = 0;
    this.holdUntil = 0;
    this.maxTerm = state ? state.term : 0;
    this.offset = 0;
    this.clock = null;
    this.told = 0;
    this.lastHb = 0; this.lastPub = 0; this.lastPush = 0; this.lastTick = 0;
    this.counter = 0;
    this.pubTimer = null;
    this.startedAt = Date.now();
    this.freshUntil = this.startedAt + 5000;
    this.bumps = 0;
    this.sawLive = false;
    this.closed = false;
    this.ready = {};
    this.onlineKey = '';
    this.seen = new Map();
    this.vault = {}; // memoria privata dell'arbitro: non viene mai pubblicata ne' salvata
    this.onError = err => this.on('error', err);
  }

  env() { return { now: Date.now(), online: this.online(), vault: this.vault, onError: this.onError }; }

  attach(transport, codec) {
    this.net = transport; this.codec = codec;
    this.prepareGoodbyes();
    this.timer = setInterval(() => this.tick(), 250);
  }

  // ------------------------------------------------------------ letture

  get member() { return !!this.S && !!playerOf(this.S, this.me.pid); }
  get isHost() { return this.role === 'host'; }
  get connected() { return !!this.net && this.net.up > 0; }
  now() { return Date.now() + (this.isHost ? 0 : this.offset); }

  peerAlive(p, now = Date.now()) { return !p.bye && now - p.last < OFFLINE_MS; }

  /** Chi risulta presente. Finche' siamo noi a essere scollegati la situazione resta congelata. */
  online() {
    const now = Date.now();
    const out = new Set();
    if (this.active) out.add(this.me.pid);
    const doubt = this.isHost ? now - Math.max(this.hostSince, this.upSince) < 6000 : now - this.upSince < 4000;
    const frozen = !this.connected;
    for (const p of this.peers.values()) {
      if (!p.p) continue;
      if (frozen ? !p.bye : this.peerAlive(p, now) && !(p.hiddenAt && now - p.hiddenAt > HIDDEN_MS)) out.add(p.p);
    }
    if ((doubt || frozen) && this.S) for (const q of this.S.players) if (![...this.peers.values()].some(p => p.p === q.id && (p.bye || p.hiddenAt))) out.add(q.id);
    return out;
  }

  /** Il telefono che fa da arbitro si sente? Se e' nascosto, uno visibile puo' prendere il suo posto. */
  hostPeer(now = Date.now()) {
    const term = this.S ? this.S.term : 0;
    let best = null;
    for (const p of this.peers.values()) if (p.h && p.v[0] >= term && this.peerAlive(p, now) && (!best || p.v[0] > best.v[0])) best = p;
    if (best && best.hiddenAt && this.visible && this.member && now - best.hiddenAt > 300) return null;
    return best;
  }

  // ------------------------------------------------------------ invio

  async send(ch, msg, opt) {
    if (!this.net || this.closed) return;
    const bytes = await this.codec.seal(ch, msg);
    this.net.send(ch, bytes, opt);
  }

  base(t) { return { t, p: this.me.pid, i: this.me.sid, b: this.me.boot, c: ++this.counter, v: ver(this.S), a: this.build }; }

  heartbeat(extra) {
    if (!this.active || this.closed) return;
    this.lastHb = Date.now();
    this.send('m', { ...this.base('hb'), h: this.isHost ? 1 : 0, w: this.visible ? 1 : 0, o: this.S ? this.S.born : 0, ...(this.isHost ? { n: this.lastHb } : null), ...extra });
  }
  hello() { this.heartbeat({ q: 1 }); }

  publish() {
    clearTimeout(this.pubTimer); this.pubTimer = null;
    if (!this.S || !this.isHost) return;
    this.lastPub = Date.now();
    const keep = this.S.phase !== 'end' && this.S.players.length > 0;
    this.send('s', { t: 'st', i: this.me.sid, n: Date.now(), h: 1, s: this.S }, { retain: keep });
    if (!keep && this.kept !== false) this.net.clearRetained();
    this.kept = keep;
  }
  publishSoon() { if (!this.pubTimer) this.pubTimer = setTimeout(() => this.publish(), 25); }

  /** Saluti pronti in anticipo: quando la pagina si chiude non c'e' tempo per cifrare. */
  async prepareGoodbyes() {
    try {
      this.ready.bye = await this.codec.seal('m', { ...this.base('by'), c: 1e9 });
      this.ready.away = await this.codec.seal('m', { ...this.base('aw'), c: 0 });
    } catch { /* riprova al prossimo giro */ }
  }
  /** Testamento MQTT: lo spedisce il broker se il collegamento cade di colpo. */
  will() { return this.codec.seal('m', { ...this.base('lw'), c: 0 }); }

  // ------------------------------------------------------------ ciclo di vita della pagina

  setVisible(v) {
    if (this.visible === v) return;
    this.visible = v;
    if (!v) {
      if (this.ready.away && this.active) { this.net?.send('m', this.ready.away); this.ready.away = null; }
      this.store.save(this.S);
    } else this.wake();
  }

  wake() {
    if (this.closed || !this.net || !this.active) return;
    this.visible = true;
    const silent = Date.now() - this.net.lastRx;
    this.net.kick();
    if (silent > 3000) this.holdUntil = Date.now() + 1600;
    this.prepareGoodbyes();
    this.hello();
    this.flush(true);
    this.emitPresence(true);
  }

  pageHide() {
    this.store.save(this.S);
    if (this.ready.bye && this.active) this.net?.send('m', this.ready.bye);
    this.ready.bye = null;
  }

  linkUp() {
    const now = Date.now();
    if (this.net.up === 1) {
      this.upSince = now;
      if (this.isHost) this.holdUntil = now + 1600;
      this.lostSince = 0;
      for (const p of this.peers.values()) p.last = Math.max(p.last, now - OFFLINE_MS + 5000);
    }
    this.hello();
    this.flush(true);
    if (this.isHost) this.publishSoon();
    this.on('net');
  }
  linkDown() { this.on('net'); }

  /** Un'altra scheda (o un altro telefono) usa la stessa identita': questa si mette da parte. */
  deactivate() {
    if (!this.active) return;
    this.active = false; this.role = 'guest';
    clearTimeout(this.pubTimer); this.pubTimer = null;
    this.on('inactive');
  }
  activate() {
    this.active = true; this.bumps = 0;
    this.me.boot = Math.max(Date.now(), this.me.boot + 1, (this.rivalBoot || 0) + 1);
    this.freshUntil = Date.now() + 5000;
    this.lostSince = 0; this.upSince = this.connected ? Date.now() : 0;
    this.prepareGoodbyes(); this.net?.kick(); this.hello(); this.on('active');
  }

  close() {
    this.closed = true;
    clearInterval(this.timer); clearTimeout(this.pubTimer);
    this.net?.stop();
  }

  // ------------------------------------------------------------ ricezione

  async receive(ch, bytes, info) {
    const key = this.codec.idOf(bytes);
    if (this.seen.has(key)) return;
    const m = await this.codec.open(ch, bytes);
    if (!m || this.closed) return;                 // illeggibile: non si segna nulla, la copia buona passera'
    if (m.newer) return this.tellNewer({ proto: m.newer }); // non e' autenticato: solo un cenno, mai tra i doppioni
    if (this.seen.has(key)) return;                // aperta nel frattempo da un altro broker
    this.seen.set(key, 1);
    if (this.seen.size > SEEN_MAX) this.seen.delete(this.seen.keys().next().value);
    try { this.handle(ch, m, info || {}); } catch (err) { this.onError(err); } // un messaggio storto si butta, la partita no
  }

  /** Un cenno solo, che non tocca la partita. */
  tellNewer(d) { const k = d.build || 1; if (k > this.told) { this.told = k; this.on('newer', d); } }

  handle(ch, m, info) {
    if (m.i === this.me.sid) return; // eco dei propri messaggi
    if (ch === 's' && m.t === 'st') {
      if (!validState(m.s) || m.s.code !== this.code) return;
      // La data di nascita non cambia mai, nemmeno con la rivincita: quella del messaggio vale solo la prima volta.
      // Fa eccezione chi non e' ancora al tavolo: se aveva trovato i resti di un'altra stanza, segue l'arbitro dal vivo.
      if (this.S && m.s.born !== this.S.born) {
        if (this.member || info.retained || !m.h) return;
        this.leftover();
      }
      if (!plausibleTerm(m.s.term, m.s.born, Date.now(), this.S ? this.S.term : -1)) return;
      if (!info.retained) this.sawLive = true;
      const live = !info.retained && m.h && Number.isFinite(m.n) && Math.abs(m.n - Date.now()) < 864e5;
      this.adopt(m.s, { ...info, clock: live ? m.n : undefined });
      return;
    }
    if (ch !== 'm' || !isId(m.i)) return;
    if (m.t === 'cmd') { if (validCmd(m.cmd)) this.onCmd(m.cmd, m.i); return; }
    if (m.t === 're') { if (m.to === this.me.sid) this.onReply(m); return; }
    if (!['hb', 'aw', 'by', 'lw'].includes(m.t) || !isId(m.p) || !Number.isFinite(m.b)) return;
    if (m.p === this.me.pid) { this.rival(m); if (m.t === 'hb' && !this.active) return; if (this.active) return; }

    const now = Date.now();
    let p = this.peers.get(m.i);
    if (!p) { p = { p: m.p, last: 0, c: -1, v: [-1, -1], h: 0, hiddenAt: 0, bye: false }; this.peers.set(m.i, p); }
    if (m.t === 'lw') { if (!p.bye) p.last = Math.min(p.last, now - OFFLINE_MS + 4500); return; }
    if (m.t === 'aw') { p.hiddenAt ||= now; this.emitPresence(); return; }
    if (m.t === 'by') {
      p.bye = true; p.h = 0;
      if (m.l === 1 && this.isHost && playerOf(this.S, m.p)) this.exec({ id: rid('c'), p: m.p, k: 'leave', a: {}, n: playerOf(this.S, m.p).n + 1 });
      this.emitPresence(); return;
    }
    if (!Array.isArray(m.v) || !Number.isInteger(m.c)) return;
    if (m.c <= p.c) return; // battito vecchio arrivato tardi
    const fresh = !this.peerAlive(p, now) || p.last === 0;
    // Una versione impossibile non conta: resta la presenza, non il numero. Qui il limite e' piu' stretto che per
    // gli stati, cosi' l'incarico che ne tiene conto resta accettabile per tutti.
    const sane = Number.isInteger(m.v[1]) && (m.v[0] === -1 || plausibleTerm(m.v[0], this.S ? this.S.born : this.startedAt - 48 * 3600e3, now, this.S ? this.S.term : -1, SPARE_EPOCHS / 2));
    Object.assign(p, { p: m.p, c: m.c, last: now, bye: false, v: sane ? [m.v[0], m.v[1]] : [-1, -1], h: sane && m.h ? 1 : 0 });
    p.hiddenAt = m.w ? 0 : (p.hiddenAt || now);
    if (sane) this.maxTerm = Math.max(this.maxTerm, m.v[0]);
    // I battiti sono numerati, quindi non si ripetono: ognuno riallinea l'orologio, anche se quello dell'arbitro e' tornato indietro.
    if (!this.isHost && p.h && this.S && m.v[0] === this.S.term && Number.isFinite(m.n) && Math.abs(m.n - now) < 864e5) { this.offset = m.n - now; this.clock = { term: this.S.term, n: m.n }; }
    if (Number.isSafeInteger(m.a) && m.a > this.build) this.tellNewer({ build: m.a });
    if (m.q || fresh) { p.askedAt = now; if (this.isHost && (vCmp(p.v, ver(this.S)) < 0 || (m.o && m.o !== this.S.born))) this.publishSoon(); if (fresh) this.lastHb = Math.min(this.lastHb, now - HB_MS + 150); }
    this.emitPresence();
  }

  rival(m) {
    if (m.t !== 'hb') return;
    this.rivalBoot = Math.max(this.rivalBoot || 0, m.b);
    if (!this.active) return;
    const newer = m.b > this.me.boot || (m.b === this.me.boot && m.i > this.me.sid);
    if (!newer) { if (Date.now() - this.lastHb > 400) this.heartbeat(); return; }
    // Appena aperta, questa scheda e' per forza l'ultima: se l'orologio dell'altro corre avanti lo si supera.
    if (Date.now() < this.freshUntil && this.bumps < 3) { this.bumps++; this.me.boot = m.b + 1; this.heartbeat(); return; }
    this.deactivate();
  }

  adopt(s, info = {}) {
    const cmp = vCmp(ver(s), ver(this.S));
    if (cmp < 0) return; // uno stato superato non sposta nulla: ne' orologio, ne' scadenze
    const old = this.S;
    if (this.isHost) {
      if (s.term === old.term) return;
      this.role = 'guest'; clearTimeout(this.pubTimer); this.pubTimer = null;
    }
    this.syncClock(s.term, info.clock);
    if (cmp === 0) return;
    this.maxTerm = Math.max(this.maxTerm, s.term);
    this.S = s;
    this.store.save(s);
    if (old && old.term !== s.term) this.requeue();
    this.collectAcks();
    if (old && playerOf(old, this.me.pid) && !playerOf(s, this.me.pid) && s.gone.includes(this.me.pid)) { this.on('removed'); return; }
    this.on('state', { old, retained: !!info.retained });
    this.emitPresence();
  }

  /** Dimentica lo stato di una stanza che non e' quella dell'arbitro presente. */
  leftover() {
    this.S = null; this.role = 'guest'; clearTimeout(this.pubTimer); this.pubTimer = null;
    this.maxTerm = 0; this.clock = null; this.offset = 0; this.lostSince = 0; this.recent = [];
  }

  /** Orologio dell'arbitro: solo dai suoi messaggi dal vivo, e mai all'indietro nello stesso incarico. */
  syncClock(term, n) {
    if (n === undefined || (this.clock && this.clock.term === term && n <= this.clock.n)) return;
    this.clock = { term, n };
    this.offset = n - Date.now();
  }

  // ------------------------------------------------------------ comandi

  /**
   * Un'azione di questo telefono. step: true la lega al passo corrente, un numero al passo che era sullo schermo
   * quando il dito ha toccato (lo stato vero puo' essere gia' piu' avanti dell'animazione).
   */
  act(k, a = {}, { step = false } = {}) {
    const cmd = { id: rid('c'), p: this.me.pid, k, a };
    if (step !== false) cmd.st = step === true ? (this.S ? this.S.step : 0) : step;
    this.outbox.push({ cmd, at: Date.now(), sent: 0 });
    this.store.outbox(this.outbox);
    this.flush();
    return cmd.id;
  }
  pending(k) { return this.outbox.some(o => o.cmd.k === k && (o.cmd.st === undefined || !this.S || o.cmd.st === this.S.step)); }
  cancel(k) { this.outbox = this.outbox.filter(o => o.cmd.k !== k); this.store.outbox(this.outbox); }

  hostReady() {
    const now = Date.now();
    return this.isHost && this.active && this.connected && now >= this.holdUntil && now - this.net.lastRx < 7000;
  }

  flush(force) {
    if (!this.active || this.closed || !this.outbox.length) return;
    const now = Date.now();
    this.outbox = this.outbox.filter(o => now - o.at < CMD_MAX_AGE);
    if (this.isHost) {
      if (!this.hostReady()) return;
      for (const o of [...this.outbox]) this.exec(this.numbered(o.cmd, 0));
      return;
    }
    if (!this.connected) return;
    this.outbox.forEach((o, i) => { if (force || now - o.sent >= RESEND_MS) { o.sent = now; this.send('m', { t: 'cmd', i: this.me.sid, cmd: this.numbered(o.cmd, i) }); } });
  }

  /** Numero progressivo calcolato all'invio dallo stato piu' recente: la coda resta in ordine anche dopo una ricarica. */
  numbered(cmd, i) {
    const p = this.S && playerOf(this.S, this.me.pid);
    return p ? { ...cmd, n: p.n + 1 + i } : { ...cmd, at: this.now() };
  }

  onCmd(cmd, sid) {
    if (!this.hostReady()) return;
    // Chi non e' ancora al tavolo non ha un numero progressivo: vale solo una richiesta fatta da poco.
    if (!playerOf(this.S, cmd.p) && !(Math.abs(Date.now() - cmd.at) < JOIN_SKEW_MS)) return;
    this.exec(cmd, sid);
  }

  /** Solo l'arbitro: applica, numera, salva, pubblica. */
  exec(cmd, sid) {
    const r = apply(this.S, cmd, this.env());
    if (r.changed) this.commit(r.state);
    else if (r.code === 'dup' || r.code === 'old') this.publishSoon(); // chi manda e' rimasto indietro
    if (r.code === 'early' || r.code === 'old') return;
    if (sid && !playerOf(this.S, cmd.p)) this.send('m', { t: 're', i: this.me.sid, to: sid, id: cmd.id, k: cmd.k, code: r.code });
    if (cmd.p === this.me.pid) {
      if (r.changed) this.collectAcks();
      if (this.outbox.some(o => o.cmd.id === cmd.id)) this.settleCmd(cmd.id, r.code === 'dup' ? r.was : r.code);
    }
  }

  commit(s) {
    s.rev = this.S.rev + 1; s.term = this.S.term; s.host = this.me.pid;
    const old = this.S;
    this.S = s;
    this.store.save(s);
    this.publishSoon();
    this.on('state', { old });
  }

  settleCmd(id, code) {
    const o = this.outbox.find(x => x.cmd.id === id);
    if (!o) return;
    this.outbox = this.outbox.filter(x => x !== o);
    this.store.outbox(this.outbox);
    if (code === 'ok') { this.recent.push({ ...o, done: Date.now() }); if (this.recent.length > 6) this.recent.shift(); }
    this.on('ack', { id, k: o.cmd.k, a: o.cmd.a, code });
  }
  collectAcks() {
    const ring = this.S && this.S.acks[this.me.pid];
    if (ring) for (const [id, code] of ring) this.settleCmd(id, code);
  }
  /** Cambio di arbitro: se una mia azione gia' ricevuta non risulta piu', la ripropongo (il passo evita i doppioni). */
  requeue() {
    const ring = (this.S.acks[this.me.pid] || []).map(r => r[0]);
    const now = Date.now();
    for (const o of this.recent) if (now - o.done < 12000 && !ring.includes(o.cmd.id) && playerOf(this.S, this.me.pid) && o.cmd.k !== 'leave') this.outbox.push({ cmd: o.cmd, at: now, sent: 0 });
    this.recent = [];
  }
  onReply(m) {
    if (typeof m.code !== 'string' || m.code.length > 12 || !isId(m.id)) return;
    this.sawLive = true;
    this.settleCmd(m.id, m.code);
  }

  // ------------------------------------------------------------ arbitro

  /** Ordine di successione: prima chi ha lo schermo acceso, poi l'ordine dei posti. */
  rank() {
    if (!this.S || !this.active) return Infinity;
    const now = Date.now();
    const on = new Map([[this.me.pid, this.visible]]);
    for (const p of this.peers.values()) if (this.peerAlive(p, now) && p.p !== this.me.pid) on.set(p.p, on.get(p.p) || !p.hiddenAt);
    const members = this.S.players.filter(q => on.has(q.id));
    if (!this.member) return members.length || (this.S.phase !== 'lobby' && this.S.phase !== 'seats') ? Infinity : 1.6 + Math.random() * 0.5;
    const order = [...members.filter(q => on.get(q.id)), ...members.filter(q => !on.get(q.id))];
    return order.findIndex(q => q.id === this.me.pid);
  }

  election(now) {
    if (this.isHost || !this.S || !this.active) { this.lostSince = 0; return; }
    if (!this.connected || this.hostPeer(now)) { this.lostSince = 0; return; }
    this.lostSince ||= now;
    const rank = this.rank();
    if (rank === Infinity) return;
    const settle = this.sawLive || now - this.upSince > 6000 ? 600 : 1700;
    if (now - this.lostSince < settle + rank * 1700 || now - this.upSince < 1700) return;
    // Se qualcuno ha uno stato piu' nuovo si aspetta che lo mandi, ma non all'infinito.
    const ahead = [...this.peers.values()].some(p => this.peerAlive(p, now) && vCmp(p.v, ver(this.S)) > 0);
    if (ahead && now - this.lostSince < settle + rank * 1700 + 4000) { if (now - this.lastHb > 900) this.hello(); return; }
    this.becomeHost();
  }

  becomeHost() {
    const seat = this.member ? this.S.players.findIndex(q => q.id === this.me.pid) : 12 + Math.floor(Math.random() * 4);
    const term = (Math.floor(Math.max(this.S.term, this.maxTerm) / 16) + 1) * 16 + seat;
    const s = takeover(this.S);
    this.vault = {};
    if (s.ph && s.ph.until) s.ph.until -= this.offset;
    this.offset = 0; this.clock = null;
    const old = this.S;
    Object.assign(s, { term, rev: 0, host: this.me.pid }); // il term nuovo basta a renderlo il piu' recente
    this.S = s; this.role = 'host'; this.maxTerm = term; this.lostSince = 0; this.hostSince = Date.now(); this.kept = undefined;
    this.store.save(s);
    this.publish(); this.heartbeat();
    this.on('state', { old, host: true });
    this.flush(true);
  }

  /** Apre una stanza nuova: chi la crea e' il primo arbitro. */
  create(name, seed, sex) {
    this.S = newRoom({ code: this.code, id: this.me.pid, name, sex, seed, now: Date.now() });
    this.becomeHost();
  }

  /** Chi e' piu' avanti aiuta chi e' rimasto indietro. */
  helpBehind(now) {
    if (!this.S || now - this.lastPush < 1000) return;
    const mine = ver(this.S);
    const behind = [...this.peers.values()].some(p => this.peerAlive(p, now) && vCmp(p.v, mine) < 0 && now - p.last < 3500);
    if (!behind) { this.behindSince = 0; return; }
    this.behindSince ||= now;
    if (this.isHost) { if (now - this.lastPub > 900) { this.lastPush = now; this.publish(); } return; }
    const host = this.hostPeer(now);
    if (host && vCmp(host.v, mine) >= 0) return; // ci pensa l'arbitro
    if (now - this.behindSince < 500 + (this.me.sid.charCodeAt(0) % 5) * 180) return;
    this.lastPush = now; this.behindSince = 0;
    this.send('s', { t: 'st', i: this.me.sid, n: Date.now(), h: 0, s: this.S });
  }

  // ------------------------------------------------------------ battito

  tick() {
    if (this.closed || !this.net) return;
    const now = Date.now();
    if (this.lastTick && now - this.lastTick > 4000 && this.isHost) this.holdUntil = Math.max(this.holdUntil, now + 1600); // il telefono dormiva
    this.lastTick = now;
    this.net.tick(now);
    if (!this.active) return;
    if (this.connected && now - this.lastHb >= HB_MS) this.heartbeat();
    if (!this.ready.bye || !this.ready.away) if (now - (this.prepAt || 0) > 1000) { this.prepAt = now; this.prepareGoodbyes(); }
    this.election(now);
    this.helpBehind(now);
    this.flush();
    if (this.hostReady() && this.S) {
      const r = engineTick(this.S, this.env());
      if (r.changed) this.commit(r.state);
      if (now - this.lastPub > 20000) this.publish();
    }
    if (!this.S && !this.missing && this.upSince && now - this.upSince > NOTFOUND_MS) { this.missing = true; this.on('notfound'); }
    for (const [sid, p] of this.peers) if (now - p.last > 60000) this.peers.delete(sid);
    this.emitPresence();
  }

  emitPresence(force) {
    const key = [...this.online()].sort().join() + '|' + this.connected + '|' + this.role;
    if (key !== this.onlineKey || force) { this.onlineKey = key; this.on('presence'); }
  }

  // ------------------------------------------------------------ uscita definitiva

  /** Lascia davvero la partita: avvisa l'arbitro e aspetta poco la ricevuta. */
  async leave() {
    if (!this.net) return;
    const bye = await this.codec.seal('m', { ...this.base('by'), c: 1e9, l: 1 });
    if (this.member) {
      if (this.isHost) {
        const r = apply(this.S, this.numbered({ id: rid('c'), p: this.me.pid, k: 'leave', a: {} }, 0), this.env());
        if (r.changed) {
          const left = r.state.players.length;
          this.S = { ...r.state, rev: this.S.rev + 1, term: this.S.term, host: this.me.pid };
          if (left) this.publish(); else this.net.clearRetained();
          await new Promise(res => setTimeout(res, 250));
        }
      } else if (this.S.players.length === 1) this.net.clearRetained();
    }
    for (let k = 0; k < 2; k++) { this.net.send('m', bye); await new Promise(res => setTimeout(res, 200)); }
  }
}
