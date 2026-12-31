import test from 'node:test';
import { IDS, NOW, send, started, landOn, nextDie, drinkers, drinkUp, playerOf, tick, assert, awaited } from './helpers.mjs';
import { leftOf, rightOf, PAUSE_MS } from '../../js/engine/engine.js';

const [A, B, C, D, E, F] = IDS;
const pos = (s, id) => playerOf(s, id).pos;
const lastNote = s => s.fx.filter(f => f.k === 'note').at(-1);
const turnOf = (s, id) => { assert.equal(s.phase, 'play'); assert.equal(s.turn, id); assert.equal(s.ph.k, 'roll'); assert.equal(s.ph.by, id); };
const done = new Set();
const cell = (n, name, fn) => { for (const k of [].concat(n)) done.add(k); test(`casella ${[].concat(n).join(', ')}: ${name}`, fn); };

cell(1, 'bevono tutti', () => {
  let s = landOn(4, 1);
  assert.deepEqual(drinkers(s), { [A]: 1, [B]: 1, [C]: 1, [D]: 1 });
  s = drinkUp(s); turnOf(s, B);
  for (const id of [A, B, C, D]) assert.equal(playerOf(s, id).sips, 1);
});
const only = d => Object.keys(d).join();
cell([2, 3], 'chi siede accanto, a destra o a sinistra, senza chiedere', () => {
  for (const c of [2, 3]) {
    const seen = new Set();
    for (let k = 0; k < 40; k++) {
      const s = landOn(5, c, { seedFilter: x => x.seed.startsWith('x') && Number(x.seed.slice(1).split('.')[0]) >= k * 5 }); const d = { ...drinkers(s) };
      if (c === 2) { assert.equal(d[A], 1); delete d[A]; }
      assert.ok([B, E].includes(only(d)), 'solo un vicino'); assert.equal(s.ph.sel, undefined); seen.add(only(d));
    }
    assert.equal(seen.size, 2, 'capitano tutti e due');
    assert.ok(drinkers(landOn(2, c))[B]);
  }
});
cell(4, 'beve chi siede di fronte', () => {
  assert.deepEqual(drinkers(landOn(4, 4)), { [C]: 1 }); assert.deepEqual(drinkers(landOn(6, 4)), { [D]: 1 }); assert.deepEqual(drinkers(landOn(2, 4)), { [B]: 1 });
  assert.ok([C, D].includes(only(drinkers(landOn(5, 4))))); assert.ok([B, C].includes(only(drinkers(landOn(3, 4)))));
  assert.deepEqual(drinkers(landOn(4, 4, { order: [A, D, B, C] })), { [B]: 1 }, 'conta il giro dei posti, non l’arrivo');
});
cell(5, 'vai alla 32 ed esegui', () => {
  let s = landOn(5, 5);
  assert.equal(s.ph.k, 'go');
  s = send(s, A, 'go');
  assert.equal(pos(s, A), 32); assert.equal(s.ph.k, 'pick'); assert.equal(s.ph.c, 32);
});
cell([6, 25, 30, 36, 41, 45], 'bevi', () => {
  for (const c of [6, 25, 30, 36, 41, 45]) {
    let s = landOn(3, c);
    assert.deepEqual(drinkers(s), { [A]: 1 }, 'casella ' + c);
    s = drinkUp(s); turnOf(s, B); assert.equal(playerOf(s, A).sips, 1);
  }
});
cell(7, 'bevono tutti quelli di fronte', () => {
  const who = { 2: [B], 3: [B, C], 4: [C], 5: [C, D], 6: [C, D, E], 7: [D, E], 8: [D, E, F] };
  for (const n of Object.keys(who)) assert.deepEqual(drinkers(landOn(Number(n), 7)), Object.fromEntries(who[n].map(id => [id, 1])), n + ' al tavolo');
  assert.equal(Object.keys(drinkers(landOn(12, 7))).length, 5);
});
cell([8, 18, 28, 38, 48, 58, 68], 'libera: passa il turno', () => {
  for (const c of [8, 18, 28, 38, 48, 58, 68]) {
    const s = landOn(3, c);
    turnOf(s, B); assert.equal(lastNote(s).m, 'libera'); assert.equal(lastNote(s).c, c);
  }
});
cell(9, 'brindisi a due', () => {
  let s = landOn(4, 9); s = send(s, A, 'pick', { ids: [B] });
  assert.deepEqual(drinkers(s), { [A]: 1, [B]: 1 });
});
cell([10, 19, 43, 61, 63, 70, 60, 66], 'riguarda te? ognuno risponde per se', () => {
  for (const c of [10, 19, 43, 61, 63, 70, 60, 66]) {
    let s = landOn(3, c);
    assert.equal(s.ph.k, 'ask'); assert.equal(s.ph.c, c);
    s = send(s, B, 'ans', { v: 1 });
    s = send(s, B, 'ans', { v: 1 });               // doppio tocco: non conta due volte
    assert.equal(playerOf(s, B).sips, 1);
    s = send(s, A, 'ans', { v: 0 });
    s = send(s, C, 'ans', { v: 3 }, { code: 'no' }); // ×3 non ammesso fuori da 26 e 27
    s = send(s, C, 'ans', { v: 1 });
    assert.equal(playerOf(s, C).sips, 1);
    turnOf(s, B);
  }
});
cell(11, 'beve chi sta a sinistra', () => {
  const s = landOn(4, 11);
  assert.deepEqual(drinkers(s), { [B]: 1 });
});
cell(12, 'scegli chi beve due volte', () => {
  let s = landOn(4, 12); s = send(s, A, 'pick', { ids: [C] });
  assert.deepEqual(drinkers(s), { [C]: 2 });
  s = drinkUp(s); assert.equal(playerOf(s, C).sips, 2);
});
cell(13, 'bevi e torna a START', () => {
  let s = landOn(3, 13);
  assert.deepEqual(drinkers(s), { [A]: 1 }); assert.equal(pos(s, A), 13);
  s = drinkUp(s); assert.equal(pos(s, A), 0); turnOf(s, B);
});
cell(14, 'primo e ultimo, con i pari merito', () => {
  let s = landOn(5, 14, { pos: { [B]: 40, [C]: 40, [D]: 3, [E]: 20 } });
  assert.deepEqual(drinkers(s), { [B]: 1, [C]: 1, [D]: 1 });
  s = landOn(3, 14, { pos: { [B]: 14, [C]: 14 } });
  assert.deepEqual(drinkers(s), { [A]: 1, [B]: 1, [C]: 1 });
});
cell(15, 'indica una ragazza, o nessuna', () => {
  let s = landOn(4, 15);
  const t = send(s, A, 'pick', { ids: [D] });
  assert.deepEqual(drinkers(t), { [D]: 1 });
  s = send(s, A, 'pick', { ids: [] }); turnOf(s, B);
  s = landOn(4, 15, { sex: 'mfmf' }); assert.deepEqual(s.ph.from, [B, D]); assert.equal(s.ph.min, 1);
  assert.deepEqual(drinkers(landOn(4, 15, { sex: 'mmmf' })), { [D]: 1 }, 'una sola: niente da chiedere');
  s = landOn(3, 15, { sex: 'fmm' }); turnOf(s, B); assert.equal(lastNote(s).m, 'nessuna');
});
test('maschi e ragazze: con il sesso scelto all’ingresso non si chiede nulla', () => {
  assert.deepEqual(drinkers(landOn(4, 10, { sex: 'mfmf' })), { [A]: 1, [C]: 1 });
  assert.deepEqual(drinkers(landOn(4, 19, { sex: 'mfmf' })), { [B]: 1, [D]: 1 });
  let s = landOn(3, 10, { sex: 'fff' }); turnOf(s, B); assert.equal(lastNote(s).m, 'nessuno');
  s = landOn(3, 19, { sex: 'mmm' }); turnOf(s, B); assert.equal(lastNote(s).m, 'nessuna');
  assert.equal(landOn(3, 10, { sex: 'mm-' }).ph.k, 'ask', 'se di uno non si sa, si chiede');
});
test('statistiche: tiri, caselle, sorsi e andamento', () => {
  let s = landOn(4, 12); const v = s.fx.filter(f => f.k === 'die').at(-1).v; s = send(s, A, 'pick', { ids: [C] }); s = drinkUp(s);
  const a = playerOf(s, A).st, c = playerOf(s, C).st;
  assert.deepEqual([a.t, a.r, a.d, a.up, a.dn, a.g, a.b], [1, 1, v, v, 0, 2, 0]); assert.deepEqual([c.b, c.m, c.g], [1, 2, 0]);
  assert.equal(playerOf(s, A).h.length, 2); assert.equal(playerOf(s, A).h[1], 12);
  s = send(s, 'p' + 'Z'.repeat(9), 'join', { name: 'Zoe', sex: 'f', after: B }); assert.deepEqual(s.players[2].h, [0, 0]); assert.equal(s.players[2].sex, 'f');
  const old = JSON.parse(JSON.stringify(landOn(3, 6))); delete old.hs; for (const p of old.players) { delete p.st; delete p.h; delete p.sex; }
  s = drinkUp(old); assert.equal(playerOf(s, A).sips, 1, 'una partita salvata con la versione 7 continua'); assert.equal(playerOf(s, A).st.b, 1);
});
cell(16, 'bevi tu e il primo che ride', () => {
  let s = landOn(4, 16);
  assert.deepEqual(drinkers(send(s, A, 'pick', { ids: [B] })), { [A]: 1, [B]: 1 });
  assert.deepEqual(drinkers(send(s, A, 'pick', { ids: [] })), { [A]: 1 });
});
cell(17, 'bevi e salta un turno', () => {
  let s = landOn(2, 17); s = drinkUp(s); turnOf(s, B);
  s = JSON.parse(JSON.stringify(s)); playerOf(s, B).pos = 0;
  // B gioca su una casella libera, poi tocca ancora a B perche' A salta
  for (let i = 0; i < 40 && s.turn === B && s.turnNo === 2; i++) {
    const v = nextDie(s); playerOf(s, B).pos = 8 - v; s = send(s, B, 'roll');
  }
  turnOf(s, B); assert.equal(playerOf(s, A).skip, 0); assert.ok(s.fx.some(f => f.k === 'skip' && f.p === A));
});
cell(20, 'bevi e tira di nuovo', () => {
  let s = landOn(3, 20); s = drinkUp(s);
  assert.equal(s.turn, A); assert.equal(s.ph.k, 'roll'); assert.equal(s.ph.again, 1);
  s = send(s, A, 'roll'); assert.ok(pos(s, A) >= 17);
});
cell([21, 39], 'distintivi che restano fino a fine partita', () => {
  let s = landOn(3, 21); assert.equal(s.ph.k, 'info'); assert.equal(playerOf(s, A).beer, 1);
  s = send(s, A, 'go'); turnOf(s, B); assert.equal(playerOf(s, A).beer, 1);
  s = landOn(3, 39); assert.equal(playerOf(s, A).bath, 1);
  send(s, B, 'bath', {}, { code: 'no' });
  s = send(s, A, 'bath'); assert.equal(s.extra.length, 1); assert.equal(s.extra[0].n, 3);
  s = send(s, A, 'bath'); assert.equal(s.extra.length, 1, 'due tocchi non raddoppiano');
  s = send(s, A, 'okx', { id: s.extra[0].id }); assert.equal(playerOf(s, A).sips, 3); assert.equal(s.extra.length, 0);
  s = send(s, A, 'go'); turnOf(s, B);
});
cell(22, 'occhi addosso: due per ogni altro giocatore', () => {
  assert.deepEqual(drinkers(landOn(4, 22)), { [A]: 6 });
  assert.deepEqual(drinkers(landOn(5, 22)), { [A]: 8 });
  let s = landOn(6, 22); assert.equal(s.ph.k, 'opt');
  assert.deepEqual(drinkers(send(s, A, 'choose', { i: 0 })), { [A]: 5 });
  s = send(s, A, 'choose', { i: 1 }); assert.equal(pos(s, A), 17);
  assert.deepEqual(drinkers(s), { [A]: 1 }); assert.equal(playerOf(s, A).skip, 1);
});
cell([23, 24], 'dado basso e dado alto', () => {
  const seen = { 23: new Set(), 24: new Set() };
  for (const c of [23, 24]) for (let k = 1; k <= 6; k++) {
    let s = landOn(3, c, { seedFilter: x => true }); let tries = 0;
    while (nextDie(s) !== k && tries++ < 500) { s = JSON.parse(JSON.stringify(s)); s.seed = 'z' + tries + '.1'; }
    assert.equal(s.ph.k, 'die');
    s = send(s, A, 'roll'); seen[c].add(k);
    const drinks = c === 23 ? k <= 3 : k >= 4;
    if (drinks) assert.deepEqual(drinkers(s), { [A]: 1 }); else { turnOf(s, B); assert.equal(lastNote(s).m, 'salvo'); }
    assert.equal(s.fx.filter(f => f.k === 'die').at(-1).v, k);
  }
  assert.equal(seen[23].size, 6); assert.equal(seen[24].size, 6);
});
cell([26, 27], 'eta pari e dispari, compleanno ×3', () => {
  for (const c of [26, 27]) {
    let s = landOn(3, c);
    s = send(s, C, 'ans', { v: 3 }); assert.equal(playerOf(s, C).sips, 3);
    s = send(s, A, 'ans', { v: 0 }); s = send(s, B, 'ans', { v: 1 }); turnOf(s, B);
  }
});
cell(29, 'bevi ×2 oppure vai alla 9', () => {
  const s = landOn(4, 29);
  assert.deepEqual(drinkers(send(s, A, 'choose', { i: 0 })), { [A]: 2 });
  const t = send(s, A, 'choose', { i: 1 });
  assert.equal(pos(t, A), 9); assert.equal(t.ph.k, 'pick'); assert.equal(t.ph.c, 9);
});
const force = (s, k, id = s.ph.by) => { let i = 0; while (nextDie(s, id) !== k) { s = JSON.parse(JSON.stringify(s)); s.seed = 'q' + (i++) + '.1'; assert.ok(i < 2000); } return s; };
cell(31, 'pari tu, dispari gli altri', () => {
  for (let k = 1; k <= 6; k++) {
    const s = send(force(landOn(3, 31), k), A, 'roll');
    assert.deepEqual(drinkers(s), k % 2 ? { [B]: 1, [C]: 1 } : { [A]: 1 });
  }
});
cell([32, 33], 'scegli due o tre, ridotti se si e in pochi', () => {
  let s = landOn(5, 32); send(s, A, 'pick', { ids: [B] }, { code: 'no' }); send(s, A, 'pick', { ids: [B, B] }, { code: 'no' });
  assert.deepEqual(drinkers(send(s, A, 'pick', { ids: [B, D] })), { [B]: 1, [D]: 1 });
  s = landOn(5, 33); assert.deepEqual(drinkers(send(s, A, 'pick', { ids: [B, D, E] })), { [B]: 1, [D]: 1, [E]: 1 });
  assert.deepEqual(drinkers(landOn(3, 32)), { [B]: 1, [C]: 1 }, 'in 3 la scelta e obbligata');
  assert.deepEqual(drinkers(landOn(2, 33)), { [B]: 1 });
});
cell(34, 'bevi e manda uno alla 6, una bevuta sola', () => {
  let s = landOn(4, 34, { pos: { [C]: 50 } }); s = send(s, A, 'pick', { ids: [C] });
  assert.equal(pos(s, C), 6); assert.deepEqual(drinkers(s), { [A]: 1, [C]: 1 });
  s = drinkUp(s); turnOf(s, B); assert.equal(playerOf(s, C).sips, 1);
});
cell(35, 'torni alla 6 e bevi', () => {
  let s = landOn(3, 35); s = send(s, A, 'go'); assert.equal(pos(s, A), 6); assert.deepEqual(drinkers(s), { [A]: 1 });
});
cell(37, 'bevono quelli piu avanti', () => {
  assert.deepEqual(drinkers(landOn(4, 37, { pos: { [B]: 38, [C]: 37, [D]: 60 } })), { [B]: 1, [D]: 1 });
  const s = landOn(3, 37); turnOf(s, B); assert.equal(lastNote(s).m, 'primo');
});
cell(40, 'bevi quanto esce', () => {
  for (let k = 1; k <= 6; k++) assert.deepEqual(drinkers(send(force(landOn(3, 40), k), A, 'roll')), { [A]: k });
});
cell([42, 55, 57, 59], 'tirano tutti', () => {
  const hit = { 42: v => v === 1, 55: v => v === 6, 57: v => v % 2, 59: v => v === 3 };
  for (const c of [42, 55, 57, 59]) {
    let some = 0, none = 0;
    for (let k = 0; k < 60 && !(some && none); k++) {
      let s = landOn(4, c, { pos: { [B]: 30 } }); s = JSON.parse(JSON.stringify(s)); s.seed = 'w' + k + '.1';
      assert.equal(s.ph.k, 'all'); const step = s.step; const v = {};
      for (const id of [C, A, D, B]) { v[id] = nextDie(s, id); s = send(s, id, 'roll', {}, { st: step }); if (id !== B) { assert.equal(s.ph.r[id], v[id]); s = send(s, id, 'roll', {}, { st: step }); assert.equal(s.ph.r[id], v[id]); } }
      const exp = Object.fromEntries([A, B, C, D].filter(id => hit[c](v[id])).map(id => [id, 1]));
      if (Object.keys(exp).length) { some++; assert.deepEqual(drinkers(s), exp); if (c === 59) for (const id of Object.keys(exp)) assert.equal(pos(s, id), 0); }
      else { none++; assert.equal(lastNote(s).m, 'salvi'); turnOf(s, B); }
    }
    assert.ok(some && none, 'casella ' + c);
  }
});
cell(44, 'il vicino di sinistra sceglie chi beve con te', () => {
  let s = landOn(4, 44); assert.equal(s.ph.by, B); assert.ok(s.ph.from.includes(B)); assert.ok(!s.ph.from.includes(A));
  send(s, A, 'pick', { ids: [C] }, { code: 'no' });
  s = send(s, B, 'pick', { ids: [D] }); assert.deepEqual(drinkers(s), { [A]: 1, [D]: 1 }); assert.equal(s.ph.sel, B);
});
cell([46, 47], 'canta o recita', () => {
  for (const c of [46, 47]) {
    const s = landOn(3, c);
    assert.deepEqual(drinkers(send(s, A, 'choose', { i: 0 })), { [B]: 1, [C]: 1 });
    assert.deepEqual(drinkers(send(s, A, 'choose', { i: 1 })), { [A]: 1 });
  }
});
cell(49, 'torni alla 7 senza farla e tiri di nuovo', () => {
  let s = landOn(3, 49); s = send(s, A, 'go');
  assert.equal(pos(s, A), 7); assert.equal(s.ph.k, 'roll'); assert.equal(s.ph.by, A); assert.equal(s.turn, A);
});
cell(50, 'manda uno a START, che beve una volta', () => {
  let s = landOn(4, 50, { pos: { [D]: 66 } }); s = send(s, A, 'pick', { ids: [D] });
  assert.equal(pos(s, D), 0); assert.deepEqual(drinkers(s), { [D]: 1 });
});
cell(51, 'i due alla tua sinistra', () => {
  assert.deepEqual(drinkers(landOn(5, 51)), { [B]: 1, [C]: 1 });
  assert.deepEqual(drinkers(landOn(3, 51)), { [B]: 1, [C]: 1 });
  assert.deepEqual(drinkers(landOn(2, 51)), { [B]: 1 });
});
cell(52, 'il piu piccolo beve e sceglie', () => {
  let s = landOn(4, 52); assert.ok(s.ph.from.includes(A));
  s = send(s, A, 'pick', { ids: [C] }); assert.equal(s.ph.by, C); assert.ok(!s.ph.from.includes(C)); assert.equal(s.ph.sg, 'b');
  s = send(s, C, 'pick', { ids: [A] }); assert.deepEqual(drinkers(s), { [A]: 1, [C]: 1 });
});
cell(53, 'i due vicini', () => {
  assert.deepEqual(drinkers(landOn(5, 53)), { [B]: 1, [E]: 1 });
  assert.deepEqual(drinkers(landOn(2, 53)), { [B]: 1 }, 'in due la stessa persona beve una volta sola');
});
cell(54, 'chi sta a destra beve e sceglie', () => {
  let s = landOn(4, 54); assert.equal(s.ph.by, D); assert.ok(!s.ph.from.includes(D));
  s = send(s, D, 'pick', { ids: [B] }); assert.deepEqual(drinkers(s), { [D]: 1, [B]: 1 });
  assert.deepEqual(drinkers(landOn(2, 54)), { [A]: 1, [B]: 1 });
});
cell(56, 'bevi, torni alla 11 ed esegui', () => {
  let s = landOn(4, 56); assert.deepEqual(drinkers(s), { [A]: 1 });
  s = drinkUp(s); assert.equal(pos(s, A), 11); assert.deepEqual(drinkers(s), { [B]: 1 });
});
cell(62, 'indietro col dado, poi esegui', () => {
  for (let k = 1; k <= 6; k++) {
    const s = send(force(landOn(3, 62), k), A, 'roll');
    assert.equal(pos(s, A), 62 - k); assert.equal(s.fx.filter(f => f.k === 'walk').at(-1).t, 62 - k);
    if (k !== 4) assert.equal(s.ph.c, 62 - k); else turnOf(s, B);
  }
});
cell(64, 'sacrificio: tu ×3, gli altri ×5', () => {
  const s = landOn(3, 64);
  assert.deepEqual(drinkers(send(s, A, 'choose', { i: 0 })), { [A]: 3, [B]: 5, [C]: 5 });
  turnOf(send(s, A, 'choose', { i: 1 }), B);
});
cell(65, 'tutti indietro di 1, poi pausa saltabile', () => {
  let s = landOn(5, 65, { pos: { [B]: 7, [C]: 0, [D]: 1, [E]: 66 } });
  // A sulla 64: scelta
  assert.equal(pos(s, A), 64); assert.equal(s.ph.k, 'opt'); assert.equal(s.ph.a, A);
  s = send(s, A, 'choose', { i: 1 });
  // B sulla 6: beve lui, non A
  assert.equal(pos(s, B), 6); assert.deepEqual(drinkers(s), { [B]: 1 }); assert.equal(s.ph.a, B); assert.equal(s.turn, A);
  s = send(s, B, 'ok');
  // C resta a START, D finisce a START, E arriva sulla 65 che non si ripete
  assert.equal(pos(s, C), 0); assert.equal(pos(s, D), 0); assert.equal(pos(s, E), 65); assert.equal(lastNote(s).m, 'gia');
  assert.equal(s.ph.k, 'pause'); assert.equal(s.ph.until, NOW + PAUSE_MS);
  assert.equal(tick(s, { now: NOW + PAUSE_MS - 1 }).changed, false);
  const t = tick(s, { now: NOW + PAUSE_MS }); assert.ok(t.changed); turnOf(t.state, B);
  send(s, C, 'next', {}, { code: 'no' });
  turnOf(send(s, A, 'next'), B);
});
cell(67, 'di fronte a te ×2', () => {
  assert.deepEqual(drinkers(landOn(4, 67)), { [C]: 2 }); assert.deepEqual(drinkers(landOn(5, 67)), { [C]: 2, [D]: 2 });
});
cell(69, 'bacio: basta un no, senza dire di chi', () => {
  let s = landOn(4, 69); s = send(s, A, 'pick', { ids: [B, D] }); assert.equal(s.ph.k, 'kiss');
  send(s, C, 'kiss', { yes: true }, { code: 'no' });
  const step = s.step;
  let t = send(s, B, 'kiss', { yes: true }); assert.equal(t.ph.k, 'kiss');
  t = send(t, D, 'kiss', { yes: true }, { st: step }); turnOf(t, B); assert.equal(lastNote(t).m, 'bacio');
  for (const no of [B, D]) {
    const other = no === B ? D : B;
    let u = send(s, no, 'kiss', { yes: false }); assert.equal(u.ph.k, 'kiss', 'si aspetta comunque la seconda risposta');
    u = send(u, other, 'kiss', { yes: true }, { st: step });
    assert.deepEqual(drinkers(u), { [B]: 3, [D]: 3 });
  }
  s = landOn(2, 69); assert.equal(s.ph.k, 'kiss'); assert.deepEqual([...s.ph.who].sort(), [A, B]);
});
cell(71, 'vittoria, anche superando la meta', () => {
  for (const extra of [0, 1, 2]) {
    let s = started(3, { seed: 'v' + extra }); s = JSON.parse(JSON.stringify(s));
    let i = 0; while (nextDie(s) <= extra) s.seed = 'v' + (i++) + '.1';
    playerOf(s, A).pos = 71 - nextDie(s) + extra;
    s = send(s, A, 'roll'); assert.equal(s.phase, 'end'); assert.equal(s.win, A); assert.equal(pos(s, A), 71);
  }
});
test('tiro esatto: chi supera rimbalza ed esegue la casella', () => {
  let s = started(3, { exact: true }); s = JSON.parse(JSON.stringify(s));
  let i = 0; while (nextDie(s) !== 4) s.seed = 'e' + (i++) + '.1';
  playerOf(s, A).pos = 69; s = send(s, A, 'roll');           // 73 -> 69
  assert.equal(pos(s, A), 69); assert.equal(s.phase, 'play'); assert.equal(s.ph.c, 69);
  assert.deepEqual(s.fx.filter(f => f.k === 'walk').slice(-2).map(f => [f.f, f.t]), [[69, 71], [71, 69]]);
});
test('ogni casella da 1 a 71 ha almeno una prova', () => {
  for (let i = 1; i <= 71; i++) assert.ok(done.has(i), 'manca la prova della ' + i);
});

