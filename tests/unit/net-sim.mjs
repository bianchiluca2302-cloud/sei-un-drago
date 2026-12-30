// Banco di prova della rete a tempo virtuale: broker finti con ritardi, perdite e doppioni; telefoni che
// si spengono, si ricaricano, vanno offline. Usa la vera classe Room.
import { mock } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../js/net/room.js';
import { rid } from '../../js/net/crypto.js';
import { awaited, playerOf, seatsDone, managerOf } from '../../js/engine/engine.js';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let uid = 0;
const codec = { // busta in chiaro: qui si prova la logica, la cifratura ha le sue prove
  async seal(ch, o) { return { id: ++uid, j: JSON.stringify(o) }; },
  async open(ch, b) { return JSON.parse(b.j); },
};

export class Bus {
  constructor(r, { brokers = 3, lat = [20, 120], loss = 0, dup = 0 } = {}) {
    Object.assign(this, { r, lat, loss, dup });
    this.brokers = Array.from({ length: brokers }, () => ({ down: false, retained: null, subs: new Set() }));
    this.sent = 0;
  }
  publish(b, ch, bytes, retain) {
    if (b.down) return;
    this.sent++;
    if (retain && ch === 's') b.retained = bytes;
    for (const t of b.subs) for (let k = this.r() < this.dup ? 2 : 1; k > 0; k--) {
      if (this.r() < this.loss) continue;
      setTimeout(() => t.deliver(b, ch, bytes, false), this.lat[0] + this.r() * (this.lat[1] - this.lat[0]));
    }
  }
}

class FakeNet {
  constructor(bus, room, broken = []) { this.bus = bus; this.room = room; this.on = new Set(); this.offline = false; this.seen = new Set(); this.lastRx = 0; this.stopped = false; this.broken = new Set(broken); }
  start() { this.bus.brokers.forEach((b, i) => { if (!this.broken.has(i)) setTimeout(() => this.join(b), 100 + this.bus.r() * 500); }); }
  join(b) {
    if (this.stopped || this.offline || b.down || this.on.has(b)) return;
    this.on.add(b); b.subs.add(this); this.lastRx = Date.now(); this.room.linkUp();
    if (b.retained) { const x = b.retained; setTimeout(() => this.deliver(b, 's', x, true), 40); }
  }
  leaveAll(will) { for (const b of this.on) { b.subs.delete(this); if (will) this.room.will().then(w => this.bus.publish(b, 'm', w)); } this.on.clear(); }
  deliver(b, ch, bytes, retained) {
    if (this.stopped || this.offline || !this.on.has(b)) return;
    this.lastRx = Date.now();
    if (this.seen.has(bytes.id)) return;
    this.seen.add(bytes.id);
    this.room.receive(ch, bytes, { retained });
  }
  get up() { return this.offline ? 0 : this.on.size; }
  names() { return []; }
  tick() { this.bus.brokers.forEach((b, i) => { if (b.down) { if (this.on.delete(b)) b.subs.delete(this); } else if (!this.on.has(b) && !this.offline && !this.broken.has(i) && this.bus.r() < 0.1) this.join(b); }); }
  kick() { this.tick(); }
  send(ch, bytes, { retain } = {}) { if (this.offline || this.stopped) return 0; for (const b of this.on) this.bus.publish(b, ch, bytes, retain); return this.on.size; }
  clearRetained() { for (const b of this.on) b.retained = null; }
  setOffline(v) { this.offline = v; if (v) this.leaveAll(true); }
  stop() { this.stopped = true; this.leaveAll(false); }
}

/** Un telefono: memoria locale che sopravvive, pagina che si puo' chiudere e riaprire. */
export class Phone {
  constructor(world, name, { pid = rid('p') } = {}) { this.w = world; this.name = name; this.disk = { pid, S: null, out: [] }; this.room = null; this.shown = new Map(); this.events = []; this.acks = []; this.auto = true; this.lastAct = 0; }
  open({ create = false, broken } = {}) {
    const me = { pid: this.disk.pid, sid: rid('s'), boot: Date.now() };
    const page = {};
    this.page = page;
    const store = { save: S => { if (this.page === page) this.disk.S = JSON.parse(JSON.stringify(S)); }, outbox: o => { if (this.page === page) this.disk.out = JSON.parse(JSON.stringify(o)); } };
    const room = new Room({ code: this.w.code, me, state: this.disk.S, outbox: this.disk.out.map(o => ({ ...o, sent: 0 })), store, on: (t, d) => { if (this.page === page) this.event(t, d); } });
    this.room = room;
    this.shown.clear();
    this.net = new FakeNet(this.w.bus, room, broken);
    room.attach(this.net, codec);
    this.net.start();
    if (create) room.create(this.name, 'seme' + this.w.seed);
    this.fxFrom = room.S ? room.S.fxn : 0;
    return this;
  }
  event(t, d) {
    if (t === 'error') throw d;
    this.events.push(t);
    if (t === 'ack') this.acks.push(d);
    if (t === 'state') for (const f of this.room.S.fx) if (f.k === 'die') this.w.sawDie(this, this.room.S, f);
  }
  /** Chiusura della pagina; abrupt = processo ucciso, senza saluti. */
  close({ abrupt = false } = {}) {
    if (!abrupt) this.room.pageHide();
    const { room, net } = this; this.page = null; this.room = null;
    clearInterval(room.timer); clearTimeout(room.pubTimer); room.closed = true;
    net.leaveAll(true); net.stopped = true;
  }
  get S() { return this.room && this.room.S; }

