// Prove nate dalla revisione della rete.
import test, { mock, before, after, afterEach } from 'node:test';
import { World, assert } from './net-sim.mjs';
import { plausibleTerm } from '../../js/net/room.js';
import { Codec, deriveRoom, randomCode, rid } from '../../js/net/crypto.js';
import { CODE_CHARS, CODE_LEN, isCode } from '../../js/engine/validate.js';
import { managerOf, tick } from '../../js/engine/engine.js';

let w;
before(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1.8e12 }));
after(() => mock.timers.reset());
afterEach(() => { w && w.end(); w = null; });

test('busta: cifrata, legata al canale, illeggibile con un altro codice', async () => {
  const a = await deriveRoom('CDFGHJ'), b = await deriveRoom('CDFGHK');
  assert.notEqual(a.topic, b.topic); assert.match(a.topic, /^sud1\/[0-9a-f]{32}$/); assert.ok(!a.topic.includes('CDFGHJ'));
  const ca = new Codec(a.key), cb = new Codec(b.key); const env = await ca.seal('m', { nome: 'Nicolò 🐉' });
  assert.deepEqual(await ca.open('m', env), { nome: 'Nicolò 🐉' }); assert.equal(await cb.open('m', env), null); assert.equal(await ca.open('s', env), null);
  assert.ok(!Buffer.from(env).toString('latin1').includes('Nicol'));
  const bad = env.slice(); bad[20] ^= 1; assert.equal(await ca.open('m', bad), null); assert.equal(await ca.open('m', new Uint8Array(5)), null);
  const next = env.slice(); next[0] = 2; assert.deepEqual(await ca.open('m', next), { newer: 2 });
});

test('una copia alterata arrivata prima non fa scartare quella buona', async () => {
  w = new World(30, 2); await w.setup(); for (const p of w.phones) p.auto = false; await w.run(2000);
  const { key } = await deriveRoom('CDFGHJ'); const real = new Codec(key); const room = w.phones[1].room; const fake = room.codec; room.codec = real;
  const got = []; room.handle = (ch, m) => got.push(m.k);
  const good = await real.seal('m', { k: 1 }); const bad = good.slice(); bad[bad.length - 1] ^= 255;
  assert.equal(real.idOf(bad), real.idOf(good), 'stessa impronta, contenuto alterato');
  await room.receive('m', bad); await room.receive('m', good); await room.receive('m', good);
  await Promise.all([1, 2, 3].map(() => room.receive('m', good.slice()))); assert.deepEqual(got, [1]);
  const two = await real.seal('m', { k: 2 }); await Promise.all([room.receive('m', two), room.receive('m', two.slice())]); assert.deepEqual(got, [1, 2], 'copie aperte insieme: consegna unica');
  room.codec = fake; delete room.handle;
});

test('un term gonfiato non blocca il cambio di arbitro', async () => {
  const born = 1.8e12, h = 3600e3;
  assert.ok(plausibleTerm(16, born, born)); assert.ok(plausibleTerm(16 * 500, born, born + h)); assert.ok(!plausibleTerm(1e9, born, born + h)); assert.ok(!plausibleTerm(-5, born, born)); assert.ok(!plausibleTerm(NaN, born, born));
  w = new World(31, 3); await w.setup(); await w.run(3000);
  const [a, b] = w.phones; const evil = JSON.parse(JSON.stringify(b.S)); evil.term = 999999999; evil.host = b.disk.pid; evil.players[0].sips = 777;
  for (const p of w.phones) if (p !== b) p.room.handle('s', { t: 'st', i: rid('s'), n: Date.now(), h: 1, s: evil }, {});
  for (const p of w.phones) p.room.handle('m', { t: 'hb', p: rid('p'), i: rid('s'), b: Date.now(), c: 1, v: [999999999, 5], a: 1, h: 1, w: 1 }, {});
  await w.run(4000); assert.ok(w.phones.every(p => p.S.players.every(q => q.sips !== 777) && p.room.maxTerm < 1e6));
  const host = w.hosts()[0]; host.close({ abrupt: true }); await w.until(() => w.hosts().length === 1, 15000, 'cambio di arbitro'); host.open();
  await w.until(() => w.same() && w.hosts().length === 1, 15000, 'rientro'); assert.ok(a.S.term < 1e6);
});

