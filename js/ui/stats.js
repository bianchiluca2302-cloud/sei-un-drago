// Statistiche di fine partita: una scheda per giocatore, con la sua corsa in evidenza e quella degli altri dietro.
import { html, Avatar, cx } from './kit.js';
import { GOAL } from '../engine/board.js';

const W = 320, H = 96, L = 4, R = 8, T = 8, B = 6;

/** Casella turno per turno. Ultimo punto = fine partita, gli altri uno ogni S.hs turni. */
function Run({ S, p }) {
  const end = Math.max(1, S.turnNo);
  const line = h => h.map((v, i) => [L + (W - L - R) * (i === h.length - 1 ? 1 : Math.min(1, i * (S.hs || 1) / end)), T + (H - T - B) * (1 - v / GOAL)]);
  const path = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const own = line(p.h); const [x, y] = own[own.length - 1];
  return html`<figure class="run"><svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Andamento di ${p.name}: parte da START e finisce alla casella ${p.pos} in ${S.turnNo} turni`}>
      <path class="grid" d=${`M0 ${T}H${W}M0 ${H - B}H${W}`} />
      ${S.players.map(q => q.id !== p.id && q.h?.length > 1 ? html`<path key=${q.id} class="rest" d=${path(line(q.h))} />` : null)}
      <path class="own" d=${path(own)} /><circle class="tip" cx=${x} cy=${y} r="5" /></svg>
    <figcaption><span>START</span><span>${S.turnNo} turni</span></figcaption></figure>`;
}

const Num = ({ v, t }) => html`<div><dd>${v}</dd><dt>${t}</dt></div>`;

export function Stats({ S, rows, me, place }) {
  return html`<div class="stats"><p class="hint mid-t">La linea viola è la corsa verso il nido, in alto. Quelle grigie sono gli altri.</p>
    ${rows.map(p => { const s = p.st; return html`<section key=${p.id} class=${cx('stat', p.id === me && 'me')} data-stat=${p.id}><header><${Avatar} id=${p.pawn} s=${42} /><span class="who"><b>${p.name}</b><small>${place(p)}</small></span></header>
      ${s && p.h?.length > 1 ? html`<${Run} S=${S} p=${p} />` : null}
      ${s ? html`<dl><${Num} v=${s.r} t="Tiri di dado" /><${Num} v=${s.r ? (s.d / s.r).toFixed(1).replace('.', ',') : '0'} t="Media dado" /><${Num} v=${s.x} t="Sei usciti" />
        <${Num} v=${s.t} t="Turni giocati" /><${Num} v=${s.up} t="Caselle avanti" /><${Num} v=${s.dn} t="Caselle indietro" />
        <${Num} v=${p.sips} t="Sorsi bevuti" /><${Num} v=${'×' + s.m} t="Bevuta record" /><${Num} v=${s.g} t="Sorsi assegnati" /></dl>` : html`<p class="hint">Partita cominciata con una versione vecchia: niente numeri.</p>`}</section>`; })}</div>`;
}
