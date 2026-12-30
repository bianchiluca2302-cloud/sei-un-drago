// I due fondi dei menu, disegnati una volta sola: puntini a mezzatinta e motivo con le icone del gioco.
import { ICONS } from '../gfx/icons.js';

function sheet(w, h, paint, name) {
  const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; const x = cv.getContext('2d'); if (!x) return; x.scale(2, 2); paint(x);
  cv.toBlob(b => { if (b) document.documentElement.style.setProperty(name, `url(${URL.createObjectURL(b)})`); });
}
export function paper() {
  // puntini: pieni in alto a destra, sempre piu' piccoli verso sinistra e verso il basso
  sheet(456, 420, x => { x.fillStyle = '#000'; for (let j = 0; j < 36; j++) for (let i = 0; i < 38; i++) { const t = 0.2 + 0.8 * i / 37 - 1.05 * j / 35; if (t <= 0) continue; x.globalAlpha = Math.min(1, 0.25 + t); x.beginPath(); x.arc(i * 12 + 6, j * 12 + 6, 3.7 * Math.sqrt(t), 0, 7); x.fill(); } }, '--dots');
  const spots = [['mug', 30, 34, -12], ['dice', 100, 22, 14], ['crown', 168, 40, -8], ['dragon', 232, 26, 10], ['cheers', 62, 92, 12], ['flag', 132, 86, -14], ['lips', 200, 98, 10], ['bow', 268, 84, -10], ['drop', 26, 150, 8], ['podium', 96, 152, -8], ['mask', 166, 150, 12], ['cake', 236, 154, -12]];
  sheet(280, 184, x => { x.fillStyle = '#000'; for (const [n, cx, cy, a] of spots) for (const ox of [0, 280, -280]) for (const oy of [0, 184, -184]) { x.save(); x.translate(cx + ox, cy + oy); x.rotate(a * Math.PI / 180); x.scale(0.92, 0.92); x.translate(-24, -24); for (const [r, d] of ICONS[n] || []) { x.globalCompositeOperation = r === 'k' ? 'destination-out' : 'source-over'; x.globalAlpha = r === 'l' ? 0.5 : 1; x.fill(new Path2D(d)); } x.restore(); } }, '--icons');
}
