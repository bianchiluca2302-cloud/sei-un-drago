// Dal codice stanza si ricavano la chiave AES-GCM e il nome del topic: chi non ha il codice
// vede solo byte cifrati su un topic casuale. I broker sono pubblici.

export const PROTO = 1;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const cryptoReady = () => typeof crypto !== 'undefined' && !!crypto.subtle;

const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');

export async function deriveRoom(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode('sei-un-drago:' + code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('sei-un-drago/stanza/v1'), iterations: 120000 }, base, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { key, topic: 'sud1/' + hex(bits.slice(32, 48)) };
}

/** Busta: [versione protocollo][12 byte casuali][testo cifrato]. Il canale e' legato alla firma. */
export class Codec {
  constructor(key) { this.key = key; }

  /** Impronta della busta: i 12 byte casuali, diversi per ogni messaggio. Vale solo dopo un'apertura riuscita. */
  idOf(bytes) { let s = ''; for (let i = 1; i < 13; i++) s += String.fromCharCode(bytes[i]); return s; }

  async seal(channel, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(PROTO + channel) }, this.key, enc.encode(JSON.stringify(obj))));
    const out = new Uint8Array(13 + ct.length);
    out[0] = PROTO; out.set(iv, 1); out.set(ct, 13);
    return out;
  }

  /** Restituisce l'oggetto, null se illeggibile, { newer: n } se arriva da una versione piu' nuova. */
  async open(channel, bytes) {
    if (bytes.length < 30 || bytes.length > 60000) return null;
    if (bytes[0] !== PROTO) return bytes[0] > PROTO && bytes[0] < 100 ? { newer: bytes[0] } : null;
    try {
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(1, 13), additionalData: enc.encode(PROTO + channel) }, this.key, bytes.slice(13));
      const obj = JSON.parse(dec.decode(pt));
      return obj && typeof obj === 'object' ? obj : null;
    } catch { return null; }
  }
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
/** Identificativo casuale: 'p' giocatore, 's' sessione, 'c' comando. La forma e' quella controllata da isId. */
export function rid(kind) {
  return kind + Array.from(crypto.getRandomValues(new Uint8Array(9)), x => ALPHA[x % ALPHA.length]).join('');
}
export function randomCode(chars, len) {
  let out = '';
  while (out.length < len) for (const x of crypto.getRandomValues(new Uint8Array(16))) if (x < 256 - (256 % chars.length) && out.length < len) out += chars[x % chars.length];
  return out;
}