test('chi rientra dopo molti cambi di arbitro viene aggiornato', async () => {
  w = new World(32, 3); await w.setup(); const away = w.phones[2]; away.close(); away.auto = false;
  for (let k = 0; k < 12; k++) { const h = w.hosts()[0]; h.close(); await w.until(() => w.hosts().length === 1, 15000, 'subentro'); h.open(); await w.run(3000); }
  const jump = w.hosts()[0].S.term - away.disk.S.term; assert.ok(jump > 16 * 10); away.open(); await w.until(() => w.same(), 15000, 'aggiornato');
});

test('ingresso ripetuto fuori tempo massimo: ignorato', async () => {
  w = new World(33, 2); w.phones[0].open({ create: true }); await w.run(2500); const host = w.phones[0].room; const p = rid('p'), i = rid('s');
  const join = at => host.handle('m', { t: 'cmd', i, cmd: { id: rid('c'), p, k: 'join', a: { name: 'Fantasma' }, at } }, {});
  join(Date.now() - 600000); join(undefined); assert.equal(host.S.players.length, 1); join(Date.now() - 1000); assert.equal(host.S.players.length, 2);
});

test('codice stanza: sei caratteri casuali, tutti usati, mai ambigui', () => {
  assert.ok(CODE_LEN >= 6); assert.ok(!/[01OILSZ258BAEU]/.test(CODE_CHARS)); const seen = new Set(), codes = new Set();
  for (let k = 0; k < 3000; k++) { const c = randomCode(CODE_CHARS, CODE_LEN); assert.ok(isCode(c)); codes.add(c); for (const x of c) seen.add(x); }
  assert.equal(seen.size, CODE_CHARS.length); assert.equal(codes.size, 3000);
});

const copy = o => JSON.parse(JSON.stringify(o));
const live = (s, n, i = rid('s')) => ({ t: 'st', i, n, h: 1, s });

test('avviso di versione nuova: non entra tra i doppioni e non ferma la partita', async () => {
  w = new World(40, 2); await w.setup(); for (const p of w.phones) p.auto = false; await w.run(2000);
  const { key } = await deriveRoom('CDFGHJ'); const real = new Codec(key); const guest = w.phones.find(p => !p.room.isHost); const room = guest.room; const fake = room.codec; room.codec = real;
  const got = []; room.handle = (ch, m) => got.push(m.k); guest.events.length = 0;
  const good = await real.seal('m', { k: 1 }); const forged = good.slice(); forged[0] = 2; assert.equal(real.idOf(forged), real.idOf(good));
  for (let k = 0; k < 5; k++) await room.receive('m', forged); await room.receive('m', good); assert.deepEqual(got, [1], 'la copia buona passa lo stesso');
  assert.equal(guest.events.filter(e => e === 'newer').length, 1, 'un cenno solo'); room.codec = fake; delete room.handle;
  const hb = b => room.handle('m', { t: 'hb', p: rid('p'), i: rid('s'), b: Date.now(), c: 1, v: [-1, -1], a: b, h: 0, w: 1 }, {}); hb(5); hb(5); hb(7);
  assert.equal(guest.events.filter(e => e === 'newer').length, 3); assert.ok(room.active); const turn = guest.S.turnNo; for (const p of w.phones) p.auto = true;
  await w.until(() => guest.S.turnNo > turn + 1 || guest.S.phase === 'end', 60000, 'la partita prosegue');
});

