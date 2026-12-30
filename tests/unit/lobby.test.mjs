import test from 'node:test';
import { IDS, NAMES, NOW, cid, pid, vault, send, lobby, started, landOn, playerOf, apply, tick, assert } from './helpers.mjs';
import { PAWNS, MAX_PLAYERS, managerOf, seatOrder, seatsDone, CLAIM_MS } from '../../js/engine/engine.js';
import { cleanName, limitName, graphemes, NAME_MAX } from '../../js/engine/names.js';
import { validState, validCmd, isCode } from '../../js/engine/validate.js';

const [A, B, C, D, E] = IDS;
const on = (...ids) => new Set(ids);
const NEW = pid('N'), TMP = pid('T');

test('nomi: obbligatori, puliti, massimo 12 caratteri visibili', () => {
  assert.equal(cleanName('  Nicolò   De  '), 'Nicolò De');
  assert.equal(cleanName('   '), ''); assert.equal(cleanName('\u200b\u202e'), ''); assert.equal(cleanName(null), '');
  assert.equal(graphemes(cleanName('Massimiliano Rossi')).length, NAME_MAX);
  assert.equal(cleanName('👨‍👩‍👧‍👦Fam'), '👨‍👩‍👧‍👦Fam');
  assert.ok(graphemes(cleanName('🐉'.repeat(30))).length <= NAME_MAX);
  assert.equal(cleanName('<b>x</b>'), '<b>x</b>', 'resta testo: a schermo va solo come testo');
  assert.equal(limitName('Anna '), 'Anna ', 'mentre si scrive lo spazio finale resta');
  for (const n of ['È', 'Zoë', 'Łukasz', '李', 'Ω', '🍺']) assert.equal(cleanName(n), n);
  assert.equal(cleanName(cleanName('a\u0301\u0301\u0301\u0301b')), cleanName('a\u0301\u0301\u0301\u0301b'));
});
test('nome gia preso: rifiutato, mai cambiato da solo', () => {
  let s = lobby(2);
  s = send(s, C, 'join', { name: ' bruno ' }, { code: 'name' });
  assert.equal(s.players.length, 2);
  s = send(s, C, 'join', { name: '  ' }, { code: 'noname' });
  s = send(s, C, 'join', { name: 'Carla' });
  s = send(s, C, 'rename', { name: 'ANNA' }, { code: 'name' }); assert.equal(playerOf(s, C).name, 'Carla');
  s = send(s, C, 'rename', { name: 'Carlotta' }); assert.equal(playerOf(s, C).name, 'Carlotta');
  s = send(s, C, 'rename', { name: 'carlotta' }); assert.equal(playerOf(s, C).name, 'carlotta', 'il proprio nome si puo ritoccare');
});
test('stanza piena a 12', () => {
  const s = lobby(MAX_PLAYERS);
  assert.equal(s.players.length, 12);
  send(s, pid('Z'), 'join', { name: 'Zoe' }, { code: 'full' });
});
test('pedine uniche: due sulla stessa, vince la prima arrivata', () => {
  let s = lobby(3);
  s = send(s, B, 'pawn', { w: 'gatto' });
  s = send(s, C, 'pawn', { w: 'gatto' }, { code: 'taken' }); assert.equal(playerOf(s, C).pawn, null);
  assert.deepEqual(s.acks[C].at(-1)[1], 'taken');
  s = send(s, B, 'pawn', { w: 'razzo' }); s = send(s, C, 'pawn', { w: 'gatto' });
  assert.equal(playerOf(s, B).pawn, 'razzo'); assert.equal(playerOf(s, C).pawn, 'gatto');
  send(s, A, 'pawn', { w: 'drago' }, { code: 'no' });
  s = send(s, A, 'seats');
  assert.equal(new Set(s.players.map(p => p.pawn)).size, 3); assert.ok(playerOf(s, A).pawn, 'chi non sceglie riceve una pedina libera');
  send(s, A, 'pawn', { w: 'uovo' }, { code: 'no' });
  assert.ok(PAWNS.length >= 12); assert.equal(new Set(PAWNS).size, PAWNS.length);
  const full = send(lobby(12), A, 'seats'); assert.equal(new Set(full.players.map(p => p.pawn)).size, 12);
});
test('comandi da capotavola: solo chi ha creato la stanza, o un sostituto se manca', () => {
  let s = lobby(3);
  send(s, B, 'opt', { exact: true }, { code: 'no' }); send(s, B, 'seats', {}, { code: 'no' }); send(s, B, 'kick', { p: C }, { code: 'no' });
  s = JSON.parse(JSON.stringify(s)); s.host = B;
  assert.equal(managerOf(s, on(A, B, C)), A); assert.equal(managerOf(s, on(B, C)), B); assert.equal(managerOf(s, on(C)), C);
  s = send(s, B, 'opt', { exact: true }, { online: on(B, C) }); assert.equal(s.opt.exact, true);
  send(s, A, 'kick', { p: A }, { code: 'no' });
  s = send(s, A, 'kick', { p: C }); assert.equal(s.players.length, 2);
  send(s, C, 'join', { name: 'Carla' }, { code: 'gone' });
  s = send(s, A, 'leave'); assert.equal(s.owner, B);
  send(s, B, 'seats', {}, { code: 'few' });
});

