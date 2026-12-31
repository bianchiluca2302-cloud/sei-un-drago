import test from 'node:test';
import { IDS, NOW, cid, vault, started, playerOf, apply, tick, awaited, die, validState, assert } from './helpers.mjs';
import { managerOf } from '../../js/engine/engine.js';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const some = (r, list, n) => { const l = [...list]; const o = []; while (o.length < n && l.length) o.push(l.splice(Math.floor(r() * l.length), 1)[0]); return o; };

const env = now => ({ now, vault, onError: err => { throw err; } });

/** Gioca come farebbero le persone: ognuno risponde alla fase in corso. */
function moveFor(s, r) {
  const ph = s.ph; const who = some(r, awaited(s), 1)[0];
  if (ph.k !== 'pause' && ph.k !== 'roll' && r() < 0.06) return { p: managerOf(s, null), k: 'next' };
  switch (ph.k) {
    case 'roll': case 'die': case 'all': return { p: who, k: 'roll' };
    case 'go': case 'info': return { p: who, k: 'go' };
    case 'pick': return { p: who, k: 'pick', a: { ids: some(r, ph.from, ph.min + Math.floor(r() * (ph.max - ph.min + 1))) } };
    case 'opt': return { p: who, k: 'choose', a: { i: r() < 0.5 ? 0 : 1 } };
    case 'ask': return { p: who, k: 'ans', a: { v: r() < 0.5 ? 1 : 0 } };
    case 'drink': return { p: who, k: 'ok', a: { pass: r() < 0.1 } };
    case 'kiss': return { p: who, k: 'kiss', a: { yes: r() < 0.6 } };
    default: return { p: s.turn, k: 'next' };
  }
}

function playGame(n, seed, exact, chaos) {
  const r = rng(seed * 7919 + n);
  let s = started(n, { seed: 's' + seed, exact, sex: seed % 4 ? 'mfmmffmfmfmf' : '' });
  const past = []; let steps = 0; let now = NOW; const cells = new Set(); let maxPerTurn = 0, perTurn = 0, turnNo = 0;
  while (s.phase === 'play') {
    assert.ok(++steps < 60000, `partita bloccata: ${n} giocatori, seme ${seed}, fase ${JSON.stringify(s.ph)}`);
    if (s.turnNo !== turnNo) { turnNo = s.turnNo; perTurn = 0; }
    maxPerTurn = Math.max(maxPerTurn, ++perTurn);
    if (s.ph.c) cells.add(s.ph.c);
    if (r() < 0.02) { const b = s.players.find(p => p.bath); if (b) { s = apply(s, { id: cid(), p: b.id, k: 'bath', n: b.n + 1 }, env(now)).state; } }
    if (s.extra.length && r() < 0.5) { const x = s.extra[0]; s = apply(s, { id: cid(), p: x.p, k: 'okx', a: { id: x.id }, n: playerOf(s, x.p).n + 1 }, env(now)).state; assert.ok(validState(s)); continue; }
    const m = { id: cid(), st: s.step, a: {}, ...moveFor(s, r) }; m.n = playerOf(s, m.p).n + 1;
    now += 1500;
    const res = apply(s, m, env(now));
    assert.equal(res.code, 'ok', JSON.stringify([m, s.ph]));
    if (chaos) {
      // lo stesso comando due volte, e uno vecchio che arriva in ritardo: nessun effetto
      const dup = apply(res.state, m, env(now)); assert.equal(dup.code, 'dup'); assert.equal(dup.state, res.state);
      past.push(m);
      if (past.length > 30) {
        const old = past.shift(); const before = res.state;
        const late = apply(before, { ...old, id: cid(), n: playerOf(before, old.p).n + 1 }, env(now));
        assert.equal(apply(before, old, env(now)).changed, false, 'un messaggio vecchio ripetuto non si esegue');
        const strip = x => JSON.stringify({ ...x, acks: 0, upd: 0, players: x.players.map(p => ({ ...p, n: 0 })) });
        if (old.k !== 'ok') assert.ok(strip(late.state) === strip(before), 'un comando vecchio non deve cambiare nulla: ' + old.k);
      }
    }
    s = res.state;
    assert.ok(validState(s), 'il controllo rifiuta uno stato legittimo: ' + JSON.stringify(s));
  }
  assert.equal(playerOf(s, s.win).pos, 71);
  for (const p of s.players) { assert.equal(p.st.up - p.st.dn, p.pos, 'i passi tornano con la casella'); assert.equal(p.h.at(-1), p.pos); assert.equal(p.h.length, s.players[0].h.length); }
  assert.ok(validState(s));
  return { steps, turns: s.turnNo, cells, maxPerTurn, size: JSON.stringify(s).length };
}

