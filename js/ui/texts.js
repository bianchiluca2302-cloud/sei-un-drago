// Frasi che dipendono dalla situazione. Italiano neutro: non si sa se chi gioca e' un lui o una lei.
import { CELLS, PICK_TEXT } from '../engine/board.js';
import { playerOf } from '../engine/engine.js';

export const nameOf = (S, id) => playerOf(S, id)?.name || 'qualcuno';
export const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1];

/** Esiti di un comando che meritano una spiegazione. Gli altri si ignorano: sono tocchi arrivati tardi. */
export const REFUSED = {
  late: 'Qualcuno ha toccato un attimo prima: guarda il nome e ritocca quando è il tuo momento.',
  wait: 'Il giro lo comincia il capotavola.',
  few: 'Servono almeno due persone.',
  taken: 'Pedina appena presa da qualcun altro: scegline un’altra.',
  name: 'C’è già qualcuno con questo nome.',
  noname: 'Scrivi un nome che si possa leggere.',
  full: 'Il tavolo è pieno: si gioca al massimo in dodici.',
  gone: 'Non sei più in questa partita.',
};

/** Perche' tocca bere a me: una riga, con il nome di chi c'entra. */
export function why(S, me) {
  const ph = S.ph; const a = nameOf(S, ph.a); const cell = CELLS[ph.c];
  if (ph.sel && ph.sel !== me && ph.a !== me) return `Ti ha scelto ${nameOf(S, ph.sel)}.`;
  if (ph.sel && ph.sel !== me && ph.a === me && ph.sel !== ph.a) return `${nameOf(S, ph.sel)} ha scelto, e tu bevi in compagnia.`;
  if (ph.a === me) return cell.d;
  if ([2, 3].includes(ph.c)) return `Siedi accanto a ${a}.`;
  if ([4, 7, 67].includes(ph.c)) return `Siedi di fronte a ${a}.`;
  return `${a} è sulla casella ${ph.c}: ${cell.t.toLowerCase().replace('t-shirt', 'T-shirt')}.`;
}

export function noteText(S, f) {
  const cell = CELLS[f.c]; const n = nameOf(S, f.a);
  switch (f.m) {
    case 'libera': return cell.d;
    case 'salvo': return `È uscito ${f.v}: ${n} la scampa.`;
    case 'salvi': return 'Nessun numero sfortunato: la scampate tutti.';
    case 'nessuno': return 'Stavolta non tocca a nessuno.';
    case 'nessuna': return 'Nessuna ragazza da chiamare in causa: si va avanti.';
    case 'primo': return `Davanti a ${n} non c’è nessuno: bicchieri fermi.`;
    case 'gia': return 'Il terremoto c’è già stato in questo turno: si prosegue.';
    case 'giri': return 'Troppi giri di giostra: il drago si ferma qui.';
    case 'terremoto': return cell.d;
    case 'rinuncia': return `${n} rinuncia: non beve nessuno.`;
    case 'bacio': return `Bacio fatto: ${list((f.who || []).map(id => nameOf(S, id)))} salvano il bicchiere.`;
    default: return cell.d;
  }
}

const ALONE = ': per giocare servono almeno due persone, si torna in lobby';
export function toastText(S, f) {
  switch (f.k) {
    case 'skip': return `${nameOf(S, f.p)} salta il turno`;
    case 'out': return `Si va avanti senza aspettare ${nameOf(S, f.p)}`;
    case 'join': return `${nameOf(S, f.p)} si siede al tavolo`;
    case 'left': return `${f.n} ha lasciato la partita${f.alone ? ALONE : ''}`;
    case 'kick': return `${f.n} non è più al tavolo${f.alone ? ALONE : ''}`;
    case 'bath': return `${nameOf(S, f.p)} va in bagno: beve ×3`;
    default: return '';
  }
}

export const pickTitle = (S, ph) => (PICK_TEXT[ph.sg ? ph.c + ph.sg : ph.c] || 'Chi scegli?').replace('{a}', nameOf(S, ph.a));
/** Quante persone toccare: solo quando non e' ovvio. */
export function pickHint(ph) {
  if (ph.min === ph.max) return ph.max === 1 ? '' : `Tocca ${ph.max} nomi.`;
  return ph.max > 1 ? 'Tocca uno o più nomi.' : '';
}