test('giro dei posti: ordine dei tocchi = posti = turni', () => {
  let s = lobby(4); s = send(s, A, 'seats'); assert.equal(s.phase, 'seats');
  send(s, B, 'tap', {}, { code: 'wait' });                      // comincia il capotavola
  s = send(s, A, 'tap'); s = send(s, A, 'tap'); assert.deepEqual(seatOrder(s), [A]);
  // C e B toccano insieme: vale il primo, l'altro deve ritoccare
  const seen = s.step;
  s = send(s, C, 'tap', {}, { st: seen });
  s = send(s, B, 'tap', {}, { st: seen, code: 'late' }); assert.deepEqual(seatOrder(s), [A, C]); assert.equal(s.acks[B].at(-1)[1], 'late');
  s = send(s, B, 'tap'); assert.deepEqual(seatOrder(s), [A, C, B]);
  send(s, B, 'seatUndo', {}, { code: 'no' });
  s = send(s, A, 'seatUndo'); assert.deepEqual(seatOrder(s), [A, C]);
  send(s, A, 'seatOk', {}, { code: 'stale' });
  s = send(s, D, 'tap'); s = send(s, B, 'tap'); assert.ok(seatsDone(s));
  s = send(s, A, 'seatOk'); assert.deepEqual(s.players.map(p => p.id), [A, C, D, B]); assert.equal(s.turn, A);
});
test('giro dei posti: ricomincia, salta gli assenti in fondo, chi torna riprende posto', () => {
  let s = send(lobby(4), A, 'seats');
  s = send(s, A, 'tap'); s = send(s, A, 'seatSkip', { p: B }); s = send(s, C, 'tap'); s = send(s, D, 'tap');
  assert.ok(seatsDone(s)); assert.deepEqual(seatOrder(s), [A, C, D, B]);
  let t = send(s, A, 'seatReset'); assert.deepEqual(seatOrder(t), []); assert.equal(t.phase, 'seats');
  t = send(t, A, 'tap'); t = send(t, A, 'seatSkip', { p: B }); t = send(t, B, 'tap'); assert.deepEqual(seatOrder(t), [A, B]); assert.equal(t.seats.acts.length, 2);
  t = send(t, NEW, 'join', { name: 'Nuovo' }); assert.ok(playerOf(t, NEW).pawn); assert.ok(!seatsDone(t));
  t = send(t, D, 'leave'); t = send(t, C, 'tap'); assert.ok(!seatsDone(t)); t = send(t, NEW, 'tap'); assert.ok(seatsDone(t));
  t = send(t, A, 'lobby'); assert.equal(t.phase, 'lobby');
  // il capotavola salta D mentre B sta toccando: il nome sullo schermo di B non e' cambiato, il suo tocco vale
  let u = send(send(lobby(4), A, 'seats'), A, 'tap'); const seen = u.step; u = send(u, A, 'seatSkip', { p: D }); u = send(u, B, 'tap', {}, { st: seen }); assert.deepEqual(seatOrder(u), [A, B, D]);
});
test('arrivo a partita iniziata: si siede accanto a chi dice, parte da START', () => {
  let s = started(3);
  send(s, D, 'join', { name: 'Dario' }, { code: 'where' });
  s = send(s, D, 'join', { name: 'Dario', after: B, w: 'cactus' });
  assert.deepEqual(s.players.map(p => p.id), [A, B, D, C]); assert.equal(playerOf(s, D).pos, 0); assert.equal(playerOf(s, D).pawn, 'cactus');
  assert.equal(s.turn, A);
});
test('rivincita: posti mantenuti oppure da rifare', () => {
  let s = started(3, { order: [A, C, B] }); s = JSON.parse(JSON.stringify(s));
  playerOf(s, A).pos = 70; playerOf(s, A).sips = 9; playerOf(s, B).bath = 1; s = send(s, A, 'roll'); assert.equal(s.phase, 'end');
  send(s, B, 'rematch', {}, { code: 'no' });
  const t = send(s, A, 'rematch'); assert.deepEqual(t.players.map(p => p.id), [A, C, B]); assert.equal(t.phase, 'play');
  assert.ok(t.players.every(p => p.pos === 0 && p.sips === 0 && !p.bath)); assert.notEqual(t.seed, s.seed); assert.equal(t.game, 2);
  const u = send(s, A, 'seats'); assert.equal(u.phase, 'seats');
});
test('riprendere il posto da un altro telefono: conferma il capotavola', () => {
  let s = started(3); const here = on(A, C);
  send(s, TMP, 'claim', { target: C }, { online: here, code: 'online' });
  const id = cid();
  s = send(s, TMP, 'claim', { target: B }, { online: here, id }); assert.equal(s.claims.length, 1);
  s = send(s, TMP, 'claim', { target: B }, { online: here }); assert.equal(s.claims.length, 1, 'una richiesta per telefono');
  const c = s.claims[0]; const seen = { id: c.id, by: c.by, target: c.target, yes: true };
  send(s, C, 'claimRes', seen, { online: here, code: 'no' });
  s = send(s, A, 'claimRes', seen, { online: here }); assert.equal(s.claims[0].ok, 1);
  assert.equal(tick(s, { now: NOW + 1, online: here }).changed, false);
  assert.equal(tick(s, { now: NOW + 1, online: on(A, B, C) }).state.claims.length, 0);
  assert.equal(tick(s, { now: NOW + CLAIM_MS, online: here }).state.claims.length, 0);
});
test('esce chi e di turno, chi deve scegliere, chi deve bere: la partita prosegue', () => {
  let s = started(4); s = send(s, A, 'leave'); assert.equal(s.turn, B); assert.equal(s.ph.k, 'roll'); assert.equal(s.owner, B);
  s = send(landOn(4, 44), B, 'leave'); assert.equal(s.ph.k, 'roll'); assert.equal(s.turn, C);
  s = landOn(3, 1); s = send(s, A, 'ok'); s = send(s, B, 'ok'); s = send(s, C, 'leave'); assert.equal(s.ph.k, 'roll'); assert.equal(s.turn, B);
  s = landOn(4, 32); s = send(s, D, 'leave'); assert.ok(!s.ph.from.includes(D));
  s = landOn(4, 65, { pos: { [B]: 13, [C]: 20, [D]: 30 } }); s = send(s, C, 'leave'); s = send(s, D, 'leave'); assert.ok(!JSON.stringify(s.q).includes(C));
  s = send(started(2), B, 'leave'); assert.equal(s.phase, 'lobby');
  s = send(landOn(5, 69), A, 'pick', { ids: [B, C] }); s = send(s, C, 'leave'); assert.equal(s.ph.k, 'roll');
  s = landOn(3, 42); const st = s.step; s = send(s, A, 'roll', {}, { st }); s = send(s, B, 'roll', {}, { st }); s = send(s, C, 'leave'); assert.notEqual(s.ph.k, 'all');
});
test('giocatore di turno sparito: gli altri lo saltano, altrimenti solo il capotavola', () => {
  const s = started(3); const t = send(s, A, 'roll', {}, { code: null });
  let u = JSON.parse(JSON.stringify(s)); u.host = B;
  send(u, C, 'next', {}, { online: on(A, B, C), code: 'no' });
  u = send(u, C, 'next', {}, { online: on(B, C) }); assert.equal(u.turn, B); assert.ok(u.fx.some(f => f.k === 'out' && f.p === A));
  u = send(s, A, 'next', {}, { online: on(A, B, C) }); assert.equal(u.turn, B);
  assert.ok(t);
});
test('validazione: gli stati alterati vengono scartati', () => {
  const good = landOn(4, 1); assert.ok(validState(good));
  const bad = fn => { const s = JSON.parse(JSON.stringify(good)); fn(s); return validState(s); };
  assert.ok(!bad(s => { s.players[0].pos = 99; })); assert.ok(!bad(s => { s.players[0].name = '\u202eciao'; }));
  assert.ok(!bad(s => { s.players[0].name = 'x'.repeat(200); })); assert.ok(!bad(s => { s.players[1].id = s.players[0].id; }));
  assert.ok(!bad(s => { s.players[1].pawn = s.players[0].pawn; })); assert.ok(!bad(s => { s.ph.d.qualcuno = 1; }));
  assert.ok(!bad(s => { s.phase = 'boh'; })); assert.ok(!bad(s => { s.q = [['rm', A]]; })); assert.ok(!bad(s => { s.code = '../..'; }));
  assert.ok(!bad(s => { s.turn = 'nessuno'; })); assert.ok(!validState(null)); assert.ok(!validState([])); assert.ok(!validState('x'));
  assert.ok(validCmd({ p: A, id: cid(), k: 'roll', st: 3 })); assert.ok(!validCmd({ p: A, id: cid(), k: 'roll', a: { x: 'y'.repeat(5000) } }));
  assert.ok(isCode('CDFGHJ')); assert.ok(!isCode('cdfghj')); assert.ok(!isCode('CDFGH0'));
  assert.equal(apply(good, { p: A, id: cid(), k: '__proto__', n: 1 }).code, 'no');
  assert.equal(apply(good, { p: A, id: cid(), k: 'constructor', n: 1 }).code, 'no');
});

test('chi guida il tavolo riordina i posti dopo il giro', () => {
  let s = send(lobby(4), A, 'seats'); send(s, A, 'seatSort', { o: [D, C, B, A] }, { code: 'stale' });
  s = send(s, A, 'tap'); s = send(s, A, 'seatSkip', { p: B }); s = send(s, C, 'tap'); s = send(s, D, 'tap'); assert.ok(seatsDone(s));
  send(s, B, 'seatSort', { o: [D, C, B, A] }, { code: 'no' });
  for (const o of [[A, B], [A, A, B, C], [A, B, C, 'zzzzzzzz'], 'x', undefined]) send(s, A, 'seatSort', { o }, { code: 'stale' });
  s = send(s, A, 'seatSort', { o: [B, D, A, C] }); assert.deepEqual(seatOrder(s), [B, D, A, C]); assert.ok(seatsDone(s));
  s = send(s, A, 'seatOk'); assert.deepEqual(s.players.map(p => p.id), [B, D, A, C]); assert.equal(s.turn, B);
});