test('destra e sinistra seguono i tocchi dei telefoni, non l’ordine di arrivo', () => {
  const order = [A, D, B, C];                                 // A, alla sua sinistra D, poi B, poi C
  const opt = { order };
  let s = started(4, opt);
  assert.equal(leftOf(s, A), D); assert.equal(rightOf(s, A), C); assert.equal(leftOf(s, C), A);
  assert.deepEqual(drinkers(landOn(4, 11, opt)), { [D]: 1 });
  assert.equal(landOn(4, 44, opt).ph.by, D);
  assert.deepEqual(drinkers(landOn(4, 51, opt)), { [D]: 1, [B]: 1 });
  assert.deepEqual(drinkers(landOn(4, 53, opt)), { [C]: 1, [D]: 1 });
  assert.equal(landOn(4, 54, opt).ph.by, C);
  // con due giocatori la stessa persona e' a destra e a sinistra
  s = started(2); assert.equal(leftOf(s, A), B); assert.equal(rightOf(s, A), B);
  for (const c of [11, 51, 53]) assert.deepEqual(drinkers(landOn(2, c)), { [B]: 1 }, 'casella ' + c);
  for (const c of [44, 54]) assert.deepEqual(drinkers(landOn(2, c)), { [A]: 1, [B]: 1 }, 'casella ' + c);
});
test('i turni seguono l’ordine dei posti', () => {
  let s = started(4, { order: [A, C, D, B] });
  const seen = [];
  for (let k = 0; k < 8; k++) {
    seen.push(s.turn); s = JSON.parse(JSON.stringify(s)); playerOf(s, s.turn).pos = 8 - nextDie(s); s = send(s, s.turn, 'roll');
    if (seen.length === 4) for (const p of s.players) p.pos = 0;
  }
  assert.deepEqual(seen, [A, C, D, B, A, C, D, B]);
});
test('chi manca lascia la bevuta in sospeso e la ritrova', () => {
  let s = landOn(4, 1);
  s = send(s, A, 'ok'); s = send(s, B, 'ok');
  assert.equal(playerOf(s, B).sips, 1, 'il passo non esiste piu: ogni conferma conta');
  assert.deepEqual(awaited(s).sort(), [C, D]);
  send(s, C, 'next', {}, { code: 'no' });
  const old = s.step;
  s = send(s, A, 'next'); turnOf(s, B);
  assert.deepEqual(s.extra.map(x => [x.p, x.n, x.w]), [[C, 1, 'attesa'], [D, 1, 'attesa']]);
  s = send(s, C, 'ok', {}, { st: old });                       // tocco partito prima del "Prosegui"
  assert.equal(playerOf(s, C).sips, 1); assert.equal(s.extra.length, 1);
  s = send(s, D, 'okx', { id: s.extra[0].id }); assert.equal(playerOf(s, D).sips, 1); assert.equal(s.extra.length, 0);
});

test('chi e di turno abbandona durante il terremoto: gli altri lo finiscono e la pausa resta', () => {
  let s = landOn(4, 65, { pos: { [B]: 9, [C]: 9, [D]: 9 } });
  assert.equal(s.turn, A);
  s = send(s, A, 'leave');
  const seen = new Set();
  for (let k = 0; k < 30 && s.ph.k !== 'pause'; k++) { seen.add(s.ph.a); s = send(s, B, 'next'); }
  assert.equal(s.ph.k, 'pause', 'la pausa c’e ancora');
  for (const id of [B, C, D]) assert.equal(playerOf(s, id).pos, 8, 'tutti indietro di uno');
  s = send(s, B, 'next'); turnOf(s, B);
});
