import test, { mock, before, after, afterEach } from 'node:test';
import { World, Phone, assert, playerOf } from './net-sim.mjs';

before(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1.8e12 }));
after(() => mock.timers.reset());
let w;
afterEach(() => w && w.end());

const checks = w => { assert.deepEqual(w.conflicts, [], 'stesso tiro con numeri diversi'); };
const converged = (w, ms = 20000) => w.until(() => w.same() && w.hosts().length === 1, ms, 'un solo arbitro e stato uguale per tutti');

test('partita completa con doppioni e ritardi: un arbitro, stato uguale per tutti', async t => {
  w = new World(1, 4, { dup: 0.3, lat: [10, 400] });
  await w.setup();
  let max = 0;
  await w.until(() => { max = Math.max(max, w.hosts().length); return w.live().every(p => p.S.phase === 'end'); }, 40 * 60000, 'fine partita');
  assert.equal(max, 1); await converged(w); checks(w);
  assert.equal(new Set(w.phones.map(p => p.S.win)).size, 1);
  t.diagnostic(`${w.dice.size} tiri, ${w.phones[0].S.turnNo} turni, ${(w.t / 60000).toFixed(1)} minuti simulati`);
});

test('messaggi persi al 25%: la partita arriva in fondo lo stesso', async () => {
  w = new World(2, 3, { loss: 0.25, dup: 0.1, brokers: 2 });
  await w.setup();
  await w.until(() => w.live().every(p => p.S.phase === 'end'), 60 * 60000, 'fine partita');
  checks(w);
});

test('host ucciso di colpo: subentra un altro, il vecchio torna da ospite al suo posto', async () => {
  w = new World(3, 4);
  await w.setup(); await w.run(8000);
  const old = w.hosts()[0]; const pos = playerOf(old.S, old.disk.pid).pos; const term = old.S.term;
  old.close({ abrupt: true });
  await w.until(() => w.hosts().length === 1, 15000, 'nuovo arbitro');
  assert.ok(w.hosts()[0].S.term > term);
  await w.run(5000);
  old.open(); await converged(w);
  assert.ok(!old.room.isHost); assert.ok(old.room.member); assert.ok(playerOf(old.S, old.disk.pid).pos >= 0); assert.ok(pos >= 0);
  await w.until(() => w.live().every(p => p.S.phase === 'end'), 60 * 60000, 'fine partita'); checks(w);
});

test('host che cade di continuo durante tutta la partita: mai due stati, mai un tiro doppio', async t => {
  w = new World(4, 5, { dup: 0.1 });
  await w.setup();
  let kills = 0, next = w.t + 6000; const back = [];
  await w.until(() => {
    if (w.t > next && w.hosts().length === 1 && w.live().length > 2) { const h = w.hosts()[0]; h.close({ abrupt: w.r() < 0.5 }); kills++; back.push([w.t + 1500 + w.r() * 14000, h]); next = w.t + 9000 + w.r() * 15000; }
    for (const b of [...back]) if (w.t > b[0]) { back.splice(back.indexOf(b), 1); b[1].open(); }
    return w.phones.some(p => p.S && p.S.phase === 'end');
  }, 90 * 60000, 'fine partita');
  for (const b of back) b[1].open();
  await converged(w); checks(w); assert.ok(kills > 5);
  t.diagnostic(`${kills} cadute dell’arbitro, ${w.dice.size} tiri`);
});