test('stato con un\'altra data di nascita: rifiutato da chi ha gia\' la stanza, accettato solo come primo stato', async () => {
  w = new World(41, 3); await w.setup(); await w.run(2000); const guest = w.phones.find(p => !p.room.isHost); const v = [guest.S.term, guest.S.rev];
  const evil = copy(guest.S); evil.born -= 40 * 3600e3; evil.term = 16 * (2000 + 40 * 3600 - 5); evil.players[0].sips = 777;
  assert.ok(plausibleTerm(evil.term, evil.born), 'con la sua data sembrerebbe credibile'); guest.room.handle('s', live(evil, Date.now()), {});
  assert.ok(guest.S.players.every(q => q.sips !== 777)); assert.ok(guest.S.term === v[0] && guest.room.maxTerm < 16 * 100);
  const fresh = w.phones[0]; const { S } = fresh; fresh.room.S = null; fresh.room.role = 'guest'; fresh.room.handle('s', live(copy(S), Date.now()), {}); assert.equal(fresh.S.born, S.born);
});

test('un term proprio al limite ha comunque un successore accettato da tutti', async () => {
  const born = 1.8e12, now = born + 3600e3; const top = 16 * (2000 + 3600) + 3;
  assert.ok(plausibleTerm(top, born, now)); assert.ok(!plausibleTerm(top + 16, born, now)); assert.ok(plausibleTerm(top + 16, born, now, top)); assert.ok(plausibleTerm(top + 16 * 40, born, now, top)); assert.ok(!plausibleTerm(top + 16 * 100, born, now, top));
  w = new World(42, 3); await w.setup(); for (const p of w.phones) p.auto = false; await w.run(2500);
  const at = Math.floor((Date.now() - w.phones[0].S.born) / 1000) + 2000; const s = copy(w.phones[1].S); s.term = 16 * at + 5; const from = rid('s');
  for (const p of w.phones) p.room.handle('s', live(copy(s), Date.now(), from), {}); assert.ok(w.phones.every(p => p.S.term === s.term && !p.room.isHost), 'stato al limite accolto');
  await w.until(() => w.hosts().length === 1 && w.same() && w.hosts()[0].S.term > s.term, 25000, 'nuovo arbitro oltre il limite');
  for (const p of w.phones) p.auto = true; const n = w.phones[0].S.turnNo; await w.until(() => w.phones[0].S.turnNo > n || w.phones[0].S.phase === 'end', 60000, 'si gioca');
});

test('uno stato vecchio ripetuto non sposta orologio, scadenze o incarico', async () => {
  w = new World(43, 2); await w.setup(); for (const p of w.phones) p.auto = false; await w.run(3000); const room = w.phones.find(p => !p.room.isHost).room; const old = copy(room.S), from = rid('s');
  const at = Date.now(); const next = copy(old); next.rev += 3; room.handle('s', live(copy(next), at + 60000, from), {}); assert.ok(Math.abs(room.offset - 60000) < 5, 'orologio preso dall\'arbitro'); const { offset, maxTerm } = room;
  room.handle('s', live(copy(old), at - 500000, from), {}); assert.equal(room.offset, offset, 'versione superata'); room.handle('s', live(copy(next), at - 500000, from), {}); assert.equal(room.offset, offset, 'stessa versione, ora precedente');
  room.handle('s', live(copy(next), at + 500000, from), { retained: true }); assert.equal(room.offset, offset, 'copia conservata dal broker'); room.handle('s', { ...live(copy(next), at + 500000, from), h: 0 }, {}); assert.equal(room.offset, offset, 'copia di un altro ospite');
  assert.equal(room.maxTerm, maxTerm); assert.equal(room.S.rev, next.rev); room.handle('s', live(copy(next), at + 61000, from), {}); assert.ok(room.offset > offset, 'messaggio piu\' recente');
  const later = copy(next); later.term += 16; later.rev = 0; room.handle('s', live(later, at - 2000, from), {}); assert.ok(room.offset < 0, 'arbitro nuovo, orologio suo');
});

