// Pulizia e confronto dei soprannomi. Usato sia dall'interfaccia sia dall'arbitro.

export const NAME_MAX = 12;
const UNITS_MAX = 48;

// Controlli, separatori di riga e il "vuoto" braille: a schermo non si vedono.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u2800\ufff9-\uffff]/g;
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/gu;
// Emoji intere (con giunzioni e selettori di variazione al loro interno) oppure, da solo, un carattere invisibile.
const EMOJI_OR_IGNORABLE = /(?:\p{Extended_Pictographic}(?:\ufe0e|\ufe0f)?\p{Emoji_Modifier}?(?:\u200d\p{Extended_Pictographic}(?:\ufe0e|\ufe0f)?\p{Emoji_Modifier}?)*|[0-9#*]\ufe0f?\u20e3)|\p{Default_Ignorable_Code_Point}/gu;
const ONLY_IGNORABLE = /^\p{Default_Ignorable_Code_Point}$/u;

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
  const s = String(raw ?? '').normalize('NFC').replace(/[\t\n\r]/g, ' ').replace(CONTROL, '')
    .replace(EMOJI_OR_IGNORABLE, m => ONLY_IGNORABLE.test(m) ? '' : m)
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

/** Chiave di confronto: due nomi che a schermo sembrano uguali devono risultare uguali. */
export const nameKey = n => String(n).normalize('NFKC').replace(CONTROL, '').replace(IGNORABLE, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const sameName = (a, b) => nameKey(a) === nameKey(b);
