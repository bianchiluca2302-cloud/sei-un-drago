// Prove nate dalle revisioni automatiche del codice.
import test from 'node:test';
import { IDS, NOW, cid, pid, vault, send, lobby, started, landOn, playerOf, apply, tick, assert } from './helpers.mjs';
import { validState, validCmd, isId } from '../../js/engine/validate.js';
import { takeover, MAX_CLAIMS } from '../../js/engine/engine.js';
import { cleanName, sameName, limitName } from '../../js/engine/names.js';
import { rid } from '../../js/net/crypto.js';

const [A, B, C, D] = IDS;
const on = (...ids) => new Set(ids);
const copy = s => JSON.parse(JSON.stringify(s));

test('chiavi ereditate: "constructor" e "__proto__" non mandano in errore l’arbitro', () => {
  const s = started(3);
  for (const p of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
    assert.ok(!isId(p)); assert.ok(!validCmd({ p, id: cid(), k: 'roll' }));
    for (const k of ['roll', 'join', 'claim', 'constructor', '__proto__']) {
      let failed = null;
      const r = apply(s, { id: cid(), p, k, a: { name: 'Zoe', after: A, target: B } }, { now: NOW, online: on(A), onError: e => { failed = e; } });
      assert.equal(failed, null, `${k} da ${p}`); assert.notEqual(r.code, 'error');
    }
  }
  assert.ok(isId(rid('p')) && isId(rid('s')) && isId(rid('c')));
  for (const bad of ['', 'p', 'pAAAAAAAA', 'pAAAAAAAAAA', 'xAAAAAAAAA', 'pAAAA-AAAA', 'pAAAAAAAA0', null, 7, {}]) assert.ok(!isId(bad));
  for (const cmd of [null, undefined, {}, { p: A }, { p: 1, id: 2, k: 3 }]) assert.equal(apply(s, cmd, {}).code, 'no');
});

test('lo stato ricevuto e controllato in ogni parte che il motore usa', () => {
  const base = { drink: landOn(4, 1), pick: landOn(4, 12), ask: landOn(4, 26), all: landOn(4, 42), opt: landOn(4, 29), quake: landOn(4, 65, { pos: { [B]: 7, [C]: 20, [D]: 30 } }) };
  for (const k of Object.keys(base)) assert.ok(validState(base[k]), k);
  const bad = (k, fn, why) => { const s = copy(base[k]); fn(s); assert.ok(!validState(s), why); };
  bad('drink', s => { s.ph.c = 8; }, 'una casella libera non fa bere');
  bad('pick', s => { s.ph.c = 1; }, 'alla 1 non si sceglie');
  bad('ask', s => { s.ph.c = 71; }, 'la 71 non e una domanda');
  bad('drink', s => { s.ph.k = 'constructor'; }, 'fase inventata');
  bad('drink', s => { s.ph.d[A] = 1.5; }, 'sorsi non interi'); bad('drink', s => { s.ph.d[A] = -3; }, 'sorsi negativi');
  bad('drink', s => { s.ph.d[A] = '2'; }, 'sorsi come testo'); bad('drink', s => { s.ph.d = {}; }, 'nessuno beve');
  bad('drink', s => { s.ph.ok[A] = 7; }, 'conferma strana'); bad('drink', s => { s.ph.ok = null; }, 'conferme assenti');
  bad('ask', s => { s.ph.r[A] = 9; }, 'risposta strana'); bad('all', s => { s.ph.r[A] = 7; }, 'dado da sette');
  bad('pick', s => { s.ph.max = 9; }, 'piu scelte che persone'); bad('pick', s => { s.ph.from = [A, A]; }, 'candidati doppi');
  bad('quake', s => { s.q[0] = ['fly', B, 99]; }, 'destinazione fuori dal tabellone'); bad('quake', s => { s.q[0] = ['fly', B]; }, 'manca la destinazione');
  bad('quake', s => { s.q[0] = ['back', 'nessuno']; }, 'compito per chi non c’e'); bad('quake', s => { s.q[0] = ['constructor', B]; }, 'compito inventato');
  bad('quake', s => { s.q[0] = ['back', B, 1, 2]; }, 'argomenti di troppo'); bad('quake', s => { s.q = Array(200).fill(['back', B]); }, 'coda infinita');
  bad('drink', s => { s.acks[A] = 'x'; }, 'ricevute'); bad('drink', s => { s.acks[A] = [[1, 2]]; }, 'ricevuta mal fatta');
  bad('drink', s => { s.acks[A] = Array(50).fill([cid(), 'ok']); }, 'troppe ricevute');
  bad('drink', s => { s.extra = Array(100).fill({ id: 'x', p: A, n: 1, w: 'attesa' }); }, 'troppe bevute in sospeso');
  bad('drink', s => { s.extra = [{ id: 'x', p: A, n: 0.5, w: 'attesa' }]; }, 'sospeso non intero');
  bad('drink', s => { s.claims = [{ id: cid(), by: pid('T'), target: B, at: 'ieri', ok: null }]; }, 'ora della richiesta');
  bad('drink', s => { s.claims = [{ id: cid(), by: pid('T'), target: B, at: NOW, ok: 'si' }]; }, 'esito della richiesta');
  bad('drink', s => { s.fx.push({ i: 5, k: 'walk', p: A, f: 0, t: 500 }); }, 'movimento fuori dal tabellone');
  bad('drink', s => { s.players[0].skip = 0.5; }, 'turni saltati non interi'); bad('drink', s => { s.opt = {}; }, 'opzioni assenti');
  bad('drink', s => { delete s.fxn; }, 'contatore assente'); bad('drink', s => { s.ph = null; }, 'partita senza fase');
});

