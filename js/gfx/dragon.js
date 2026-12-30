// Il drago del nido: stesso linguaggio giocattolo delle pedine, ma con ali, coda e testa che si muovono.
import { THREE, build, ball, cone, ring, tube, slab, cyl } from './shapes.js';

const SKIN = '#12b48c', DARK = '#0a8a6c', BELLY = '#ffe8b4', HORN = '#fff3cf', SPIKE = '#ffae1a', WING = '#ff8427', BONE = '#0d9d7b', INK = '#1d1426', WHITE = '#ffffff';

function headGeo() {
  const parts = [
    [ball(1, 28, 20), SKIN, { s: [0.27, 0.235, 0.25] }],
    [ball(1, 24, 16), SKIN, { p: [0, -0.06, 0.2], s: [0.185, 0.125, 0.16] }],
    [ball(1, 20, 14), BELLY, { p: [0, -0.115, 0.19], s: [0.165, 0.085, 0.145] }],
    [ring(0.075, 0.011, 16, 6, Math.PI), INK, { p: [0, -0.062, 0.345], r: [0.25, 0, Math.PI], s: [1.15, 0.7, 1] }],
  ];
  for (const k of [-1, 1]) {
    parts.push([ball(1, 10, 8), DARK, { p: [k * 0.062, 0.005, 0.343], s: [0.02, 0.015, 0.012] }]);
    parts.push([ball(1, 18, 14), WHITE, { p: [k * 0.115, 0.075, 0.19], s: [0.078, 0.095, 0.05] }], [ball(1, 16, 12), INK, { p: [k * 0.099, 0.066, 0.225], s: [0.048, 0.066, 0.03] }], [ball(1, 8, 6), WHITE, { p: [k * 0.099 + 0.02, 0.095, 0.251], s: [0.017, 0.02, 0.01] }]);
    parts.push([ball(1, 12, 8), '#ff8f9c', { p: [k * 0.19, -0.04, 0.185], s: [0.038, 0.024, 0.02] }]);
    parts.push([tube([[k * 0.1, 0.18, -0.03], [k * 0.17, 0.3, -0.06], [k * 0.15, 0.42, -0.12]], [0.05, 0.036, 0.008], 12, 10), HORN]);
    parts.push([slab(s => { s.moveTo(0, -0.05); s.quadraticCurveTo(0.12, -0.05, 0.2, 0.05); s.quadraticCurveTo(0.12, 0.05, 0.13, 0.11); s.quadraticCurveTo(0.05, 0.08, 0, 0.07); }, 0.02, 0.008), WING, { p: [k * 0.22, 0.02, -0.02], r: [0, k > 0 ? 0.5 : Math.PI - 0.5, 0] }]);
    parts.push([cone(0.02, 0.05, 8), WHITE, { p: [k * 0.075, -0.1, 0.315], r: [Math.PI, 0, 0] }]);
  }
  for (const [y, z, h] of [[0.24, 0, 0.12], [0.2, -0.12, 0.13], [0.1, -0.22, 0.12]]) parts.push([cone(0.045, h, 8), SPIKE, { p: [0, y, z], r: [-Math.atan2(-z, 0.26) * 1.1, 0, 0] }]);
  return build(parts);
}
function bodyGeo() {
  const parts = [
    [ball(1, 28, 20), SKIN, { p: [0, 0.3, -0.02], s: [0.295, 0.29, 0.265] }], [ball(1, 30, 22), BELLY, { p: [0, 0.28, 0.075], s: [0.205, 0.22, 0.212] }],
    [tube([[0, 0.45, -0.02], [0, 0.6, 0.0], [0, 0.72, 0.03]], [0.18, 0.135, 0.13], 10, 14), SKIN], [ball(1, 14, 10), BELLY, { p: [0, 0.56, 0.085], s: [0.09, 0.13, 0.06] }],
    ...[0.2, 0.29, 0.38].map(y => [ring(0.12, 0.007, 16, 5, Math.PI * 0.8), '#e9c884', { p: [0, y + 0.03, 0.262 - Math.abs(y - 0.29) * 0.4], r: [0, 0, Math.PI * 1.1] }]),
    ...[[0.5, -0.17, 0.13], [0.37, -0.27, 0.14], [0.22, -0.29, 0.12]].map(([y, z, h]) => [cone(0.05, h, 8), SPIKE, { p: [0, y, z], r: [-1.1 - (0.5 - y) * 1.6, 0, 0] }]),
  ];
  for (const k of [-1, 1]) {
    parts.push([ball(1, 18, 12), SKIN, { p: [k * 0.2, 0.12, 0.12], s: [0.12, 0.12, 0.17] }], [ball(1, 14, 10), DARK, { p: [k * 0.2, 0.05, 0.24], s: [0.09, 0.055, 0.1] }]);
    parts.push([tube([[k * 0.23, 0.43, 0.09], [k * 0.29, 0.34, 0.2], [k * 0.2, 0.31, 0.29]], [0.055, 0.05, 0.046], 10, 10), BONE]);
    for (const j of [-1, 0, 1]) parts.push([cone(0.016, 0.045, 6), HORN, { p: [k * 0.2 + j * 0.045, 0.035, 0.335], r: [Math.PI / 2, 0, 0] }]);
  }
  return build(parts);
}
const tailGeo = () => build([
  [tube([[0, 0.12, -0.18], [0.2, 0.07, -0.36], [0.44, 0.08, -0.26], [0.55, 0.15, 0.02], [0.47, 0.3, 0.2]], [0.13, 0.105, 0.08, 0.055, 0.03], 26, 12), SKIN],
  [slab(s => { s.moveTo(0, 0); s.quadraticCurveTo(0.17, 0.0, 0.13, 0.13); s.quadraticCurveTo(0.05, 0.16, 0, 0.27); s.quadraticCurveTo(-0.05, 0.16, -0.13, 0.13); s.quadraticCurveTo(-0.17, 0.0, 0, 0); }, 0.03, 0.014), SPIKE, { p: [0.47, 0.27, 0.19], r: [0.25, 0.1, 0.05] }],
  ...[[0.3, 0.17, -0.34], [0.46, 0.18, -0.2], [0.55, 0.22, 0]].map(([x, y, z]) => [cone(0.034, 0.09, 8), SPIKE, { p: [x, y, z] }]),
]);
function wingGeo() {
  return build([
    [slab(s => { s.moveTo(0, 0); s.quadraticCurveTo(0.16, 0.36, 0.52, 0.42); s.quadraticCurveTo(0.44, 0.28, 0.5, 0.12); s.quadraticCurveTo(0.36, 0.16, 0.33, -0.03); s.quadraticCurveTo(0.2, 0.05, 0.14, -0.1); s.quadraticCurveTo(0.08, -0.02, 0, 0); }, 0.018, 0.01), WING],
    [tube([[0, 0, 0.01], [0.17, 0.31, 0.01], [0.54, 0.44, 0.01]], [0.038, 0.032, 0.014], 14, 8), BONE], [tube([[0.17, 0.31, 0.012], [0.34, 0.24, 0.012], [0.5, 0.13, 0.012]], [0.022, 0.018, 0.01], 10, 7), BONE], [tube([[0.17, 0.31, 0.012], [0.25, 0.14, 0.012], [0.33, -0.02, 0.012]], [0.022, 0.018, 0.01], 10, 7), BONE], [cone(0.022, 0.07, 7), HORN, { p: [0.15, 0.34, 0.01], r: [0, 0, 0.4] }],
  ]);
}
function nestGeo() {
  const parts = []; const wood = ['#8a4e25', '#a4622f', '#6f3b1b', '#b97a3f'];
  for (let k = 0; k < 46; k++) { const a = k * 2.399, R = 0.4 + (k % 5) * 0.014, y = 0.03 + (k % 4) * 0.045; parts.push([cyl(0.017, 0.022, 0.34, 6), wood[k % 4], { p: [Math.sin(a) * R, y, Math.cos(a) * R], r: [Math.PI / 2, 0, -a + Math.PI / 2 + ((k * 7) % 5 - 2) * 0.14] }]); }
  for (let k = 0; k < 16; k++) { const a = k * 1.9, R = 0.26 + (k % 3) * 0.07; parts.push([cyl(0.05, 0.05, 0.014, 14), k % 3 ? '#ffc42e' : '#ffdf73', { p: [Math.sin(a) * R, 0.05 + (k % 4) * 0.02, Math.cos(a) * R], r: [(k % 5 - 2) * 0.2, 0, (k % 3 - 1) * 0.3] }]); }
  return build(parts);
}

