// Disegno delle caselle su canvas: lo usano l'atlante del tabellone 3D e il ripiego 2D.

import { CELLS } from '../engine/board.js';
import { ICONS } from './icons.js';

/** a = colore pieno, b = ombra, c = luce, ink = testo e icona sopra il colore. */
export const COLORS = {
  start: { a: '#FFC42E', b: '#C97A00', c: '#FFE07A', ink: '#4B2100' },
  bevi: { a: '#F0353B', b: '#9E1226', c: '#FF7A66', ink: '#FFFFFF' },
  scegli: { a: '#8A45F2', b: '#4E1BA8', c: '#B98BFF', ink: '#FFFFFF' },
  tutti: { a: '#FF9A1F', b: '#B85800', c: '#FFC76B', ink: '#4B1D00' },
  tira: { a: '#1C86F2', b: '#0A4A9C', c: '#6BC0FF', ink: '#FFFFFF' },
  muovi: { a: '#169A4B', b: '#0A5A2B', c: '#5AD283', ink: '#FFFFFF' },
  salva: { a: '#D8F3EC', b: '#7DB8AC', c: '#FFFFFF', ink: '#1D6257' },
  drago: { a: '#FFC42E', b: '#C97A00', c: '#FFF0B0', ink: '#7A1E00' },
};
export const cellColor = i => COLORS[CELLS[i].g];

const paths = new Map();
function layers(name) {
  if (!paths.has(name)) paths.set(name, (ICONS[name] || []).map(([role, d]) => [role, new Path2D(d)]));
  return paths.get(name);
}
export function drawIcon(ctx, name, x, y, size, main, cut) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 48, size / 48);
  for (const [role, p] of layers(name)) {
    ctx.globalAlpha = role === 'l' ? 0.45 : 1;
    ctx.fillStyle = role === 'k' ? cut : main;
    ctx.fill(p);
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

const FONT = '"Titan One", "Arial Rounded MT Bold", system-ui, sans-serif';
export function fitText(ctx, text, size, max) {
  ctx.font = `${size}px ${FONT}`;
  const w = ctx.measureText(text).width;
  if (w > max) ctx.font = `${size * max / w}px ${FONT}`;
}

/** Disegna la casella i nel quadrato (x, y, s). edge = false lascia i bordi pieni (per l'atlante 3D). */
export function drawTile(ctx, i, x, y, s, { flat = false } = {}) {
  const cell = CELLS[i];
  const col = COLORS[cell.g];
  const u = s / 256;
  ctx.save();
  ctx.translate(x, y); ctx.scale(u, u);
  if (flat) { ctx.fillStyle = col.b; roundRect(ctx, 4, 10, 248, 242, 40); ctx.fill(); }
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, col.c); g.addColorStop(0.28, col.a); g.addColorStop(1, col.a);
  ctx.fillStyle = flat ? g : col.a;
  if (flat) { roundRect(ctx, 4, 2, 248, 236, 40); ctx.fill(); } else ctx.fillRect(0, 0, 256, 256);
  // riflesso da smalto
  ctx.globalAlpha = 0.28; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(92, 26, 74, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  if (i === 0 || i === GOAL_CELL) {
    drawIcon(ctx, cell.i, 128, 96, 122, col.ink, col.a);
  } else {
    // dischetto dietro l'icona e numero della casella
    ctx.fillStyle = cell.g === 'salva' ? '#ffffff' : 'rgba(255,255,255,.20)';
    ctx.beginPath(); ctx.arc(136, 98, 66, 0, Math.PI * 2); ctx.fill();
    drawIcon(ctx, cell.i, 136, 98, 92, col.ink, cell.g === 'salva' ? '#ffffff' : mix(col.a, '#ffffff', 0.2));
    ctx.fillStyle = col.b; roundRect(ctx, 10, 12, i > 9 ? 78 : 56, 52, 20); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `42px ${FONT}`; ctx.fillText(String(i), 10 + (i > 9 ? 39 : 28), 40);
  }
  ctx.fillStyle = col.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const rows = cell.s;
  if (rows.length === 1) { fitText(ctx, rows[0], 54, 226); ctx.fillText(rows[0], 128, 220); }
  else { fitText(ctx, longest(ctx, rows), 37, 234); ctx.fillText(rows[0], 128, 194); ctx.fillText(rows[1], 128, 230); }
  ctx.restore();
}
const GOAL_CELL = CELLS.length - 1;
function longest(ctx, rows) { ctx.font = `37px ${FONT}`; return ctx.measureText(rows[0]).width > ctx.measureText(rows[1]).width ? rows[0] : rows[1]; }

export function mix(a, b, t) {
  const p = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** Il carattere va caricato prima di disegnare, altrimenti le etichette escono col font di riserva. */
export const fontsReady = () => (document.fonts ? Promise.race([document.fonts.load('40px "Titan One"', 'ABC×À'), new Promise(r => setTimeout(r, 3000))]) : Promise.resolve()).catch(() => {});

/** Atlante 9x8 di tutte le caselle. */
export function makeAtlas(cell = 224) {
  const cv = document.createElement('canvas');
  cv.width = 9 * cell; cv.height = 8 * cell;
  const ctx = cv.getContext('2d');
  for (let i = 0; i < CELLS.length; i++) drawTile(ctx, i, (i % 9) * cell, Math.floor(i / 9) * cell, cell);
  return cv;
}