test('tutti ricaricano insieme, host compreso: vince lo stato piu recente', async () => {
  w = new World(5, 4);
  await w.setup();
  for (let k = 0; k < 6; k++) {
    await w.run(5000 + w.r() * 6000);
    for (const p of w.phones) p.auto = false;
    await w.until(() => w.same() && w.phones.every(p => !p.room.outbox.length), 15000, 'niente in viaggio');
    const best = w.phones.map(p => p.S).sort((a, b) => b.term - a.term || b.rev - a.rev)[0];
    for (const p of w.phones) p.close({ abrupt: k % 2 === 0 });
    await w.run(k * 700);
    for (const b of w.bus.brokers) if (k % 3 === 0) b.retained = null; // nemmeno i broker ricordano nulla
    for (const p of w.phones) { p.open(); p.auto = false; await w.run(w.r() * 900); }
    await converged(w);
    const s = w.phones[0].S; assert.ok(s.term > best.term); assert.equal(s.turnNo, best.turnNo); assert.deepEqual(s.players, best.players);
    for (const p of w.phones) p.auto = true;
  }
  await w.until(() => w.live().every(p => p.S.phase === 'end'), 60 * 60000, 'fine partita'); checks(w);
});

test('un solo telefono con lo stato aggiornato basta a riportare avanti gli altri', async () => {
  w = new World(6, 3);
  await w.setup(); await w.run(5000);
  const [a, b, c] = w.phones; const oldA = JSON.parse(JSON.stringify(a.S));
  await w.run(20000); const turn = c.S.turnNo; const players = JSON.parse(JSON.stringify(c.S.players));
  for (const p of w.phones) { p.close({ abrupt: true }); p.auto = false; }
  for (const x of w.bus.brokers) x.retained = null;
  a.disk.S = oldA; b.disk.S = JSON.parse(JSON.stringify(oldA));
  a.open(); b.open(); c.open(); await converged(w);
  assert.ok(turn > oldA.turnNo); assert.ok(a.S.turnNo >= turn); assert.deepEqual(a.S.players, c.S.players); assert.ok(a.S.players.every((p, i) => p.sips >= players[i].sips));
});

test('rete staccata: i tocchi fatti offline arrivano dopo, una volta sola', async () => {
  w = new World(7, 3);
  await w.setup();
  const p = w.phones[1];
  for (let k = 0; k < 5; k++) {
    await w.until(() => p.S.phase !== 'play' || (p.S.ph.k === 'roll' && p.S.ph.by === p.disk.pid && !p.room.outbox.length), 120000, 'turno di G1');
    if (p.S.phase !== 'play') break;
    p.auto = false; w.phones[0].auto = w.phones[2].auto = false;
    p.net.setOffline(true); await w.run(300);
    const step = p.S.step; const dice = p.S.fx.filter(f => f.k === 'die').length;
    p.room.act('roll', {}, { step: true }); p.room.act('roll', {}, { step: true }); // due tocchi offline
    await w.run(2500); assert.equal(p.S.step, step, 'offline non succede nulla'); assert.equal(p.room.outbox.length, 2);
    p.net.setOffline(false); p.net.start(); p.room.wake();
    await w.until(() => !p.room.outbox.length && w.phones[0].S.step > step, 15000, 'tocco consegnato');
    assert.ok(p.acks.slice(-2).map(a => a.code).sort().join() === 'ok,stale', JSON.stringify(p.acks.slice(-2))); assert.ok(dice >= 0);
    for (const q of w.phones) q.auto = true;
  }
  await converged(w); checks(w);
});

test('due schede con la stessa identita: resta attiva solo l’ultima, e si puo riprendere', async () => {
  w = new World(8, 3);
  await w.setup();
  const one = w.phones[1]; const two = new Phone(w, 'G1bis', { pid: one.disk.pid }); two.disk.S = JSON.parse(JSON.stringify(one.disk.S)); two.auto = false;
  w.phones.push(two); two.open(); await w.until(() => !one.room.active, 5000, 'prima scheda messa da parte'); assert.ok(two.room.active);
  await w.run(6000); assert.ok(two.room.active && !one.room.active); assert.equal(w.hosts().length, 1);
  one.room.activate(); await w.until(() => !two.room.active, 5000, 'ripresa'); assert.ok(one.room.active);
  await converged(w); checks(w);
});
test('due schede: vale l’ultima aperta anche se l’orologio dell’altra corre avanti', async () => {
  w = new World(9, 2); await w.setup(); await w.run(6000);
  const one = w.phones[1]; one.room.me.boot += 3600e3;
  const two = new Phone(w, 'bis', { pid: one.disk.pid }); two.disk.S = one.disk.S; w.phones.push(two); two.open();
  await w.until(() => !one.room.active && two.room.active, 6000, 'l’ultima aperta vince');
});