for (const n of [2, 3, 6, 12]) {
  test(`partite intere con ${n} giocatori: nessun blocco`, t => {
    const cells = new Set(); let turns = 0, size = 0, games = 150, top = 0;
    for (let g = 0; g < games; g++) { const o = playGame(n, g, g % 3 === 0, g % 2 === 0); o.cells.forEach(c => cells.add(c)); turns += o.turns; size = Math.max(size, o.size); top = Math.max(top, o.maxPerTurn); }
    t.diagnostic(`${games} partite, media ${(turns / games).toFixed(1)} turni, stato massimo ${size} byte, al massimo ${top} passi in un turno`);
    assert.ok(cells.size > 45);
    assert.ok(size < 11000);
  });
}
test('il dado e equo e uguale per qualunque arbitro', () => {
  const c = [0, 0, 0, 0, 0, 0]; const N = 120000;
  for (let i = 0; i < N; i++) c[die('seme' + (i % 50), i, IDS[i % 12]) - 1]++;
  const chi = c.reduce((a, x) => a + (x - N / 6) ** 2 / (N / 6), 0);
  assert.ok(chi < 20.5, 'chi quadro ' + chi);
  assert.equal(die('abc', 7, 'pAAAA'), die('abc', 7, 'pAAAA'));
  // tiri consecutivi dello stesso giocatore indipendenti tra loro
  const pair = {}; for (let i = 0; i < 72000; i++) { const k = die('s', i, 'p') + '' + die('s', i + 1, 'p'); pair[k] = (pair[k] || 0) + 1; }
  assert.equal(Object.keys(pair).length, 36); assert.ok(Math.max(...Object.values(pair)) < 2300 && Math.min(...Object.values(pair)) > 1700);
});
test('due arbitri che eseguono lo stesso tiro sullo stesso stato ottengono la stessa partita', () => {
  const s = started(4); const m = { id: 'cUGUALEEEE', p: s.turn, k: 'roll', st: s.step, n: playerOf(s, s.turn).n + 1 };
  const a = apply(s, m, { now: NOW }).state, b = apply(JSON.parse(JSON.stringify(s)), m, { now: NOW }).state;
  assert.deepEqual(a, b);
});
test('doppio tocco sul dado: un solo tiro', () => {
  let s = started(3); const st = s.step; const who = s.turn;
  const one = apply(s, { id: 'cTAPPPPPPP', p: who, k: 'roll', st, n: playerOf(s, who).n + 1 }, { now: NOW }).state;
  const two = apply(one, { id: 'cTAPPPPPPQ', p: who, k: 'roll', st, n: playerOf(one, who).n + 1 }, { now: NOW });
  assert.equal(two.code, 'stale'); assert.equal(two.state.fx.filter(f => f.k === 'die').length, 1);
  assert.equal(playerOf(two.state, who).pos, playerOf(one, who).pos);
});
test('la pausa finisce da sola anche se nessuno tocca', () => {
  let s = started(2); s = JSON.parse(JSON.stringify(s)); s.ph = { k: 'pause', c: 65, a: s.turn, until: NOW + 100 };
  assert.ok(tick(s, { now: NOW + 101 }).changed);
});
