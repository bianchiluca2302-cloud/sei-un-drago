// Memoria del telefono. Se il browser la nega (navigazione privata) si continua in memoria.
import { validState, isId, isCode } from '../engine/validate.js';

const mem = new Map();
const DAY = 24 * 3600e3;

export const disk = {
  get(k, d = null) {
    try { const v = localStorage.getItem('sud.' + k); if (v !== null) return JSON.parse(v); } catch { /* negata o illeggibile */ }
    return mem.has(k) ? mem.get(k) : d;
  },
  set(k, v) { mem.set(k, v); try { localStorage.setItem('sud.' + k, JSON.stringify(v)); } catch { /* resta in memoria */ } },
  del(k) { mem.delete(k); try { localStorage.removeItem('sud.' + k); } catch { /* ok */ } },
};

/** Partita salvata: stesso posto, stessa pedina, stessi sorsi. Dopo 24 ore senza novita' scade. */
export function savedRoom(code) {
  if (!isCode(code)) return null;
  const r = disk.get('r.' + code);
  if (!r || !isId(r.pid) || !(Date.now() - r.at < DAY)) { if (r) forgetRoom(code); return null; }
  const S = validState(r.S) && r.S.code === code ? r.S : null;
  return { code, pid: r.pid, S, out: S && Array.isArray(r.out) ? r.out.filter(o => o && o.cmd && o.cmd.p === r.pid) : [], at: r.at };
}
export const saveRoom = r => { disk.set('r.' + r.code, r); };
export function forgetRoom(code) { disk.del('r.' + code); if (disk.get('last') === code) disk.del('last'); }

/** L'ultima partita aperta su questo telefono, se e' ancora valida. */
export function lastRoom() { const c = disk.get('last'); return c ? savedRoom(c) : null; }

/** Pulizia delle partite scadute. */
export function purge() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('sud.r.')) savedRoom(k.slice(6));
  } catch { /* ok */ }
}
