// Quello che sta attorno al tabellone: il tavolo della taverna, il vassoio, boccali, candela, monete.
import { THREE, build, ball, cyl, ring, lathe, roundedBox } from './shapes.js';

function wood() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const tones = ['#8f4f2b', '#9a5730', '#874826', '#a05c34', '#93522d'];
  for (let k = 0; k < 4; k++) {
    const y = k * 256; x.fillStyle = tones[Math.floor(r() * 5)]; x.fillRect(0, y, 1024, 256); const cut = 200 + r() * 600; x.fillStyle = tones[Math.floor(r() * 5)]; x.fillRect(cut, y, 1024 - cut, 256);
    for (let j = 0; j < 34; j++) { const yy = y + r() * 256, a = 2 + r() * 7; x.strokeStyle = r() > 0.45 ? `rgba(70,28,10,${0.06 + r() * 0.13})` : `rgba(255,190,120,${0.04 + r() * 0.07})`; x.lineWidth = 1 + r() * 4; x.beginPath(); x.moveTo(0, yy); for (let q = 0; q <= 1024; q += 64) x.lineTo(q, yy + Math.sin(q / 1024 * Math.PI * 2 * (1 + (j % 3))) * a); x.stroke(); }
    x.fillStyle = 'rgba(50,16,6,.55)'; x.fillRect(0, y, 1024, 5); x.fillRect(cut - 2, y, 4, 256); x.fillStyle = 'rgba(255,205,150,.18)'; x.fillRect(0, y + 5, 1024, 4);
    x.fillStyle = 'rgba(45,16,6,.7)'; for (const q of [cut - 22, cut + 22]) for (const w of [60, 196]) { x.beginPath(); x.arc(q, y + w, 6, 0, 7); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4.2, 4.2); t.anisotropy = 8; return t;
}
const at = (parts, x, z, r = 0, s = 1) => parts.map(([g, c, t = {}]) => { const p = t.p || [0, 0, 0]; const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(t.r || [0, 0, 0]))), Array.isArray(t.s) ? new THREE.Vector3(...t.s) : new THREE.Vector3().setScalar(t.s ?? 1)); const w = new THREE.Matrix4().makeRotationY(r); w.elements.forEach((_, i) => { if (i < 12) w.elements[i] *= s; }); w.setPosition(x, 0, z); const q = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(w.multiply(m)); return [q, c]; });

const mug = () => [
  [cyl(0.9, 0.9, 0.05, 40), '#d9a36a', { p: [0, 0.025, 0] }], [ring(0.86, 0.025, 40, 6), '#f0c48c', { p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0] }],
  [lathe([[0, 0.06], [0.52, 0.06], [0.56, 0.12], [0.53, 0.75], [0.56, 1.28], [0.51, 1.36], [0, 1.36]], 36), '#f2a11c'], [ring(0.545, 0.05, 40, 10), '#fff0cf', { p: [0, 0.16, 0], r: [Math.PI / 2, 0, 0] }], [ring(0.545, 0.05, 40, 10), '#fff0cf', { p: [0, 1.25, 0], r: [Math.PI / 2, 0, 0] }],
  [ring(0.31, 0.075, 28, 12), '#fff0cf', { p: [0.6, 0.72, 0], s: [1, 1.2, 1] }],
  ...[[0, 1.42, 0, 0.36], [0.28, 1.4, 0.16, 0.24], [-0.27, 1.42, 0.17, 0.26], [0.2, 1.42, -0.27, 0.25], [-0.25, 1.4, -0.2, 0.24], [0.04, 1.6, 0.06, 0.24], [-0.47, 1.26, 0.2, 0.13]].map(([a, b, c, r]) => [ball(r, 18, 12), '#fffcf2', { p: [a, b, c] }]),
];
const candle = () => [
  [lathe([[0, 0], [0.55, 0], [0.6, 0.05], [0.54, 0.1], [0.3, 0.12], [0.3, 0.22], [0.36, 0.26], [0, 0.26]], 32), '#e0a63a'], [cyl(0.24, 0.26, 1, 24), '#fff1d2', { p: [0, 0.72, 0] }],
  ...[[0.2, 0.95, 0.1], [-0.17, 0.86, 0.17], [0.05, 0.9, -0.24]].map(p => [ball(1, 12, 8), '#fff8e6', { p, s: [0.06, 0.2, 0.06] }]), [cyl(0.015, 0.015, 0.12, 6), '#3a2416', { p: [0, 1.27, 0] }],
];
const flame = () => [[lathe([[0, 0], [0.07, 0.06], [0.085, 0.13], [0.045, 0.26], [0, 0.38]], 16), '#ffb52e'], [lathe([[0, 0.02], [0.035, 0.06], [0.04, 0.11], [0, 0.22]], 12), '#fff4c0', { p: [0, 0, 0.055] }]];
const coins = (n, R, seed) => Array.from({ length: n }, (_, k) => { const a = (k + seed) * 2.4, d = R * Math.sqrt((k + 0.5) / n); return [cyl(0.15, 0.15, 0.045, 22), k % 3 ? '#ffc42e' : '#ffd968', { p: [Math.sin(a) * d, 0.025 + (k % 3) * 0.04, Math.cos(a) * d], r: [(k % 5 - 2) * 0.07, 0, (k % 4 - 1.5) * 0.08] }]; });
const nuts = seed => Array.from({ length: 7 }, (_, k) => [new THREE.CapsuleGeometry(0.075, 0.12, 4, 10), k % 2 ? '#d99a52' : '#c78442', { p: [Math.sin(k * 2.1 + seed) * 0.42, 0.075, Math.cos(k * 1.7 + seed) * 0.34], r: [Math.PI / 2, 0, k * 1.3] }]);
const cap = c => [[lathe([[0, 0.09], [0.15, 0.09], [0.19, 0.05], [0.21, 0], [0.19, 0]], 21), c], [cyl(0.1, 0.1, 0.012, 20), '#fff4dc', { p: [0, 0.092, 0] }]];