test('rivincita, ritorno in lobby e rientro dopo ore: stessa stanza, stessa data di nascita', async () => {
  w = new World(44, 3); await w.setup(); const { born } = w.phones[0].S; const away = w.phones[2]; const g = w.phones[0].S.game;
  await w.until(() => w.phones[0].S.phase === 'end', 1200000, 'fine partita'); const boss = w.phones.find(p => managerOf(p.S, p.room.online()) === p.room.me.pid);
  boss.room.act('rematch'); await w.until(() => w.phones.every(p => p.S.phase === 'play' && p.S.game === g + 1), 20000, 'rivincita'); assert.ok(w.phones.every(p => p.S.born === born));
  away.close(); away.auto = false; const saved = copy(away.disk.S); mock.timers.tick(1); await w.run(20000);
  for (let k = 0; k < 6; k++) { mock.timers.setTime(Date.now() + 3600e3); await w.run(3000); } // sei ore: i telefoni dormono e si risvegliano
  await w.until(() => w.hosts().length === 1 && w.phones.slice(0, 2).every(p => p.S.rev === w.phones[0].S.rev), 30000, 'ripresa'); assert.equal(away.disk.S.rev, saved.rev); away.open();
  await w.until(() => w.same() && away.S.rev !== saved.rev, 20000, 'rientro dopo ore'); assert.equal(away.S.born, born); assert.ok(away.room.member);
});

test('orologio dell\'arbitro corretto all\'indietro o campione anomalo: ci si riallinea in pochi secondi', async () => {
  w = new World(50, 3); await w.setup(); for (const p of w.phones) p.auto = false; await w.run(3000); const host = w.hosts()[0].room, guest = w.phones.find(p => !p.room.isHost).room;
  const seal = guest.codec; const shift = ms => { for (const m of ['heartbeat', 'publish']) host[m] = function (...a) { const real = Date.now; Date.now = () => real() + ms; try { return Object.getPrototypeOf(host)[m].apply(this, a); } finally { Date.now = real; } }; }; void seal;
  shift(-40 * 60000); host.lastHb = 0; host.lastPub = 0; await w.run(6000); assert.ok(Math.abs(guest.offset + 40 * 60000) < 1500, 'indietro di quaranta minuti: ' + guest.offset);
  guest.handle('s', live({ ...copy(guest.S), rev: guest.S.rev + 1 }, Date.now() + 11 * 3600e3, host.me.sid), {}); host.S.rev += 2; assert.ok(guest.offset > 10 * 3600e3, 'campione anomalo preso'); await w.run(6000); assert.ok(Math.abs(guest.offset + 40 * 60000) < 1500, 'riallineato: ' + guest.offset);
});

test('pausa di due minuti con l\'orologio spostato indietro: riparte da due minuti', () => {
  const now = 1.8e12; const s = { phase: 'play', ph: { k: 'pause', c: 65, a: 'x', until: now + 3600e3 }, claims: [{ at: now + 3600e3 }], players: [], fx: [] };
  const r = tick(s, { now }); assert.ok(r.changed); assert.equal(r.state.ph.until, now + 120000); assert.equal(r.state.claims.length, 0);
});

test('chi arriva trova prima i resti di un\'altra stanza: passa a quella dell\'arbitro presente', async () => {
  w = new World(51, 3); const [a, b, late] = w.phones; late.auto = false; a.open({ create: true }); await w.run(1200); b.open(); await w.until(() => a.S.players.length === 2 && w.same(), 20000, 'due al tavolo');
  const ghost = copy(a.S); ghost.born -= 5 * 3600e3; ghost.term = 16 * 900; ghost.rev = 40; ghost.players = [{ ...ghost.players[0], id: rid('p'), name: 'Vecchio' }]; ghost.host = ghost.owner = ghost.players[0].id; ghost.acks = {};
  late.auto = true; late.open(); late.room.handle('s', { t: 'st', i: rid('s'), n: Date.now() - 5 * 3600e3, h: 1, s: copy(ghost) }, { retained: true }); assert.equal(late.S.players[0].name, 'Vecchio');
  const t0 = w.t; await w.until(() => a.S.players.length === 3 && w.same(), 6000, 'seduto al tavolo giusto'); assert.ok(w.t - t0 < 5000); assert.equal(late.S.born, a.S.born); assert.ok(!late.events.includes('notfound')); assert.equal(w.hosts().length, 1);
  late.room.handle('s', live(copy(ghost), Date.now()), {}); assert.equal(late.S.born, a.S.born, 'chi e\' seduto non si sposta');
});
