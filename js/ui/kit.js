// Mattoncini dell'interfaccia. I nomi passano sempre come testo: Preact non interpreta mai HTML.
import { html, useEffect, useLayoutEffect, useRef, useState, useMemo } from '../../vendor/htm-preact-3.1.1.js';
import { ICONS } from '../gfx/icons.js';
import { PAWN_INFO } from '../gfx/pawn-info.js';
import { COLORS, mix } from '../gfx/tiles.js';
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

/** Bottone. tone: main (giallo), plain (bianco), violet, soft (pillola trasparente). Il suono e il blocco dei doppi tocchi stanno qui. */
export function Btn({ tone = 'main', icon, big, wide = true, w, off, onTap, sound = 'tap', class: c, children, ...rest }) {
  const last = useRef(0); const text = [children].flat().join(''); const long = text.length > 18; const loud = tone !== 'soft' && !long;
  const size = loud ? fit(text.toUpperCase(), w || Math.min(innerWidth, 460) - (icon ? 126 : 92), big ? 20 : 17, 11, WIDE) + 'px' : null;
  const tap = e => { e.preventDefault(); const now = Date.now(); if (off || now - last.current < 350) return; last.current = now; if (sound) play(sound); onTap?.(e); };
  return html`<button type="button" class=${cx('btn', 't-' + tone, big && 'big', wide && 'wide', long && 'long', c)} style=${size && { fontSize: size }} disabled=${!!off} onClick=${tap} ...${rest}>${icon && html`<${Icon} n=${icon} s=${big ? 27 : 22} />`}<span>${children}</span></button>`;
}
export const Round = ({ icon, label, onTap, c, off, badge }) => html`<button type="button" class=${cx('round', c)} aria-label=${label} title=${label} disabled=${!!off} onClick=${() => { play('tap'); onTap?.(); }}><${Icon} n=${icon} s=${24} />${badge ? html`<i class="dot">${badge === true ? '' : badge}</i>` : null}</button>`;

let ruler = null;
/** Corpo del testo che fa entrare un nome in una larghezza: cosi' non si taglia, neanche con dodici W. */
export function fit(text, max, size, min = 9, font = '1000 100px Nunito, system-ui, sans-serif') {
  ruler ||= document.createElement('canvas').getContext('2d');
  ruler.font = font;
  const w = ruler.measureText(text).width / 98.5;
  return Math.max(min, Math.min(size, Math.floor(max / Math.max(w, 0.1) * 2) / 2));
}
export const Name = ({ t, w, s = 14, min = 9, c }) => html`<span class=${cx('nm', c)} style=${{ fontSize: fit(t, w, s, min) + 'px', maxWidth: w + 'px' }}>${t}</span>`;
export const WIDE = '900 100px Unbounded, Nunito, system-ui, sans-serif';
export const Big = ({ t, w, s = 40, min = 13, c }) => html`<span class=${cx('bigname', c)} style=${{ fontSize: fit(t, w, s, min, WIDE) + 'px' }}>${t}</span>`;

/** Pedina in un cerchio bianco: e' il volto di chi gioca in tutti i menu. */
export const Avatar = ({ id, s = 46, c, crown, children }) => html`<span class=${cx('av', c)} style=${{ width: s + 'px', height: s + 'px', '--tint': id ? mix(pawnColor(id), '#ffffff', 0.62) : '#d9d6cd' }}>${id ? html`<${Pawn} id=${id} s=${s * 0.84} />` : html`<${Icon} n="people" s=${s * 0.5} />`}${crown ? html`<i class="crown"><${Icon} n="crown" s=${s * 0.5} /></i>` : null}${children}</span>`;
/** Cerchi sovrapposti. Oltre max si scrive quanti altri. */
export const Faces = ({ ids, s = 46, max = 7, c }) => html`<span class=${cx('faces', c)}>${ids.slice(0, ids.length > max ? max - 1 : max).map((id, k) => html`<${Avatar} key=${id || 'x' + k} id=${id} s=${s} />`)}${ids.length > max ? html`<b class="av more" style=${{ width: s + 'px', height: s + 'px' }}>+${ids.length - max + 1}</b>` : null}</span>`;
export const Pill = ({ icon, children, c }) => html`<span class=${cx('pill', c)}>${children}${icon && html`<${Icon} n=${icon} s=${17} />`}</span>`;
/** Titolo largo con la piccola etichetta spaziata sopra. */
export const Title = ({ over, children, w = 320, s = 32 }) => html`<div class="title">${over && html`<small>${over}</small>`}<h1 style=${{ fontSize: fit(String(children).toUpperCase(), w, s, 15, WIDE) + 'px' }}>${children}</h1></div>`;
/** Selettore scuro a segmenti. */
export const Segments = ({ items, value, onPick }) => html`<div class="seg" role="tablist">${items.map(([k, label, mark]) => html`<button type="button" key=${k} role="tab" data-tab=${k} aria-selected=${value === k} class=${cx(value === k && 'on')} onClick=${() => { play('tap'); onPick(k); }}>${label}${mark ? html`<i class="dot"></i>` : null}</button>`)}</div>`;
export const Laurel = ({ flip }) => html`<svg class=${cx('laurel', flip && 'flip')} viewBox="0 0 40 84" aria-hidden="true"><path d="M31 82C15 74 7 58 9 38 10 26 15 14 24 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />${[[24, 5, 28], [15, 15, -18], [27, 16, 62], [10, 28, -30], [23, 29, 66], [8, 42, -42], [22, 43, 74], [10, 56, -58], [25, 56, 84], [17, 69, -74], [32, 67, 98]].map(([x, y, r]) => html`<ellipse key=${x + '.' + y} cx=${x} cy=${y} rx="4.1" ry="8" transform=${`rotate(${r} ${x} ${y})`} fill="currentColor" />`)}</svg>`;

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
  return html`<span class="cellmark" style=${{ '--a': col.a, '--b': col.b, '--c': col.c, '--on': col.ink, '--cut': col.a, width: s + 'px', height: s + 'px' }}><${Icon} n=${CELLS[i].i} s=${s * 0.62} />${i > 0 && i < 71 ? html`<b>${i}</b>` : null}</span>`;
};
export const groupColors = i => { const c = COLORS[CELLS[i].g]; return { '--a': c.a, '--b': c.b, '--c': c.c, '--on': c.ink }; };