const bowl = () => [
  [lathe([[0, 0], [0.62, 0], [0.66, 0.06], [0.95, 0.42], [1.06, 0.62], [1.0, 0.64], [0.88, 0.46], [0, 0.4]], 40), '#1ea7a0'], [ring(1.03, 0.045, 40, 8), '#fff0cf', { p: [0, 0.63, 0], r: [Math.PI / 2, 0, 0] }],
  ...Array.from({ length: 26 }, (_, k) => { const a = k * 2.4, d = 0.84 * Math.sqrt((k + 0.5) / 26); return [ball(1, 12, 6), ['#ffcf5a', '#f7b93e', '#ffd978'][k % 3], { p: [Math.sin(a) * d, 0.62 + (1 - d) * 0.3 + (k % 3) * 0.03, Math.cos(a) * d], r: [(k % 5 - 2) * 0.35, k, (k % 4 - 1.5) * 0.4], s: [0.25, 0.035, 0.2] }]; }),
];
const deck = () => [
  ...Array.from({ length: 6 }, (_, k) => [roundedBox(1.12, 0.035, 1.6, 0.017, 1), k % 2 ? '#fffdf6' : '#e9e4d6', { p: [0, 0.018 + k * 0.034, 0], r: [0, (k % 3 - 1) * 0.03, 0] }]), [roundedBox(1.12, 0.035, 1.6, 0.017, 1), '#fffdf6', { p: [0, 0.225, 0], r: [0, 0.05, 0] }], [roundedBox(1.0, 0.02, 1.48, 0.01, 1), '#6256d4', { p: [0, 0.24, 0], r: [0, 0.05, 0] }],
  [ring(0.3, 0.035, 30, 6), '#f8dc6e', { p: [0, 0.25, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.4] }], [ball(1, 14, 8), '#f8dc6e', { p: [0, 0.25, 0], s: [0.13, 0.012, 0.19] }], [roundedBox(1.12, 0.035, 1.6, 0.017, 1), '#fffdf6', { p: [0.95, 0.018, 0.5], r: [0, -0.5, 0] }], [roundedBox(1.0, 0.02, 1.48, 0.01, 1), '#6256d4', { p: [0.95, 0.034, 0.5], r: [0, -0.5, 0] }],
];
const shot = c => [[lathe([[0, 0], [0.2, 0], [0.22, 0.04], [0.27, 0.5], [0.24, 0.5], [0.2, 0.42], [0, 0.42]], 26), c], [ring(0.255, 0.018, 26, 6), '#ffffff', { p: [0, 0.5, 0], r: [Math.PI / 2, 0, 0] }], [cyl(0.215, 0.215, 0.06, 24), '#eef6ff', { p: [0, 0.03, 0] }]];
const lime = () => [[cyl(0.34, 0.34, 0.09, 30), '#3f9b34', { p: [0, 0.045, 0] }], [cyl(0.3, 0.3, 0.012, 30), '#eef7c4', { p: [0, 0.093, 0] }], ...Array.from({ length: 8 }, (_, k) => [ball(1, 10, 6), '#a9d64b', { p: [Math.sin(k * Math.PI / 4) * 0.165, 0.098, Math.cos(k * Math.PI / 4) * 0.165], r: [0, k * Math.PI / 4, 0], s: [0.05, 0.01, 0.115] }])];

