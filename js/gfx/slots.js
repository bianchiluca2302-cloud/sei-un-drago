// Quante pedine stanno su una casella: posizioni (in frazioni di casella) e grandezza, uguali in 2D e 3D.
const GRID = [[1, 1, 1], [2, 1, 0.8], [3, 2, 0.7], [4, 2, 0.66], [6, 3, 0.56], [9, 3, 0.47], [12, 4, 0.42]];
export function slots(n) {
  const [, cols, s] = GRID.find(g => n <= g[0]) || GRID[GRID.length - 1]; const rows = Math.ceil(n / cols); const out = [];
  for (let k = 0; k < n; k++) { const r = Math.floor(k / cols), inRow = r === rows - 1 ? n - r * cols : cols; out.push({ x: (k % cols - (inRow - 1) / 2) * (0.86 / Math.max(cols, 1.6)), y: (r - (rows - 1) / 2) * (0.72 / Math.max(rows, 1.6)), s }); }
  return out;
}
/** Per ogni casella occupata, chi c'e' sopra, in ordine di posto. */
export function crowd(players) { const m = new Map(); for (const p of players) { if (!m.has(p.pos)) m.set(p.pos, []); m.get(p.pos).push(p.id); } return m; }
