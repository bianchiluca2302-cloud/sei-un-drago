// Mattoncini per le figure procedurali: ogni oggetto diventa una sola geometria con i colori nei vertici,
// quindi si disegna con una chiamata sola e lo stesso materiale lucido per tutti.

import * as THREE from '../../vendor/three-0.170.0.min.js';
export { THREE };

export function roundedBox(w, h, d, r, seg = 3) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1).toNonIndexed();
  const p = g.attributes.position, n = g.attributes.normal;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
  const hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r;
  // le suddivisioni vanno concentrate sui bordi arrotondati
  const snap = (x, half, inner) => { const k = Math.abs(x) / half; const t = Math.round(k * (seg * 2 + 1)); const s = Math.sign(x) || 1; if (t <= 1) return s * inner; const a = (t - 1) / (seg * 2) * Math.PI / 4; return s * (inner + r * Math.tan(a)); };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.set(snap(v.x, w / 2, hw), snap(v.y, h / 2, hh), snap(v.z, d / 2, hd));
    c.set(THREE.MathUtils.clamp(v.x, -hw, hw), THREE.MathUtils.clamp(v.y, -hh, hh), THREE.MathUtils.clamp(v.z, -hd, hd));
    q.subVectors(v, c);
    if (q.lengthSq() < 1e-10) q.fromBufferAttribute(n, i);
    q.normalize();
    p.setXYZ(i, c.x + q.x * r, c.y + q.y * r, c.z + q.z * r);
    n.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
}

/** Tubo che segue dei punti con raggio variabile: code, tentacoli, corna, ciuffi. */
export function tube(points, radii, rings = 14, sides = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(rings, false);
  const pos = [], nor = [], idx = [];
  const at = t => { const x = t * (radii.length - 1); const i = Math.min(radii.length - 2, Math.floor(x)); return radii[i] + (radii[i + 1] - radii[i]) * (x - i); };
  for (let i = 0; i <= rings; i++) {
    const t = i / rings; const c = curve.getPointAt(t); const r = at(t);
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * Math.PI * 2;
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a));
      nor.push(n.x, n.y, n.z); pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
    }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) { const a = i * (sides + 1) + k, b = a + sides + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  // tappi
  for (const [ring, dir] of [[0, -1], [rings, 1]]) {
    const c = curve.getPointAt(ring / rings), t = frames.tangents[ring], base = pos.length / 3;
    pos.push(c.x + t.x * dir * at(ring / rings) * 0.6, c.y + t.y * dir * at(ring / rings) * 0.6, c.z + t.z * dir * at(ring / rings) * 0.6); nor.push(t.x * dir, t.y * dir, t.z * dir);
    for (let k = 0; k < sides; k++) { const a = ring * (sides + 1) + k; if (dir > 0) idx.push(a, a + 1, base); else idx.push(a + 1, a, base); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}

export const ball = (r = 1, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
export const cyl = (a, b, h, s = 24) => new THREE.CylinderGeometry(a, b, h, s);
export const cone = (r, h, s = 20) => new THREE.ConeGeometry(r, h, s);
export const ring = (R, r, a = 28, b = 10, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, b, a, arc);
export const lathe = (pts, s = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), s);

/** Sagoma piatta con spessore e bordi smussati, da punti [x, y] con curve facoltative. */
export function slab(draw, depth, bevel = 0.02) {
  const s = new THREE.Shape(); draw(s);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), N = new THREE.Matrix3(), V = new THREE.Vector3(), C = new THREE.Color();
/** Unisce pezzi [geometria, colore, { p, r, s }] in una geometria unica. */
export function build(parts) {
  let count = 0;
  const geos = parts.map(([g]) => { const x = g.index ? g.toNonIndexed() : g; count += x.attributes.position.count; return x; });
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
  let o = 0;
  parts.forEach(([, color, t = {}], k) => {
    const g = geos[k]; const s = t.s ?? 1;
    M.compose(new THREE.Vector3(...(t.p || [0, 0, 0])), Q.setFromEuler(E.set(...(t.r || [0, 0, 0]))), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    N.getNormalMatrix(M); C.set(color);
    const P = g.attributes.position, R = g.attributes.normal; const flip = M.determinant() < 0;
    for (let i = 0; i < P.count; i++, o += 3) {
      const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i;
      V.fromBufferAttribute(P, j).applyMatrix4(M); pos[o] = V.x; pos[o + 1] = V.y; pos[o + 2] = V.z;
      V.fromBufferAttribute(R, j).applyMatrix3(N).normalize(); nor[o] = V.x; nor[o + 1] = V.y; nor[o + 2] = V.z;
      col[o] = C.r; col[o + 1] = C.g; col[o + 2] = C.b;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
