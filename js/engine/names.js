// Pulizia e confronto dei soprannomi. Usato sia dai moduli dell'interfaccia sia dall'arbitro.

export const NAME_MAX = 12;
const UNITS_MAX = 48;

// Controlli, spazi invisibili e inversioni di direzione: non devono finire in un nome.
// Resta ammesso U+200D, che serve alle emoji composte.
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff0-\uffff]|\udb40[\udc00-\udfff]/g;

let segmenter = null;
try { segmenter = new Intl.Segmenter('it', { granularity: 'grapheme' }); } catch { /* browser datato */ }

/** Divide in caratteri come li vede una persona (un'emoji composta conta 1). */
export function graphemes(str) {
  if (segmenter) return Array.from(segmenter.segment(str), x => x.segment);
  const out = [];
  for (const ch of Array.from(str)) {
    const joins = /^[\u200d\ufe0e\ufe0f\u0300-\u036f]$|^\ud83c[\udffb-\udfff]$/.test(ch) || (out.length && out[out.length - 1].endsWith('\u200d'));
    if (joins && out.length) out[out.length - 1] += ch; else out.push(ch);
  }
  return out;
}

/** Ripulisce mentre si scrive: niente caratteri nascosti, spazi doppi o lunghezze eccessive. */
export function limitName(raw) {
  const s = String(raw ?? '').normalize('NFC').replace(/[\t\n\r]/g, ' ').replace(INVISIBLE, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').replace(/^ /, '');
  let out = '';
  let n = 0;
  for (const g of graphemes(s)) {
    if (n >= NAME_MAX || out.length + g.length > UNITS_MAX) break;
    out += g; n++;
  }
  return out;
}

/** Nome definitivo; stringa vuota se non contiene nulla di visibile. */
export function cleanName(raw) {
  const s = limitName(raw).trim();
  return /[\p{L}\p{N}\p{S}\p{P}]/u.test(s) ? s : '';
}

export const nameKey = n => String(n).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
export const sameName = (a, b) => nameKey(a) === nameKey(b);