export function createDragon(material) {
  const g = new THREE.Group(), all = new THREE.Group(), neck = new THREE.Group(); g.add(all);
  const mesh = (geo, parent) => { const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  mesh(bodyGeo(), all); const tail = mesh(tailGeo(), all); neck.position.set(0, 0.8, 0.07); all.add(neck); mesh(headGeo(), neck);
  const wings = [-1, 1].map(k => { const p = new THREE.Group(); p.position.set(k * 0.13, 0.5, -0.15); all.add(p); const m = mesh(wingGeo(), p); m.scale.x = k; if (k < 0) m.material = material.clone(), m.material.side = THREE.DoubleSide; return p; });
  const nest = mesh(nestGeo(), new THREE.Group()).parent; g.add(nest);
  let flap = 0, lift = 0, duck = 0, joy = 0; const to = { flap: 0, lift: 0, duck: 0, joy: 0 };
  return {
    group: g, nest, body: all, to,
    /** Vero se si sta muovendo davvero, non solo respirando. */
    get busy() { return Math.abs(lift - to.lift) + Math.abs(duck - to.duck) + joy > 0.01; },
    mouth(out) { return neck.localToWorld(out.set(0, -0.05, 0.36)); },
    update(t, dt, calm) {
      const f = 1 - Math.exp(-dt * 5); flap += (to.flap - flap) * f; lift += (to.lift - lift) * f; duck += (to.duck - duck) * f; joy += (to.joy - joy) * f; if (calm) { flap = 0; joy = 0; }
      const br = calm ? 0 : Math.sin(t * 2.1); const beat = Math.sin(t * (9 + flap * 5));
      all.position.y = 0.05 + lift * (1.05 + (calm ? 0 : Math.sin(t * 5) * 0.07)) - duck * 0.12; all.position.z = -lift * 0.35; all.scale.set(1 + br * 0.008 + duck * 0.06, (1 + br * 0.015) * (1 - duck * 0.55), 1 + duck * 0.06);
      wings.forEach((w, i) => { const k = i ? 1 : -1; w.rotation.set(-0.12, k * (-0.5 + 0.25 * lift), k * (0.12 + br * 0.03 + flap * (0.15 + beat * 0.62))); });
      neck.rotation.set(calm ? 0 : br * 0.03 - joy * 0.22 + Math.sin(t * 8) * joy * 0.1, calm ? 0 : Math.sin(t * 0.55) * 0.3 * (1 - joy), calm ? 0 : Math.sin(t * 0.8) * 0.05 + Math.sin(t * 6) * joy * 0.12);
      tail.rotation.y = calm ? 0 : Math.sin(t * 1.3) * 0.1 + Math.sin(t * 9) * joy * 0.18;
    },
  };
}