  /** Fa quello che farebbe la persona davanti allo schermo. */
  play() {
    const { room } = this; const r = this.w.r; const S = room.S;
    if (!room.active) return;
    if (!S) return;
    if (!room.member) { if (S.phase === 'lobby' && !room.outbox.length) room.act('join', { name: this.name }); return; }
    const me = room.me.pid;
    if (Date.now() - this.lastAct < 300 + r() * 500) return;
    this.lastAct = Date.now();
    const x = S.extra.find(e => e.p === me);
    if (x && !room.pending('okx')) return void room.act('okx', { id: x.id });
    if (S.phase === 'seats') {
      if (!seatsDone(S)) { const next = this.w.phones[S.seats.acts.length]; if (next === this && !room.pending('tap')) room.act('tap', {}, { step: true }); } else if (managerOf(S, room.online()) === me && !room.pending('seatOk')) room.act('seatOk');
      return;
    }
    if (S.phase !== 'play') return;
    const ph = S.ph;
    if (room.outbox.some(o => o.cmd.st === S.step)) return;
    const wait = awaited(S);
    const at = { step: true };
    if (wait.includes(me)) {
      const twice = r() < 0.15 ? 2 : 1; // dita nervose
      for (let k = 0; k < twice; k++) switch (ph.k) {
        case 'roll': case 'die': case 'all': room.act('roll', {}, at); break;
        case 'go': case 'info': room.act('go', {}, at); break;
        case 'pick': room.act('pick', { ids: ph.from.slice(0, ph.min || 1) }, at); break;
        case 'opt': room.act('choose', { i: r() < 0.5 ? 0 : 1 }, at); break;
        case 'ask': room.act('ans', { v: r() < 0.5 ? 1 : 0 }, at); break;
        case 'drink': room.act('ok', {}, at); break;
        case 'kiss': room.act('kiss', { yes: r() < 0.5 }, at); break;
      }
    } else if (ph.k === 'pause' && S.turn === me) room.act('next', {}, at);
    else if (wait.length && wait.every(id => !room.online().has(id)) && r() < 0.02) room.act('next', {}, at);
  }
}

export class World {
  constructor(seed, n, opt = {}) {
    this.seed = seed; this.r = rng(seed); this.code = 'CDFGH'; this.bus = new Bus(this.r, opt); this.dice = new Map(); this.conflicts = []; this.t = 0;
    this.phones = Array.from({ length: n }, (_, i) => new Phone(this, 'G' + i));
  }
  /** Ogni tiro, identificato da partita e numero progressivo, deve risultare uguale ovunque sia apparso. */
  sawDie(phone, S, f) {
    const key = `${S.seed}#${f.i}`; const val = `${f.p}=${f.v}`;
    const old = this.dice.get(key);
    if (!old) this.dice.set(key, val); else if (old !== val) this.conflicts.push([key, old, val]);
  }
  async run(ms, each) {
    for (let t = 0; t < ms; t += 50) {
      mock.timers.tick(50); this.t += 50;
      await new Promise(res => setImmediate(res));
      for (const p of this.phones) if (p.room && p.auto) p.play();
      if (each && each(this.t) === false) return true;
    }
    return false;
  }
  async until(cond, max = 60000, what = 'condizione') { if (cond()) return; const ok = await this.run(max, () => !cond()); assert.ok(ok, 'tempo scaduto: ' + what + '\n' + this.dump()); }
  dump() { return this.phones.map(p => p.room ? `${p.name} ${p.room.role} attivo=${p.room.active} v=${p.S ? p.S.term + '.' + p.S.rev : '-'} fase=${p.S?.phase}/${JSON.stringify(p.S?.ph)} coda=${JSON.stringify(p.room.outbox.map(o => o.cmd.k))}` : p.name + ' chiuso').join('\n'); }
  live() { return this.phones.filter(p => p.room && p.room.active); }
  hosts() { return this.live().filter(p => p.room.isHost); }
  same() { const v = this.live().map(p => p.S && `${p.S.term}.${p.S.rev}`); return v.length > 0 && v.every(x => x && x === v[0]); }
  async setup() {
    this.phones[0].open({ create: true });
    await this.run(1200);
    for (const p of this.phones.slice(1)) { p.open(); await this.run(200); }
    await this.until(() => this.phones[0].S.players.length === this.phones.length && this.same(), 20000, 'tutti in lobby');
    this.phones[0].room.act('seats');
    await this.until(() => this.live().every(p => p.S.phase === 'play'), 40000, 'giro dei posti');
  }
  end() { for (const p of this.phones) if (p.room) p.close({ abrupt: true }); }
}
export { assert, playerOf };
