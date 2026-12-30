// Tabellone 2D: si usa quando WebGL manca. Stessa interfaccia della versione 3D.
import { PATH, ROWS, COLS, CELLS } from '../engine/board.js';
import { drawTile, fontsReady } from './tiles.js';
import { slots, crowd } from './slots.js';
import { asset } from '../version.js';
import { play } from '../app/sound.js';

const T = 96;
const FACES = [[1, 0, 0], [6, 180, 0], [3, 0, -90], [4, 0, 90], [2, -90, 0], [5, 90, 0]]; // numero, giro x, giro y che lo porta davanti
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const el = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; p?.append(e); return e; };
const at = i => { const p = PATH[Math.max(0, Math.min(PATH.length - 1, i | 0))]; return { x: (p.x + 0.5) * T, y: (ROWS - 1 - p.y + 0.5) * T }; };
/** Tiene l'inquadratura sul tabellone: niente mezzo schermo vuoto quando la pedina e' in un angolo. */
const keep = (c, view, size) => { const m = T * 0.3; return view >= size + m * 2 ? size / 2 : Math.max(view / 2 - m, Math.min(size - view / 2 + m, c)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function createFlat(host, { onCell, calm = false }) {
  const root = el('div', 'flat', host), world = el('div', 'flat-w', root), cv = el('canvas', '', world);
  world.style.width = COLS * T + 'px'; world.style.height = ROWS * T + 'px';
  const d = Math.min(2, Math.max(1, devicePixelRatio || 1)); cv.width = COLS * T * d; cv.height = ROWS * T * d;
  const x = cv.getContext('2d'); x.scale(d, d); await fontsReady();
  CELLS.forEach((_, i) => { const p = at(i); drawTile(x, i, p.x - T / 2 + 2, p.y - T / 2 + 2, T - 4, { flat: true }); });
  const pawns = new Map(); let S = null, who = null, wide = false, top = 130, bottom = 130, die = null;

  const place = (id, X, Y, s) => { const p = pawns.get(id); if (!p) return; p.x = X; p.y = Y; p.s = s; p.e.style.transform = `translate(${X - 40}px, ${Y - 66}px) scale(${s})`; p.e.style.zIndex = Math.round(Y); };
  const spot = (id, pos) => { const list = crowd(S.players.map(p => p.id === id ? { ...p, pos } : { ...p, pos: pawns.get(p.id)?.pos ?? p.pos })).get(pos) || [id]; const k = list.indexOf(id), o = slots(list.length)[Math.max(0, k)], c = at(pos); return [c.x + o.x * T, c.y + o.y * T + 8, o.s]; };
  const settle = () => { for (const p of S.players) if (pawns.has(p.id)) place(p.id, ...spot(p.id, pawns.get(p.id).pos)); };
  const look = (ms = 420) => {
    const w = root.clientWidth, h = root.clientHeight; if (!w) return; const midH = h - top - bottom; let k, cx, cy;
    const p = pawns.get(who);
    if (wide || !p) { k = Math.min(w / (COLS * T + 24), midH / (ROWS * T + 24)); cx = COLS * T / 2; cy = ROWS * T / 2; } else { k = w / (4.3 * T); cx = keep(p.x, w / k, COLS * T); cy = keep(p.y, midH / k, ROWS * T); }
    world.style.transition = calm ? 'none' : `transform ${ms}ms cubic-bezier(.3,.7,.3,1)`; world.style.transform = `translate(${w / 2 - cx * k}px, ${top + midH / 2 - cy * k}px) scale(${k})`;
  };
  const move = async (id, X, Y, s, ms, high) => {
    const p = pawns.get(id); if (!p) return; const from = [p.x, p.y, p.s]; place(id, X, Y, s); look(ms); if (calm) return sleep(60);
    const f = k => { const e = k; const a = from[0] + (X - from[0]) * e - 40, b = from[1] + (Y - from[1]) * e - 66 - Math.sin(Math.PI * k) * high; return { transform: `translate(${a}px, ${b}px) scale(${from[2] + (s - from[2]) * k})`, offset: k }; };
    await p.e.animate([0, 0.2, 0.4, 0.5, 0.6, 0.8, 1].map(f), { duration: ms, easing: 'linear' }).finished.catch(() => {});
  };
  const cube = () => { if (die) return die; die = el('div', 'cube', root); const c = el('div', 'cube-c', die); for (const [n, rx, ry] of FACES) { const f = el('div', 'cube-f', c); f.style.transform = `rotateY(${-ry}deg) rotateX(${-rx}deg) translateZ(42px)`; for (let k = 0; k < 9; k++) el('i', PIPS[n].includes(k) ? 'on' : '', f); } die.c = c; die.turns = 0; return die; };

  root.addEventListener('click', e => { const r = world.getBoundingClientRect(), k = r.width / (COLS * T); const X = Math.floor((e.clientX - r.left) / k / T), Y = ROWS - 1 - Math.floor((e.clientY - r.top) / k / T); const i = PATH.findIndex(p => p.x === X && p.y === Y); if (i >= 0) onCell(i); });
  const api = {
    kind: 'flat', where(i) { const r = world.getBoundingClientRect(), k = r.width / (COLS * T), p = at(i); return { x: r.left + p.x * k, y: r.top + p.y * k }; },
    setState(s) { S = s; for (const p of s.players) if (pawns.has(p.id)) pawns.get(p.id).pos = p.pos; who = s.win || s.turn; api.sync(s); look(0); },
    sync(s) {
      S = s; const ids = new Set(s.players.map(p => p.id)); for (const [id, p] of pawns) if (!ids.has(id)) { p.e.remove(); pawns.delete(id); }
      for (const p of s.players) { let q = pawns.get(p.id); if (!q || q.w !== p.pawn) { q?.e.remove(); const e = el('img', 'flat-p', world); e.src = asset(`assets/pedine/${p.pawn || 'uovo'}.webp`); e.alt = ''; q = { e, w: p.pawn, pos: p.pos, x: 0, y: 0, s: 1 }; pawns.set(p.id, q); } q.pos = p.pos; q.e.classList.toggle('now', p.id === s.turn && s.phase === 'play'); }
      settle();
    },
    turn(id) { who = id; for (const [k, p] of pawns) p.e.classList.toggle('now', k === id); look(); },
    async walk(id, f, t) { who = id; const p = pawns.get(id); if (!p) return; const dir = t > f ? 1 : -1; let n = 0; for (let i = f; i !== t;) { i += dir; p.pos = i; await move(id, ...spot(id, i), calm ? 60 : 230, 34); play('step', n++); } settle(); await sleep(180); },
    async fly(id, f, t) { who = id; const p = pawns.get(id); if (!p) return; play('fly'); p.pos = t; await move(id, ...spot(id, t), calm ? 60 : 800, 150); play('land'); settle(); await sleep(220); },
    spin() { const c = cube(); c.classList.add('show'); c.turns += 2; c.c.style.transition = 'transform 1.6s linear'; c.c.style.transform = `rotateX(${c.turns * 360 + 140}deg) rotateY(${c.turns * 360 + 220}deg)`; },
    async roll(v, id, rest) { const c = cube(); c.classList.add('show'); const [, rx, ry] = FACES.find(f => f[0] === v); c.turns += 2; c.c.style.transition = `transform ${calm ? 0 : 950}ms cubic-bezier(.2,.8,.3,1.05)`; c.c.style.transform = `rotateX(${c.turns * 360 + rx}deg) rotateY(${c.turns * 360 + ry}deg)`; if (!calm) { await sleep(520); play('knock'); await sleep(300); play('knock', 1); await sleep(180); } rest?.(); await sleep(650); c.classList.remove('show'); },
    async win(id) { who = id; wide = false; look(700); await sleep(1400); },
    overview(b) { wide = b; look(); }, dim() {}, quake() { if (!calm) root.animate([0, -7, 6, -5, 4, 0].map(v => ({ transform: `translateX(${v}px)` })), { duration: 520 }); },
    insets(a, b) { top = a; bottom = b; look(200); }, show(b) { root.style.display = b ? '' : 'none'; if (b) look(0); }, resize() { look(0); }, dispose() { root.remove(); },
  };
  return api;
}
