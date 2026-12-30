// Prove nate dalla revisione della rete.
import test, { mock, before, after, afterEach } from 'node:test';
import { World, assert } from './net-sim.mjs';
import { plausibleTerm } from '../../js/net/room.js';
import { Codec, deriveRoom, randomCode, rid } from '../../js/net/crypto.js';
import { CODE_CHARS, CODE_LEN, isCode } from '../../js/engine/validate.js';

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
