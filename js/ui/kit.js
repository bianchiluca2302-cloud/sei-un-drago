// Mattoncini dell'interfaccia. I nomi passano sempre come testo: Preact non interpreta mai HTML.
import { html, useEffect, useLayoutEffect, useRef, useState, useMemo } from '../../vendor/htm-preact-3.1.1.js';
import { ICONS } from '../gfx/icons.js';
import { PAWN_INFO } from '../gfx/pawn-info.js';
import { COLORS } from '../gfx/tiles.js';
import { CELLS } from '../engine/board.js';
import { asset } from '../version.js';
import { play } from '../app/sound.js';

export { html, useEffect, useLayoutEffect, useRef, useState, useMemo };
export const cx = (...a) => a.filter(Boolean).join(' ');

export const Icon = ({ n, s = 24, c }) => html`<svg class=${cx('ico', c)} width=${s} height=${s} viewBox="0 0 48 48" aria-hidden="true" focusable="false">${(ICONS[n] || []).map(([r, d]) => html`<path class=${'i-' + r} d=${d} />`)}</svg>`;

export const Pawn = ({ id, s = 48, c }) => id
  ? html`<img class=${cx('pawn', c)} src=${asset(`assets/pedine/${id}.webp`)} width=${s} height=${s} alt="" draggable="false" />`
  : html`<span class=${cx('pawn pawn-none', c)} style=${{ width: s + 'px', height: s + 'px' }}><${Icon} n="people" s=${s * 0.5} /></span>`;
export const pawnColor = id => (id && PAWN_INFO[id] ? PAWN_INFO[id].color : '#8d7f9c');
/** Testo leggibile sopra al colore della pedina: scuro sui colori chiari, crema sugli altri. */
export function pawnInk(id) {
  const [r, g, b] = [1, 3, 5].map(k => { const v = parseInt(pawnColor(id).slice(k, k + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#2a1736' : '#fff4dc';
}

/** Bottone. tone: ember, jade, violet, cream, ghost. Il suono e il blocco dei doppi tocchi stanno qui. */
export function Btn({ tone = 'ember', icon, big, wide = true, off, onTap, sound = 'tap', class: c, children, ...rest }) {
  const last = useRef(0);
  const tap = e => { e.preventDefault(); const now = Date.now(); if (off || now - last.current < 350) return; last.current = now; if (sound) play(sound); onTap?.(e); };
  return html`<button type="button" class=${cx('btn', 't-' + tone, big && 'big', wide && 'wide', c)} disabled=${!!off} onClick=${tap} ...${rest}>${icon && html`<${Icon} n=${icon} s=${big ? 34 : 24} />`}<span>${children}</span></button>`;
}
export const Round = ({ icon, label, onTap, c, off, badge }) => html`<button type="button" class=${cx('round', c)} aria-label=${label} title=${label} disabled=${!!off} onClick=${() => { play('tap'); onTap?.(); }}><${Icon} n=${icon} s=${24} />${badge ? html`<i class="dot">${badge === true ? '' : badge}</i>` : null}</button>`;

let ruler = null;
/** Corpo del testo che fa entrare un nome in una larghezza: cosi' non si taglia, neanche con dodici W. */
export function fit(text, max, size, min = 9, font = '800 100px Nunito, system-ui, sans-serif') {
  ruler ||= document.createElement('canvas').getContext('2d');
  ruler.font = font;
  const w = ruler.measureText(text).width / 100;
  return Math.max(min, Math.min(size, Math.floor(max / Math.max(w, 0.1) * 2) / 2));
}
export const Name = ({ t, w, s = 14, min = 9, c }) => html`<span class=${cx('nm', c)} style=${{ fontSize: fit(t, w, s, min) + 'px', maxWidth: w + 'px' }}>${t}</span>`;
export const Big = ({ t, w, s = 40, min = 16, c }) => html`<span class=${cx('bigname', c)} style=${{ fontSize: fit(t, w, s, min, '400 100px "Titan One", Nunito, system-ui, sans-serif') + 'px' }}>${t}</span>`;

/** Foglio modale nativo: si chiude con la X, toccando fuori, con Esc o col gesto "indietro" di Android. */
export function Sheet({ title, icon, onClose, children, class: c, locked }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); d.querySelector('[data-first]')?.focus({ preventScroll: true }); } return () => { if (d?.open) d.close(); }; }, []);
  const out = e => { if (e.target === ref.current && !locked) onClose(); };
  return html`<dialog ref=${ref} class=${cx('sheet', c)} onCancel=${e => { e.preventDefault(); if (!locked) onClose(); }} onClick=${out} aria-label=${title}>
    <div class="sheet-in">
      <header class="sheet-h">${icon && html`<${Icon} n=${icon} s=${28} />`}<h2>${title}</h2>${!locked && html`<button type="button" class="x" aria-label="Chiudi" onClick=${() => { play('back'); onClose(); }}><${Icon} n="close" s=${22} /></button>`}</header>
      <div class="sheet-b">${children}</div>
    </div>
  </dialog>`;
}

/** Vero dopo ms dall'ultima volta che la chiave e' cambiata. */
export function useLater(key, ms) {
  const [ok, set] = useState(null);
  useEffect(() => { const t = setTimeout(() => set(key), ms); return () => clearTimeout(t); }, [key, ms]);
  return ok === key;
}
/** Ridisegna ogni ms millisecondi (conti alla rovescia). */
export function useBeat(ms) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set(x => x + 1), ms); return () => clearInterval(t); }, [ms]); }

const FACE = ['', 'one', 'two', 'three', 'four', 'dice', 'six'];
export const Die = ({ v, s = 44, c }) => html`<span class=${cx('die', c)}><${Icon} n=${FACE[v] || 'dice'} s=${s} /></span>`;

/** Medaglione con numero, colore e icona della casella. */
export const CellMark = ({ i, s = 56 }) => {
  const col = COLORS[CELLS[i].g];
  return html`<span class="cellmark" style=${{ '--a': col.a, '--b': col.b, '--c': col.c, '--ink': col.ink, '--cut': col.a, width: s + 'px', height: s + 'px' }}><${Icon} n=${CELLS[i].i} s=${s * 0.62} />${i > 0 && i < 71 ? html`<b>${i}</b>` : null}</span>`;
};
export const groupColors = i => { const c = COLORS[CELLS[i].g]; return { '--a': c.a, '--b': c.b, '--c': c.c, '--ink': c.ink }; };