test('host nascosto (altra app): un telefono visibile prende l’incarico', async () => {
  w = new World(10, 3); await w.setup(); await w.run(3000);
  const h = w.hosts()[0]; h.room.setVisible(false);
  await w.until(() => w.hosts().length === 1 && w.hosts()[0] !== h, 6000, 'passaggio');
  h.room.setVisible(true); await converged(w); assert.ok(!h.room.isHost); checks(w);
});

test('in lobby con chi ha creato la stanza in un’altra app: chi arriva dal link entra lo stesso', async () => {
  w = new World(11, 3);
  const [a, b, c] = w.phones; a.open({ create: true }); await w.run(2000);
  a.close({ abrupt: false }); // iOS congela la pagina
  b.open(); await w.until(() => b.room.member, 12000, 'ingresso senza host'); c.open(); await w.until(() => c.room.member, 12000, 'secondo ingresso');
  a.open(); await converged(w); assert.equal(a.S.players.length, 3); assert.equal(a.S.owner, a.disk.pid);
});

test('codice inesistente: lo si scopre in pochi secondi', async () => {
  w = new World(12, 1); w.phones[0].open(); await w.until(() => w.phones[0].events.includes('notfound'), 12000, 'avviso');
});

test('un broker giu e un telefono che ne raggiunge uno solo: si gioca lo stesso', async () => {
  w = new World(13, 4, { brokers: 3 }); await w.setup(); await w.run(4000);
  w.bus.brokers[0].down = true; const p = w.phones[2]; p.close(); p.open({ broken: [1] });
  await w.until(() => w.live().every(q => q.S.phase === 'end'), 60 * 60000, 'fine partita'); checks(w);
});

test('esce chi fa da arbitro, poi tutti: niente resta sui broker', async () => {
  w = new World(14, 3); await w.setup(); await w.run(2000);
  const h = w.hosts()[0]; for (const p of w.phones) p.auto = false;
  const p1 = h.room.leave(); await w.run(1500); await p1; h.close(); w.phones.splice(w.phones.indexOf(h), 1);
  await converged(w); assert.equal(w.phones[0].S.players.length, 2); assert.equal(w.phones[0].S.phase, 'play');
  const x = w.phones.find(p => !p.room.isHost); const p2 = x.room.leave(); await w.run(1500); await p2; x.close(); w.phones.splice(w.phones.indexOf(x), 1);
  await w.until(() => w.phones[0].S.players.length === 1, 8000, 'resta uno');
  const y = w.phones[0]; const p3 = y.room.leave(); await w.run(1500); await p3;
  assert.ok(w.bus.brokers.every(b => b.retained === null), 'stato rimosso dai broker');
});
test('a partita finita i broker non conservano piu nulla', async () => {
  w = new World(15, 2); await w.setup(); await w.until(() => w.live().every(p => p.S.phase === 'end'), 60 * 60000, 'fine'); await w.run(3000);
  assert.ok(w.bus.brokers.every(b => b.retained === null));
});

