// Disegno delle caselle su canvas: lo usano l'atlante del tabellone 3D e il ripiego 2D.

import { CELLS, PATH, ROWS } from '../engine/board.js';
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

/** Disegna la casella i nel quadrato (x, y, s). bare = solo numero, icona e scritta: il fondo lo mette la corsia. */
export function drawTile(ctx, i, x, y, s, { bare = false } = {}) {
  const cell = CELLS[i];
  const col = COLORS[cell.g];
  const u = s / 256;
  ctx.save();
  ctx.translate(x, y); ctx.scale(u, u);
  if (!bare) {
    ctx.fillStyle = col.a; ctx.fillRect(0, 0, 256, 256);
    // riflesso da smalto
    ctx.globalAlpha = 0.28; ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(92, 26, 74, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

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

const WALL = '#0b0a0d';
/**
 * Il percorso come una corsia sola: le caselle che si seguono si toccano, tra una corsia e l'altra c'e' un muro nero.
 * T = lato della cella sul foglio, wall = mezzo spessore del muro.
 */
export function drawPath(ctx, T, wall = T * 0.085) {
  const box = i => { const p = PATH[i]; return { x: p.x * T, y: (ROWS - 1 - p.y) * T }; };
  const toward = (i, j) => { const a = PATH[i], b = PATH[j]; return !b ? '' : b.x > a.x ? 'r' : b.x < a.x ? 'l' : b.y > a.y ? 't' : 'b'; };
  ctx.fillStyle = WALL; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let i = 0; i < CELLS.length; i++) {
    const { x, y } = box(i), col = COLORS[CELLS[i].g]; const open = toward(i, i - 1) + toward(i, i + 1); const w = k => (open.includes(k) ? 0 : wall);
    const L = x + w('l'), R = x + T - w('r'), U = y + w('t'), D = y + T - w('b'), r = T * 0.2; const c = (a, b) => (open.includes(a) || open.includes(b) ? 0 : r);
    ctx.fillStyle = col.a; ctx.beginPath(); ctx.moveTo(L + c('l', 't'), U); ctx.arcTo(R, U, R, D, c('r', 't')); ctx.arcTo(R, D, L, D, c('r', 'b')); ctx.arcTo(L, D, L, U, c('l', 'b')); ctx.arcTo(L, U, R, U, c('l', 't')); ctx.closePath(); ctx.fill();
    // spigolo interno della curva: il muro arriva fin li'
    ctx.fillStyle = WALL; for (const [a, b, X, Y] of [['l', 't', x, y], ['r', 't', x + T, y], ['r', 'b', x + T, y + T], ['l', 'b', x, y + T]]) if (open.includes(a) && open.includes(b)) { ctx.beginPath(); ctx.arc(X, Y, wall, 0, Math.PI * 2); ctx.fill(); }
    const m = wall + T * 0.015; drawTile(ctx, i, x + m, y + m, T - m * 2, { bare: true });
  }
  // confine sottile e freccia verso la casella dopo
  for (let i = 0; i < CELLS.length - 1; i++) {
    const { x, y } = box(i), d = toward(i, i + 1); const flat = d === 'l' || d === 'r'; const t = T * 0.026;
    ctx.fillStyle = 'rgba(11,10,13,.62)';
    if (flat) ctx.fillRect((d === 'r' ? x + T : x) - t / 2, y + wall, t, T - wall * 2); else ctx.fillRect(x + wall, (d === 'b' ? y + T : y) - t / 2, T - wall * 2, t);
    const X = flat ? (d === 'r' ? x + T : x) : x + T * 0.8, Y = flat ? y + T * 0.36 : (d === 'b' ? y + T : y) + T * 0.1, r = T * 0.082;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = WALL; ctx.lineWidth = T * 0.028; ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.translate(X, Y); ctx.rotate({ r: 0, b: Math.PI / 2, l: Math.PI, t: -Math.PI / 2 }[d]);
    ctx.fillStyle = WALL; ctx.beginPath(); ctx.moveTo(r * 0.62, 0); ctx.lineTo(-r * 0.34, -r * 0.56); ctx.lineTo(-r * 0.34, r * 0.56); ctx.closePath(); ctx.fill(); ctx.restore();
  }
}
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