test('un errore imprevisto scarta il comando e lascia lo stato intatto', () => {
  const s = copy(landOn(4, 12)); s.ph.c = 999; // stato rotto che il controllo non farebbe passare
  const before = JSON.stringify(s); let seen = null;
  const r = apply(s, { id: cid(), p: A, k: 'pick', a: { ids: [B] }, st: s.step, n: playerOf(s, A).n + 1 }, { now: NOW, onError: e => { seen = e; } });
  assert.equal(r.code, 'error'); assert.equal(r.changed, false); assert.equal(r.state, s); assert.ok(seen); assert.equal(JSON.stringify(s), before);
  const t = copy(started(2)); t.ph = { k: 'pause', c: 65, a: A, until: 1 }; t.q = [['boh', A]]; seen = null;
  const u = tick(t, { now: NOW, onError: e => { seen = e; } }); assert.equal(u.changed, false); assert.ok(seen);
});

test('nomi: i caratteri invisibili non creano sosia', () => {
  for (const x of ['Mar\u200bco', 'Mar\u200dco', 'Marco\ufe0f', '\u2060Marco', 'Mar\u00adco', 'Marco\u{e0041}', 'Mar\u3164co', 'Marco\u200d', 'Ma\ufe0erco']) {
    assert.equal(cleanName(x), 'Marco', JSON.stringify(x)); assert.ok(sameName(x, 'marco'));
  }
  assert.ok(sameName('❤️', '❤')); assert.ok(sameName('Ｍarco', 'Marco'));
  for (const e of ['👨‍👩‍👧', '❤️‍🔥', '👍🏽', '🏳️‍🌈', '🇮🇹', '🍺']) assert.equal(cleanName(e + ' Ugo'), e + ' Ugo', 'le emoji restano intere');
  assert.equal(limitName('\u200d\ufe0f'), ''); assert.equal(cleanName('\u2800\u2800'), '');
  const s = lobby(2); send(s, C, 'join', { name: 'Bru\u200dno' }, { code: 'name' });
});

test('ripresa del posto: niente id riusati, niente espulsioni, conferma proprio quella vista', () => {
  const here = on(A); let s = started(4); const T = pid('T'), U = pid('U');
  const id = cid(); const opt = { online: here };
  s = send(s, T, 'claim', { target: B }, { ...opt, id });
  assert.equal(apply(s, { id, p: T, k: 'claim', a: { target: B } }, { now: NOW, online: here }).code, 'dup');
  assert.equal(apply(s, { id, p: U, k: 'claim', a: { target: C } }, { now: NOW, online: here }).code, 'no');
  // chi e' stato tolto dalla partita non puo' chiedere un posto
  let k = send(send(s, pid('K'), 'join', { name: 'Kim', after: A }, opt), A, 'kick', { p: pid('K') }, opt);
  send(k, pid('K'), 'claim', { target: C }, { ...opt, code: 'gone' });
  // lista piena: la nuova aspetta, quelle in attesa restano tutte
  let full = s; for (const ch of 'QRSVW') full = send(full, pid(ch), 'claim', { target: C }, opt);
  assert.equal(full.claims.length, MAX_CLAIMS); send(full, pid('X'), 'claim', { target: D }, { ...opt, code: 'busy' });
  assert.ok(full.claims.some(c => c.id === id));
  // la conferma deve combaciare in tutto con la richiesta a schermo
  send(s, A, 'claimRes', { id, yes: true }, { ...opt, code: 'stale' });
  send(s, A, 'claimRes', { id, by: U, target: B, yes: true }, { ...opt, code: 'stale' });
  send(s, A, 'claimRes', { id, by: T, target: C, yes: true }, { ...opt, code: 'stale' });
  const two = send(s, U, 'claim', { target: B }, opt);
  const ok = send(two, A, 'claimRes', { id, by: T, target: B, yes: true }, opt);
  assert.deepEqual(ok.claims.map(c => [c.by, c.ok]), [[T, 1], [U, 0]], 'un posto va a un telefono solo');
});

