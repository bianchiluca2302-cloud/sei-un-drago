import assert from 'node:assert/strict';
import { newRoom, apply, die, playerOf, tick, awaited } from '../../js/engine/engine.js';
import { validState } from '../../js/engine/validate.js';

export const NOW = 1.8e12;
export const pid = ch => 'p' + ch.repeat(9);
export const IDS = [...'ABCDEFGHJKLM'].map(pid);
export const NAMES = ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena', 'Fabio', 'Giada', 'Hassan', 'Ivo', 'Lara', 'Marco', 'Nina'];
let n = 0;
const DIGITS = 'ABCDEFGHJK';
export const cid = () => 'c' + String(++n).padStart(9, '0').replace(/\d/g, d => DIGITS[d]);
/** Memoria privata dell'arbitro, condivisa da tutta la prova come farebbe un telefono solo. */
export const vault = {};

/** Invia un comando e pretende un esito preciso; controlla sempre che lo stato resti valido. */
export function send(s, p, k, a = {}, opts = {}) {
  const cmd = { id: opts.id || cid(), p, k, a, n: opts.n ?? (playerOf(s, p)?.n ?? 0) + 1 };
  if (!opts.noStep) cmd.st = opts.st ?? s.step;
  const before = JSON.stringify(s);
  const r = apply(s, cmd, { now: opts.now ?? NOW, online: opts.online ?? null, vault: opts.vault || vault, onError: err => { throw err; } });
  assert.equal(JSON.stringify(s), before, 'apply non deve modificare lo stato ricevuto');
  if (opts.code !== null) assert.equal(r.code, opts.code || 'ok', `${k} di ${p}`);
  assert.ok(validState(r.state), 'stato non valido dopo ' + k);
  return r.state;
}

export function lobby(count, { seed = 'seme', sex = '' } = {}) {
  let s = newRoom({ code: 'CDFGHJ', id: IDS[0], name: NAMES[0], sex: sex[0], seed, now: NOW });
  for (let i = 1; i < count; i++) s = send(s, IDS[i], 'join', { name: NAMES[i], sex: sex[i] });
  return s;
}

/** Partita avviata con i posti nell'ordine degli identificativi (A, poi alla sua sinistra B, ecc.). */
export function started(count, opt = {}) {
  let s = lobby(count, opt);
  if (opt.exact) s = send(s, IDS[0], 'opt', { exact: true });
  s = send(s, IDS[0], 'seats');
  for (const id of opt.order || IDS.slice(0, count)) s = send(s, id, 'tap');
  return send(s, IDS[0], 'seatOk');
}

/** Fa atterrare il primo giocatore sulla casella voluta passando dal vero comando "roll". */
export function landOn(count, cell, { pos = {}, seedFilter, ...opt } = {}) {
  for (let k = 0; k < 400; k++) {
    let s = started(count, { ...opt, seed: 'x' + k });
    const who = s.turn;
    const v = die(s.seed, s.step, who);
    if (cell - v < 0) continue;
    if (seedFilter && !seedFilter(s, who, v)) continue;
    s = JSON.parse(JSON.stringify(s));
    playerOf(s, who).pos = cell - v;
    for (const [id, x] of Object.entries(pos)) playerOf(s, id).pos = x;
    return send(s, who, 'roll');
  }
  throw new Error('nessun seme adatto per la casella ' + cell);
}

/** Un seme per cui il prossimo tiro richiesto dalla casella vale quanto serve. */
export const nextDie = (s, id = s.ph.by) => die(s.seed, s.step, id);

export function drinkers(s) { return s.ph && s.ph.k === 'drink' ? s.ph.d : null; }

/** Tutti confermano la bevuta. */
export function drinkUp(s) {
  assert.equal(s.ph.k, 'drink');
  const step = s.step;
  for (const id of Object.keys(s.ph.d)) if (s.step === step && s.phase === 'play') s = send(s, id, 'ok', {}, { st: step });
  return s;
}
export { apply, tick, awaited, playerOf, die, validState, assert };