test('ricarica e cambio di host durante il giro dei posti', async () => {
  w = new World(16, 4);
  w.phones[0].open({ create: true }); await w.run(1200); for (const p of w.phones.slice(1)) p.open();
  await w.until(() => w.phones[0].S.players.length === 4 && w.same(), 20000, 'lobby');
  for (const p of w.phones) p.auto = false;
  const [a, b, c, d] = w.phones; const tap = async p => { p.room.act('tap', {}, { step: true }); await w.until(() => !p.room.outbox.length, 9000, 'tocco'); };
  a.room.act('seats'); await w.until(() => w.phones.every(p => p.S.phase === 'seats'), 5000, 'posti');
  await tap(a); await w.until(() => w.same(), 5000, 'allineati'); await tap(c); await w.until(() => w.same(), 5000, 'allineati');
  a.close({ abrupt: true }); await w.until(() => w.hosts().length === 1, 15000, 'nuovo arbitro'); a.open(); await converged(w);
  assert.deepEqual(a.S.seats.acts.map(x => x[0]), [a, c].map(p => p.disk.pid));
  // tocchi quasi contemporanei: uno solo prende il posto, l'altro deve ritoccare
  b.room.act('tap', {}, { step: true }); d.room.act('tap', {}, { step: true });
  await w.until(() => !b.room.outbox.length && !d.room.outbox.length && w.same(), 9000, 'esiti');
  assert.deepEqual([b.acks.at(-1).code, d.acks.at(-1).code].sort(), ['late', 'ok']); assert.equal(a.S.seats.acts.length, 3);
  const last = b.acks.at(-1).code === 'late' ? b : d; d.close(); d.open(); b.close(); b.open(); await converged(w);
  await tap(last === b ? b : d); await w.until(() => w.same(), 5000, 'allineati'); assert.equal(a.S.seats.acts.length, 4);
  a.room.act('seatOk'); await w.until(() => w.phones.every(p => p.S.phase === 'play'), 8000, 'via');
  assert.deepEqual(a.S.players.slice(0, 2).map(p => p.id), [a, c].map(p => p.disk.pid));
});

test('due pedine uguali scelte insieme: decide l’host, l’altro lo sa subito', async () => {
  w = new World(17, 3); w.phones[0].open({ create: true }); await w.run(1200); for (const p of w.phones.slice(1)) p.open();
  await w.until(() => w.phones[0].S.players.length === 3 && w.same(), 20000, 'lobby');
  const [, b, c] = w.phones; b.room.act('pawn', { w: 'polpo' }); c.room.act('pawn', { w: 'polpo' });
  await w.until(() => b.acks.some(a => a.k === 'pawn') && c.acks.some(a => a.k === 'pawn'), 4000, 'esiti');
  assert.deepEqual([b, c].map(p => p.acks.find(a => a.k === 'pawn').code).sort(), ['ok', 'taken']);
  await converged(w); assert.equal(w.phones[0].S.players.filter(p => p.pawn === 'polpo').length, 1);
});

test('posto ripreso da un telefono senza memoria: conferma chi comanda', async () => {
  w = new World(18, 3); await w.setup(); await w.run(5000);
  const lost = w.phones[2]; const pid = lost.disk.pid; lost.close(); w.phones.pop(); await w.run(10000);
  const fresh = new Phone(w, 'Nuovo'); fresh.auto = false; w.phones.push(fresh); fresh.open();
  await w.until(() => fresh.S && w.phones[0].room.peers.size > 0, 9000, 'stato ricevuto'); await w.run(3000);
  fresh.room.act('claim', { target: pid }); const boss = w.phones[0];
  await w.until(() => boss.S.claims.some(x => x.ok === null), 9000, 'richiesta a schermo');
  const x = boss.S.claims[0]; boss.room.act('claimRes', { id: x.id, by: x.by, target: x.target, yes: true });
  await w.until(() => fresh.S.claims.some(y => y.ok === 1), 9000, 'conferma'); const S = fresh.S;
  fresh.close(); fresh.disk.pid = pid; fresh.disk.S = S; fresh.disk.out = []; fresh.auto = true; fresh.open(); await converged(w);
  assert.ok(fresh.room.member); await w.until(() => w.live().every(p => p.S.phase === 'end'), 60 * 60000, 'fine'); checks(w);
});