export function createScenery(scene, material, { floor }) {
  const table = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshStandardMaterial({ map: wood(), roughness: 0.62, metalness: 0 })); table.rotation.x = -Math.PI / 2; table.position.y = floor; table.receiveShadow = true; scene.add(table);
  // vassoio del tabellone
  const tray = new THREE.Mesh(build([
    [roundedBox(10.1, 0.5, 9.1, 0.24, 4), '#5a2a86', { p: [0, floor + 0.25, 0] }], [roundedBox(9.55, 0.12, 8.55, 0.055, 2), '#3c1b5c', { p: [0, floor + 0.47, 0] }],
    ...[[0, 4.42, 9.3, 0], [0, -4.42, 9.3, 0], [4.92, 0, 8.3, 1], [-4.92, 0, 8.3, 1]].map(([x, z, l, r]) => [roundedBox(l, 0.07, 0.09, 0.03, 1), '#ffc42e', { p: [x, floor + 0.5, z], r: [0, r * Math.PI / 2, 0] }]),
    ...[-1, 1].flatMap(a => [-1, 1].map(b => [ball(0.15, 18, 12), '#ffc42e', { p: [a * 4.86, floor + 0.52, b * 4.36], s: [1, 0.7, 1] }])),
  ]), material); tray.castShadow = tray.receiveShadow = true; scene.add(tray);
  const things = new THREE.Mesh(build([
    ...at(mug(), -6.3, 3.4, 2.5), ...at(mug(), 6.45, -1.2, 0.4), ...at(mug(), 6.1, -6.2, 0.9, 1.08), ...at(mug(), 1.6, 6.5, -0.5, 0.95), ...at(candle(), -6.2, -3.6, 0, 1.15), ...at(candle(), 6.7, 3.9, 0, 0.95),
    ...at(coins(9, 0.5, 1), -6.1, 0.4), ...at(coins(12, 0.6, 4), 3.6, 5.6), ...at(coins(7, 0.45, 9), -1.4, -5.6), ...at(nuts(1), -2.7, 5.7), ...at(nuts(4), 6, 1.4), ...at(nuts(2), 2.6, -5.8),
    ...at(bowl(), -2.7, 7.6, 0, 1.1), ...at(deck(), -2.9, -7.4, 0.35, 1.15), ...at(shot('#ff8a2a'), 2.5, -7.2), ...at(shot('#e2447f'), 3.3, -6.7), ...at(shot('#3fbf6a'), 3.2, -7.7), ...at(lime(), 4.1, 7.5), ...at(lime(), 3.4, 8.0, 0.3, 0.9), ...at(candle(), 0.5, -8.2, 0, 1.05),
    ...at(cap('#f0353b'), -4.3, 5.6, 0.3), ...at(cap('#1c86f2'), 5.8, 5.6), ...at(cap('#17a34f'), -6.4, -1.4), ...at(cap('#8a45f2'), 4.7, -5.4), ...at(cap('#ff9a1f'), -4.4, -5.7),
  ]), material); things.position.y = floor; things.castShadow = things.receiveShadow = true; scene.add(things);
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); const fg = build(flame()); const flames = [[-6.2, 1.15, -3.6], [6.7, 0.95, 3.9], [0.5, 1.05, -8.2]].map(([x, s, z]) => { const f = new THREE.Mesh(fg, glow); f.position.set(x, floor + 1.3 * s, z); f.scale.setScalar(s); scene.add(f); return f; });
  return { update(t, calm) { if (!calm) flames.forEach((f, i) => { const s = [1.15, 0.95, 1.05][i]; f.scale.set(s * (1 + Math.sin(t * 11 + i) * 0.06), s * (1 + Math.sin(t * 13 + i * 2) * 0.12), s); f.rotation.z = Math.sin(t * 5 + i * 3) * 0.09; }); } };
}