test('bacio: finche manca una risposta lo stato pubblicato non dice nulla', () => {
  const s = send(landOn(4, 69), A, 'pick', { ids: [B, D] }); const step = s.step;
  const yes = send(s, B, 'kiss', { yes: true }), no = send(s, B, 'kiss', { yes: false });
  const strip = x => JSON.stringify({ ...x, acks: 0 });
  assert.equal(strip(yes), strip(no), 'un si e un no producono lo stesso stato'); assert.deepEqual(no.ph.r, [B]); assert.equal(no.ph.no, undefined);
  // esito unico per tutti e due, qualunque sia l'ordine e chi rifiuta
  const outs = [[B, false, D, true], [B, true, D, false], [D, false, B, true], [B, false, D, false]].map(([p, x, q, y]) => {
    const v = {}; const t = send(s, p, 'kiss', { yes: x }, { vault: v }); return send(t, q, 'kiss', { yes: y }, { vault: v, st: step });
  });
  for (const o of outs) { assert.deepEqual(o.ph, outs[0].ph); assert.deepEqual(o.fx, outs[0].fx); assert.deepEqual(o.ph.d, { [B]: 3, [D]: 3 }); }
});

test('bacio: se cambia l’arbitro a meta, le risposte si richiedono', () => {
  const s = send(landOn(4, 69), A, 'pick', { ids: [B, D] });
  const half = send(s, B, 'kiss', { yes: false }, { vault: {} });
  const next = takeover(half); assert.deepEqual(next.ph.r, []); assert.notEqual(next.step, half.step); assert.ok(validState(next));
  const v = {}; let t = send(next, D, 'kiss', { yes: true }, { vault: v }); assert.equal(t.ph.k, 'kiss');
  t = send(t, B, 'kiss', { yes: true }, { vault: v }); assert.equal(t.fx.filter(f => f.k === 'note').at(-1).m, 'bacio');
  const calm = started(3); assert.deepEqual(takeover(calm), calm); assert.ok(vault);
  // "Prosegui" con una risposta mancante vale come un no, senza dire di chi
  const forced = send(send(s, B, 'kiss', { yes: true }), A, 'next'); assert.deepEqual(forced.ph.d, { [B]: 3, [D]: 3 });
  assert.equal(playerOf(forced, B).sips, 0);
});

test('comando ripetuto: rifiutato in ogni fase anche quando la sua ricevuta non c’e piu', () => {
  const raw = (s, p, k, a = {}, x = {}) => ({ id: cid(), p, k, a, n: playerOf(s, p).n + 1, ...x });
  const run = (s, c) => { const r = apply(s, c, { now: NOW, vault }); assert.equal(r.code, 'ok', c.k); return r.state; };
  const forget = s => { const t = copy(s); t.acks = {}; return t; }; // ricevute ormai uscite dalla lista
  const replay = (s, c) => { const r = apply(forget(s), c, { now: NOW, vault }); assert.equal(r.code, 'old', c.k); assert.equal(r.changed, false); };
  let s = lobby(3); const old = [];
  const go = (p, k, a, x) => { const c = raw(s, p, k, a, x); s = run(s, c); old.push(c); };
  go(B, 'pawn', { w: 'gatto' }); go(B, 'rename', { name: 'Beppe' }); go(A, 'opt', { exact: true }); go(B, 'pawn', { w: 'uovo' }); go(B, 'rename', { name: 'Bruna' });
  for (const c of old) replay(s, c);
  go(A, 'seats'); go(A, 'tap', {}, { st: s.step }); go(A, 'seatUndo'); go(A, 'tap', {}, { st: s.step }); go(A, 'seatReset'); go(A, 'tap', {}, { st: s.step });
  go(B, 'tap', {}, { st: s.step }); go(A, 'seatSkip', { p: C });
  for (const c of old) replay(s, c);
  go(A, 'seatOk'); s = copy(s); playerOf(s, A).bath = 1; go(A, 'bath'); go(A, 'okx', { id: s.extra[0].id }); go(A, 'roll', {}, { st: s.step });
  for (const c of old) replay(s, c);
  assert.equal(playerOf(s, B).pawn, 'uovo'); assert.equal(playerOf(s, B).name, 'Bruna'); assert.equal(s.extra.length, 0);
  // un numero saltato aspetta, non si perde; il conto resta anche con la rivincita e il cambio di arbitro
  assert.equal(apply(s, raw(s, B, 'leave', {}, { n: playerOf(s, B).n + 2 }), { now: NOW }).code, 'early');
  assert.equal(playerOf(takeover(s), A).n, playerOf(s, A).n);
  const end = copy(s); Object.assign(end, { phase: 'end', ph: null, win: A, q: [], extra: [] }); const again = run(end, raw(end, A, 'rematch')); assert.equal(playerOf(again, A).n, playerOf(end, A).n + 1);
});
