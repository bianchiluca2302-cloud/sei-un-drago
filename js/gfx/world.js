// Tabellone 3D: il tavolo della taverna, la spirale a gradini, pedine che saltano, dado vero, drago nel nido.
// Stessa interfaccia di flat.js. Si disegna solo quando qualcosa si muove, il resto del tempo va a passo lento.
import { PATH, CELLS, COLS, ROWS, GOAL } from '../engine/board.js';
import { THREE, build, ball, cyl, roundedBox } from './shapes.js';
import { toyLight, toyMaterial } from './look.js';
import { COLORS, WALL, toward, drawPath, fontsReady } from './tiles.js';
import { slots, crowd } from './slots.js';
import { pawnGeometry } from './pawns.js';
import { createDragon } from './dragon.js';
import { createScenery } from './scenery.js';
import { play } from '../app/sound.js';

const FLOOR = -0.8, RISE = 0.0085, SIZE = 0.998, EDGE = 0.085, FOV = 30, TAN = Math.tan(FOV * Math.PI / 360), DIE = 0.8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = k => k * k * (3 - 2 * k), sleep = ms => new Promise(r => setTimeout(r, ms)), breathe = () => sleep(0); // si costruisce a pezzi: intanto l'interfaccia risponde
const cell = i => { const p = PATH[clamp(i | 0, 0, GOAL)]; return { x: p.x - (COLS - 1) / 2, y: Math.max(0, i) * RISE, z: (ROWS - 1) / 2 - p.y }; };
/** Tiene l'inquadratura sul tabellone: niente mezzo schermo di tavolo quando la pedina e' in un angolo. */
const keep = (c, half, size) => { const lim = size + 0.4 - half; return lim <= 0 ? 0 : clamp(c, -lim, lim); };

function tileMesh() {
  // lo stesso foglio del 2D: una corsia continua, con il muro nero e le frecce
  const sheet = document.createElement('canvas'); sheet.width = COLS * 256; sheet.height = ROWS * 256; drawPath(sheet.getContext('2d'), 256, 256 * EDGE);
  const atlas = new THREE.CanvasTexture(sheet); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8;
  const geo = roundedBox(SIZE, 1.3, SIZE, 0.012, 1); geo.translate(0, -0.65, 0); const n = CELLS.length;
  const tile = new Float32Array(n * 2), side = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) { tile[i * 2] = PATH[i].x; tile[i * 2 + 1] = PATH[i].y; c.set(COLORS[CELLS[i].g].b).lerp(new THREE.Color(COLORS[CELLS[i].g].a), 0.35).toArray(side, i * 3); }
  geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tile, 2)); geo.setAttribute('aSide', new THREE.InstancedBufferAttribute(side, 3));
  const mat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.42, metalness: 0, envMapIntensity: 0.5 });
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aTile; attribute vec3 aSide; varying vec2 vT; varying vec3 vSide; varying float vTop;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvT = vec2((aTile.x + .5 + position.x / ${SIZE.toFixed(4)}) / ${COLS}., (aTile.y + .5 - position.z / ${SIZE.toFixed(4)}) / ${ROWS}.); vSide = aSide; vTop = smoothstep(.45, .85, normal.y);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vT; varying vec3 vSide; varying float vTop;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb = mix(vSide, texture2D(map, vT).rgb, vTop);');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh;
}

/** I muri tra una corsia e l'altra, in rilievo: mezzo per casella, dalla parte dove non si passa. */
function wallMesh() {
  const at = [];
  for (let i = 0; i < CELLS.length; i++) {
    const c = cell(i), open = toward(i, i - 1) + toward(i, i + 1), o = 0.5 - EDGE / 2;
    for (const [k, x, z, w, d] of [['l', -o, 0, EDGE, 1], ['r', o, 0, EDGE, 1], ['t', 0, -o, 1, EDGE], ['b', 0, o, 1, EDGE]]) if (!open.includes(k)) at.push([c.x + x, c.y, c.z + z, w, d]);
    for (const [a, b, x, z] of [['l', 't', -o, -o], ['r', 't', o, -o], ['r', 'b', o, o], ['l', 'b', -o, o]]) if (open.includes(a) && open.includes(b)) at.push([c.x + x, c.y, c.z + z, EDGE, EDGE]);
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.55, envMapIntensity: 0.4 }), at.length);
  const M = new THREE.Matrix4(); at.forEach(([x, y, z, w, d], k) => mesh.setMatrixAt(k, M.makeScale(w, 0.3, d).setPosition(x, y - 0.06, z)));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh;
}

const SIDES = { 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0] };
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
function dieGeometry() {
  const parts = [[roundedBox(DIE, DIE, DIE, 0.12, 4), '#fffdf7']];
  for (const [n, N] of Object.entries(SIDES)) { const k = N.findIndex(Boolean), u = (k + 1) % 3, v = (k + 2) % 3; for (const [a, b] of PIPS[n]) { const p = N.map(q => q * DIE * 0.496), s = [0, 0, 0]; p[u] += a * DIE * 0.25; p[v] += b * DIE * 0.25; s[k] = 0.014; s[u] = s[v] = n === '1' ? 0.095 : 0.066; parts.push([ball(1, 18, 12), n === '1' ? '#e2311a' : '#232126', { p, s }]); } }
  return build(parts);
}

export async function createWorld(host, { onCell, calm = false, me = null }) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !/[?&]soft/.test(location.search) });
  if (!gl) throw new Error('WebGL non disponibile');
  await fontsReady();
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.setClearColor('#7a4022');
  const steps = [2, 1.6, 1.3, 1].filter(v => v <= Math.max(1, devicePixelRatio || 1) + 0.01); if ((devicePixelRatio || 1) < 2 && devicePixelRatio > steps[0]) steps.unshift(devicePixelRatio);
  let gear = 0; renderer.setPixelRatio(steps[0]);
  await breathe(); const scene = new THREE.Scene(); const { sun } = toyLight(THREE, scene, renderer, { shadow: true });
  sun.position.set(-5, 10, 5.5); sun.shadow.mapSize.set(1536, 1536); Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 6.5, bottom: -6.5, near: 1, far: 26 }); sun.shadow.radius = 3; sun.shadow.normalBias = 0.025; sun.shadow.bias = -0.0004; sun.shadow.intensity = 0.72;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 60); const toy = toyMaterial(THREE);
  await breathe(); const tiles = tileMesh(); scene.add(tiles, wallMesh()); await breathe(); const scenery = createScenery(scene, toy, { floor: FLOOR });
  await breathe(); const dragon = createDragon(toy); const nest = cell(GOAL); dragon.group.position.set(nest.x, nest.y, nest.z); dragon.group.scale.setScalar(1.12); scene.add(dragon.group);
  const die = new THREE.Mesh(dieGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22 })); die.castShadow = true; die.visible = false; scene.add(die);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.035, 10, 44), new THREE.MeshBasicMaterial({ color: '#fff3a8', toneMapped: false })); halo.rotation.x = -Math.PI / 2; halo.visible = false; scene.add(halo);
  // monetine e scintille: una sola chiamata di disegno per tutte
  const SPARKS = 72, bits = Array.from({ length: SPARKS }, () => ({ life: 0 })); const sparks = new THREE.InstancedMesh(cyl(0.075, 0.075, 0.022, 14), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.1 }), SPARKS); sparks.frustumCulled = false; sparks.castShadow = false; scene.add(sparks);
  const tags = ['active', 'mine'].map(k => { const e = document.createElement('div'); e.className = 'tag3 ' + k; host.append(e); return e; });
  canvas.style.touchAction = 'none'; host.prepend(canvas);

  const pawns = new Map(), geos = new Map(), anims = new Set(), press = new Float32Array(CELLS.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), K = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), O = new THREE.Vector3(), tint = new THREE.Color();
  let S = null, who = null, wide = false, winner = null, top = 130, bottom = 130, W = 1, H = 1, raf = 0, last = 0, hot = 0, clock = 0, shown = false, asleep = false, dimmed = 0, dead = false, shake = 0, wave = -1, dirtyTiles = true, stale = true, slow = 0, seen = 0;
  let era = 0; // cambia quando lo stato salta: le animazioni rimaste a meta' si fermano li'
  const pan = { x: 0, z: 0 }; const goal = { x: 0, y: 0, z: 0, ppu: 40, el: 1.08, yaw: 0, cy: 0 }, eye = { ...goal };
  const geometry = w => { if (!geos.has(w)) geos.set(w, pawnGeometry(w)); return geos.get(w); };

  // ---------------------------------------------------------------- animazioni
  const wake = (ms = 900) => { hot = Math.max(hot, performance.now() + ms); if (!raf && shown && !asleep && !dead && dimmed < 2) { last = 0; raf = requestAnimationFrame(tick); } };
  const run = (ms, step) => new Promise(res => { const a = { t0: -1, ms, step, end() { if (!anims.delete(a)) return; clearTimeout(a.to); step(1); res(); } }; a.to = setTimeout(a.end, ms + 160); anims.add(a); wake(ms + 400); });
  const cut = () => { for (const a of [...anims]) a.end(); };
  const spark = (x, y, z, n, { up = 2.2, out = 1.3, colors = ['#ffc42e', '#ffe07a'], size = 1, life = 0.8 } = {}) => { if (calm) return; for (let k = 0; k < n; k++) { const b = bits.find(q => q.life <= 0); if (!b) return; const a = Math.random() * 6.283, r = out * (0.4 + Math.random() * 0.7); Object.assign(b, { x, y, z, vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: up * (0.6 + Math.random() * 0.7), life: life * (0.7 + Math.random() * 0.6), max: life, s: size * (0.6 + Math.random() * 0.7), r: Math.random() * 6, c: colors[k % colors.length] }); } wake(1200); };
  function drawSparks(dt) { let any = false; bits.forEach((b, i) => { if (b.life > 0) { any = true; b.life -= dt; b.vy -= 7.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += dt * 9; if (b.y < 0.03 && b.vy < 0 && Math.abs(b.x) < 5 && Math.abs(b.z) < 4.6) { b.y = 0.03; b.vy *= -0.4; b.vx *= 0.6; b.vz *= 0.6; } M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(new THREE.Euler(b.r, b.r * 0.7, 0)), K.setScalar(Math.max(0.001, b.s * Math.min(1, b.life / b.max * 2.5)))); tiles.parent && sparks.setColorAt(i, tint.set(b.c)); } else M.makeScale(0, 0, 0); sparks.setMatrixAt(i, M); }); sparks.instanceMatrix.needsUpdate = true; if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true; sparks.visible = any; return any; }
  function drawTiles(now) { let any = false; for (let i = 0; i < CELLS.length; i++) { const c = cell(i); let dy = 0; if (press[i] > 0) { any = true; press[i] = Math.max(0, press[i] - 0.055); dy -= Math.sin(press[i] * Math.PI) * 0.09; } if (wave >= 0) { const d = Math.hypot(c.x - nest.x, c.z - nest.z) * 0.11, k = (now - wave) / 1000 - d; if (k > 0 && k < 0.9) dy += Math.sin(k * 15) * Math.exp(-k * 4.5) * 0.2; } M.makeTranslation(c.x, c.y + dy, c.z); tiles.setMatrixAt(i, M); } if (wave >= 0) { any = true; if (now - wave > 2000) wave = -1; } tiles.instanceMatrix.needsUpdate = true; dirtyTiles = any; }
  const dip = i => { if (!calm) { press[i] = 1; dirtyTiles = true; } };

  // ---------------------------------------------------------------- camera
  function aim(jump) {
    const win = Math.max(130, H - top - bottom); goal.cy = top + win / 2; const p = pawns.get(who); goal.yaw = 0;
    if (winner) { goal.ppu = Math.min(W, win * 1.2) / 3.7; goal.el = 0.72; goal.x = nest.x; goal.y = nest.y + 0.75; goal.z = nest.z; }
    else if (wide || !p) { goal.ppu = Math.min(W / 9.9, win / 8.3); goal.el = 1.1; goal.x = 0; goal.y = 0.3; goal.z = 0; }
    else { goal.ppu = Math.min(W, win * 1.45) / 4.3; goal.el = 0.82; goal.x = keep(p.x + pan.x, W / goal.ppu / 2, COLS / 2); goal.z = keep(p.z - 0.12 + pan.z, win / goal.ppu / Math.sin(goal.el) / 2, ROWS / 2); goal.y = p.ground; }
    if (jump || calm) Object.assign(eye, goal); wake(1100);
  }
  function lens(dt) {
    const f = 1 - Math.exp(-dt * (winner ? 2.6 : 5.2)); let off = 0; for (const k in goal) { const d = goal[k] - eye[k]; off += Math.abs(d) * (k === 'ppu' || k === 'cy' ? 0.05 : 1); eye[k] += d * f; }
    const yaw = eye.yaw + (winner && !calm ? Math.sin(clock * 0.5) * 0.35 : 0), d = H / (2 * TAN * eye.ppu); let x = eye.x, z = eye.z, y = eye.y;
    if (shake > 0.001) { x += Math.sin(clock * 61) * shake; y += Math.sin(clock * 73) * shake * 0.6; shake *= Math.exp(-dt * 5); off = 1; }
    camera.position.set(x + Math.sin(yaw) * Math.cos(eye.el) * d, y + Math.sin(eye.el) * d, z + Math.cos(yaw) * Math.cos(eye.el) * d); camera.near = Math.max(0.5, d - 13); camera.far = d + 30; camera.aspect = W / H; camera.setViewOffset(W, H, 0, H / 2 - eye.cy, W, H); camera.lookAt(x, y, z); camera.updateMatrixWorld();
    return off > 0.004;
  }

  // ---------------------------------------------------------------- pedine
  const spot = (id, pos) => { const list = crowd(S.players.map(p => ({ id: p.id, pos: p.id === id ? pos : pawns.get(p.id)?.pos ?? p.pos }))).get(pos) || [id]; const o = slots(list.length)[Math.max(0, list.indexOf(id))], c = cell(pos), s = pos === GOAL ? 0.62 * Math.max(0.6, o.s) : o.s * 0.84; return { x: c.x + o.x, z: c.z + (pos === GOAL ? 0.3 : 0.02) + o.y, y: c.y + (pos === GOAL ? 0.1 : 0), s }; };
  const place = (p, o) => { p.x = o.x; p.y = p.ground = o.y; p.z = o.z; p.s = o.s; p.m.position.set(o.x, o.y, o.z); p.m.scale.setScalar(o.s); };
  const settle = (ms = 0) => { for (const [id, p] of pawns) { if (p.moving) continue; const o = spot(id, p.pos); if (!ms || calm) place(p, o); else if (Math.abs(o.x - p.x) + Math.abs(o.z - p.z) + Math.abs(o.s - p.s) > 0.01) { const a = { x: p.x, y: p.y, z: p.z, s: p.s }; run(ms, k => { if (p.moving) return; const e = smooth(k); place(p, { x: lerp(a.x, o.x, e), y: lerp(a.y, o.y, e), z: lerp(a.z, o.z, e), s: lerp(a.s, o.s, e) }); }); } } };
  const hop = (p, o, ms, high, spin = 0) => { const a = { x: p.x, y: p.y, z: p.z, s: p.s }, turn = clamp(Math.atan2(o.x - a.x, 2.2) * 1.1, -0.6, 0.6); return run(ms, k => {
    const q = k < 0.14 ? k / 0.14 : k > 0.86 ? (1 - k) / 0.14 : 1, sq = 1 - (1 - q) * 0.2 * (calm ? 0 : 1), u = clamp((k - 0.08) / 0.84, 0, 1), e = lerp(u, smooth(u), 0.4);
    p.x = lerp(a.x, o.x, e); p.z = lerp(a.z, o.z, e); p.s = lerp(a.s, o.s, e); p.ground = lerp(a.y, o.y, e); p.y = p.ground + Math.sin(Math.PI * u) * high; p.m.position.set(p.x, p.y, p.z); p.m.scale.set(p.s * (2 - sq), p.s * sq * (1 + Math.sin(Math.PI * u) * 0.08), p.s * (2 - sq)); p.m.rotation.set(0, turn * Math.sin(Math.PI * k) + spin * smooth(u), 0); if (k === 1) { p.m.rotation.y = 0; place(p, o); } aim();
  }); };
  /** Il drago si abbassa quando nasconderebbe la pedina di turno, si alza in volo quando qualcuno arriva al nido. */
  const mood = () => { const p = pawns.get(who); dragon.to.duck = !winner && p && p.z < nest.z - 0.3 && p.z > nest.z - 2.3 && Math.abs(p.x - nest.x) < 1 ? 1 : 0; const on = [...pawns.values()].some(q => q.pos === GOAL); dragon.to.lift = on ? 1 : 0; dragon.to.flap = on ? 1 : 0; dragon.to.joy = winner ? 1 : 0; };

  // ---------------------------------------------------------------- fotogramma
  function frame(now, dt) {
    clock += dt; for (const a of [...anims]) { if (a.t0 < 0) a.t0 = now; const k = (now - a.t0) / a.ms; if (k >= 1) a.end(); else a.step(Math.max(0, k)); }
    if (dirtyTiles) { drawTiles(now); stale = true; } const flying = drawSparks(dt), moving = lens(dt); dragon.update(clock, dt, calm); scenery.update(clock, calm);
    const p = pawns.get(who); halo.visible = !!p && !winner && S?.phase === 'play'; if (halo.visible) { const b = calm ? 0 : Math.sin(clock * 4); halo.position.set(p.x, p.ground + 0.03, p.z); halo.scale.setScalar(p.s * (1.12 + b * 0.05)); if (!p.moving && !calm) p.m.scale.set(p.s * (1 - b * 0.012), p.s * (1 + b * 0.022), p.s * (1 - b * 0.012)); }
    if (anims.size || dragon.busy || stale) { renderer.shadowMap.needsUpdate = true; stale = anims.size > 0 || dragon.busy; }
    renderer.render(scene, camera); const a = label(tags[0], who, true); label(tags[1], me === who ? null : me, false, a); return flying || moving || anims.size > 0 || dragon.busy;
  }
  /** Il nome sopra alla pedina. Se due nomi si toccano, il proprio sale. */
  function label(e, id, active, other) {
    const p = pawns.get(id); if (!p || winner || wide && !active) { e.style.opacity = 0; return null; } const text = id === me ? 'Tu' : S.players.find(q => q.id === id)?.name || ''; if (e.textContent !== text) e.textContent = text;
    O.set(p.x, p.y + p.s * 1.12, p.z).project(camera); const x = (O.x + 1) / 2 * W, w = text.length * 5 + 14; let y = (1 - O.y) / 2 * H; if (other && Math.abs(x - other.x) < w + other.w && Math.abs(y - other.y) < 27) y = other.y - 28; e.style.opacity = x < 6 || x > W - 6 || y < top + 14 || y > H - 20 ? 0 : 1; e.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; return { x, y, w };
  }
  let recovering = false;
  function recover(error) {
    if (dead || recovering) return;
    recovering = true;
    cancelAnimationFrame(raf);
    raf = 0;
    if (error) console.warn('Ripristino del tabellone 3D', error);
    api.onLost?.();
  }
  function tick(now) {
    if (dead || recovering) return;
    if (gl.isContextLost()) return recover();
    try { updateFrame(now); }
    catch (error) { recover(error); }
  }
  function updateFrame(now) {
    raf = 0; if (dead || !shown || asleep || dimmed >= 2 || gl.isContextLost()) return; raf = requestAnimationFrame(tick); const gap = now < hot || anims.size ? 0 : dimmed || calm ? 90 : 40; if (last && now - last < gap - 4) return;
    const dt = last ? Math.min(0.06, (now - last) / 1000) : 0.016; const busy = frame(now, dt); if (busy) hot = Math.max(hot, now + 60);
    // se il telefono non ce la fa si abbassa la definizione, poi si rinuncia alle ombre
    if (last && !gap && now - last < 400) { slow = slow * 0.94 + (now - last) * 0.06; if (++seen > 50 && slow > 27 && gear <= steps.length) { seen = 0; slow = 16; gear++; if (gear < steps.length) { renderer.setPixelRatio(steps[gear]); renderer.setSize(W, H, false); } else { sun.castShadow = false; } } } last = now;
  }

  // ---------------------------------------------------------------- dita: tocco = leggi la casella, trascina = guardati intorno
  let down = null;
  canvas.addEventListener('pointerdown', e => { if (!e.isPrimary) return; const p = pawns.get(who); down = { x: e.clientX, y: e.clientY, px: p ? goal.x - p.x : 0, pz: p ? goal.z - p.z + 0.12 : 0, t: performance.now(), far: false }; }); // si parte da quello che si vede, non da dove sta la pedina
  canvas.addEventListener('pointermove', e => { if (!down || !e.isPrimary || wide || winner) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (!down.far && Math.hypot(dx, dy) < 9) return; down.far = true; const p = pawns.get(who); if (!p) return; const hx = COLS / 2 + Math.abs(p.x), hz = ROWS / 2 + Math.abs(p.z); pan.x = clamp(down.px - dx / eye.ppu, -hx, hx); pan.z = clamp(down.pz - dy / eye.ppu / Math.sin(eye.el), -hz, hz); aim(); });
  const up = e => { const d = down; down = null; if (!d || d.far || e.type === 'pointercancel' || performance.now() - d.t > 700) return; const r = canvas.getBoundingClientRect(); const a = new THREE.Vector3((e.clientX - r.left) / W * 2 - 1, 1 - (e.clientY - r.top) / H * 2, 0.5).unproject(camera).sub(camera.position); let best = -1, near = 1e9; for (let i = 0; i <= GOAL; i++) { const c = cell(i), t = (c.y - camera.position.y) / a.y, x = camera.position.x + a.x * t, z = camera.position.z + a.z * t; if (t > 0 && t < near && Math.abs(x - c.x) < 0.5 && Math.abs(z - c.z) < 0.5) { near = t; best = i; } } if (best >= 0) onCell(best); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); recover(); });

  // ---------------------------------------------------------------- dado
  const faceUp = v => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...SIDES[v]), UP);
  const ground = (x, z) => { let y = FLOOR + 0.53; for (let i = 0; i <= GOAL; i++) { const c = cell(i); if (Math.abs(x - c.x) < 0.8 && Math.abs(z - c.z) < 0.8) y = Math.max(y, c.y); } return y; };
  /** Dove cade il dado: dentro l'inquadratura, lontano da pedine e drago. */
  const landing = () => { const at = pawns.get(who) || { x: 0, z: 0 }; let best = null, score = -1e9; for (let a = 0; a < 40; a++) { const x = goal.x + (a % 8 - 3.5) * 0.36, z = goal.z + (Math.floor(a / 8) - 1.6) * 0.5; let s = -Math.hypot(x - goal.x, z - goal.z - 0.3) * 0.5; for (const p of [...pawns.values(), at]) { const d = Math.hypot(x - p.x, z - p.z); if (d < 0.85) s -= (0.85 - d) * 9; } const n = Math.hypot(x - nest.x, z - nest.z); if (n < 1.15) s -= (1.15 - n) * 9; if (s > score) { score = s; best = { x, z }; } } return best; };
  let spinning = null;
  const show = b => { die.visible = b; stale = true; if (b) die.scale.setScalar(1); };
  const api = {
    kind: 'world', get me() { return me; }, set me(v) { me = v; },
    setState(s) { era++; cut(); S = s; winner = s.phase === 'end' ? s.win : null; who = s.win || s.turn; pan.x = pan.z = 0; for (const p of s.players) { const q = pawns.get(p.id); if (q) { q.pos = p.pos; q.moving = false; } } spinning = null; show(false); api.sync(s); settle(); aim(true); mood(); },
    sync(s) {
      S = s; const ids = new Set(s.players.map(p => p.id)); for (const [id, p] of pawns) if (!ids.has(id)) { scene.remove(p.m); pawns.delete(id); }
      for (const p of s.players) { const w = p.pawn || 'uovo'; let q = pawns.get(p.id); if (!q) { const m = new THREE.Mesh(geometry(w), toy); m.castShadow = true; m.receiveShadow = true; scene.add(m); q = { m, w, pos: p.pos, x: 0, y: 0, z: 0, s: 1, ground: 0, fresh: true }; pawns.set(p.id, q); } else if (q.w !== w) { q.w = w; q.m.geometry = geometry(w); } q.pos = p.pos; }
      for (const [id, p] of pawns) if (p.fresh) { p.fresh = false; place(p, spot(id, p.pos)); } settle(220); stale = true; mood(); wake();
    },
    turn(id) { who = id; pan.x = pan.z = 0; aim(); mood(); },
    async walk(id, f, t) { const p = pawns.get(id), now = era; if (!p) return; who = id; pan.x = pan.z = 0; p.moving = true; const dir = t > f ? 1 : -1; let n = 0; for (let i = f; i !== t;) { i += dir; p.pos = i; mood(); await hop(p, spot(id, i), calm ? 70 : 250, calm ? 0 : 0.46); if (era !== now || !pawns.has(id)) return; play('step', n++); dip(i); if (i === t) spark(p.x, p.y + 0.05, p.z, 7, { up: 1.5, out: 1.2, colors: ['#ffffff', '#fff3a8'], size: 0.7, life: 0.5 }); } p.moving = false; settle(200); await sleep(calm ? 60 : 240); },
    async fly(id, f, t) { const p = pawns.get(id), now = era; if (!p) return; who = id; pan.x = pan.z = 0; p.moving = true; play('fly'); p.pos = t; mood(); const o = spot(id, t); const trail = calm ? 0 : setInterval(() => spark(p.x, p.y + 0.35, p.z, 2, { up: 0.6, out: 0.5, size: 0.7, life: 0.5 }), 70); await hop(p, o, calm ? 90 : 980, calm ? 0 : 1.9, (t > f ? 1 : -1) * Math.PI * 2); clearInterval(trail); if (era !== now || !pawns.has(id)) return; p.moving = false; play('land'); dip(t); if (!calm) shake = 0.05; spark(p.x, p.y + 0.05, p.z, 12, { up: 2, out: 1.6 }); settle(200); await sleep(calm ? 60 : 300); },
    /** Il numero arriva dalla rete tra un attimo: intanto il dado si agita in aria. */
    spin() { if (calm || spinning) return; const s = spinning = { x: goal.x, z: goal.z + 1.1, a: 0 }; show(true); const go = () => { if (spinning !== s) return; run(700, k => { if (spinning !== s) return; const t = s.a + k * 0.7; die.position.set(s.x + Math.sin(t * 13) * 0.13, goal.y + 1.35 + Math.sin(t * 17) * 0.12, s.z + Math.cos(t * 11) * 0.1); die.rotation.set(t * 11, t * 7, t * 5); die.scale.setScalar(Math.min(1, t * 6)); }).then(() => { s.a += 0.7; if (s.a < 6) go(); else if (spinning === s) { spinning = null; show(false); } }); }; go(); },
    async roll(v, id, rest) {
      const now = era, from = spinning ? die.position.clone() : new THREE.Vector3(goal.x - 0.9, goal.y + 1.5, goal.z + 3.2); const q0 = spinning ? die.quaternion.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(1, 2, 0.5)); spinning = null; const e = landing(), end = new THREE.Quaternion().setFromAxisAngle(UP, (Math.random() - 0.5) * 0.7).multiply(faceUp(v)), y1 = ground(e.x, e.z) + DIE / 2; show(true);
      const over = () => { rest?.(); for (const k of [-1, 1]) spark(e.x + k * 0.5, y1 - 0.2, e.z + 0.1, 4, { up: 1.3, out: 0.9, size: 0.8, life: 0.6 }); };
      if (calm) { die.position.set(e.x, y1, e.z); die.quaternion.copy(end); wake(); over(); await sleep(900); if (era === now) { show(false); wake(); } return; }
      const dx = e.x - from.x, dz = e.z - from.z, axis = new THREE.Vector3(dz, 0, -dx).normalize(), hit = [0.4, 0.68, 0.87, 1], high = [0, 0.75, 0.26, 0.06]; let n = 0; const q = new THREE.Quaternion();
      await run(1250, k => {
        const g = 1 - (1 - k) ** 1.7, i = Math.max(0, hit.findIndex(h => k <= h)), a = i ? hit[i - 1] : 0, u = (k - a) / (hit[i] - a); die.position.x = from.x + dx * g; die.position.z = from.z + dz * g; const gy = lerp(ground(die.position.x, die.position.z) + DIE / 2, y1, k);
        die.position.y = i ? gy + 4 * high[i] * u * (1 - u) + (k < 0.98 ? 0.03 * (1 - k) : 0) : lerp(from.y, gy, u * u); const left = (1 - k) ** 1.5 * 15; q.setFromAxisAngle(axis, -left).multiply(end); die.quaternion.copy(q); if (k < 0.12) die.quaternion.slerpQuaternions(q0, q, k / 0.12); die.scale.setScalar(1);
        while (n < 3 && k >= hit[n]) { play('knock', n); shake = 0.05 / (n + 1); spark(die.position.x, gy - DIE / 2 + 0.04, die.position.z, 5 - n, { up: 1.2, out: 1.3, colors: ['#ffffff', '#fff1c4'], size: 0.6, life: 0.4 }); n++; }
      });
      if (era !== now) return; over(); await run(190, k => die.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.16)); await sleep(620); if (era !== now) return; await run(150, k => die.scale.setScalar(Math.max(0.01, 1 - k))); if (era === now) { show(false); wake(); }
    },
    async win(id) { who = id; winner = id; wide = false; pan.x = pan.z = 0; aim(); mood(); if (!calm) { for (let k = 0; k < 6; k++) setTimeout(() => !dead && winner && spark(nest.x + (Math.random() - 0.5), nest.y + 0.3, nest.z + (Math.random() - 0.5) * 0.6, 14, { up: 4.2, out: 1.6, life: 1.3, size: 1.15 }), 250 + k * 420); } await sleep(calm ? 1200 : 3200); },
    overview(b) { wide = b; pan.x = pan.z = 0; aim(); },
    dim(v) { const n = Number(v) || 0; if (n === dimmed) return; dimmed = n; if (n < 2) wake(); },
    quake() { if (calm) return; wave = performance.now(); shake = 0.16; dirtyTiles = true; dragon.to.flap = 1; setTimeout(mood, 900); wake(2200); },
    insets(a, b) { if (a === top && b === bottom) return; top = a; bottom = b; aim(); },
    show(b) { shown = b; host.classList.toggle('lit', b); if (b) { api.resize(); stale = true; wake(); } },
    awake(b) { asleep = !b; if (b) { stale = true; wake(); } },
    resize() { W = host.clientWidth || innerWidth; H = host.clientHeight || innerHeight; renderer.setSize(W, H, false); canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; aim(true); },
    /** Per le prove: dove si vede una casella sullo schermo, e se le pedine sono al loro posto. */
    where(i) { const c = cell(i); O.set(c.x, c.y, c.z).project(camera); return { x: (O.x + 1) / 2 * W, y: (1 - O.y) / 2 * H }; },
    stats() { const N = Object.keys(SIDES).map(n => [n, new THREE.Vector3(...SIDES[n]).applyQuaternion(die.quaternion).y]).sort((a, b) => b[1] - a[1])[0]; return { dado: +N[0], dritto: N[1] > 0.999, posti: Object.fromEntries([...pawns].map(([id, p]) => { const o = spot(id, p.pos); return [id, Math.hypot(o.x - p.x, o.z - p.z, o.y - p.y) < 0.02 ? p.pos : `${p.pos}?`]; })), ...renderer.info.render, geometrie: renderer.info.memory.geometries, texture: renderer.info.memory.textures, passo: steps[gear] || 0, ms: Math.round(slow * 10) / 10 }; },
    dispose() { if (dead) return; dead = true; era++; cancelAnimationFrame(raf); cut(); scene.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); scene.environment?.dispose(); renderer.dispose(); canvas.remove(); tags.forEach(e => e.remove()); host.classList.remove('lit'); },
  };
  try {
    drawTiles(0); drawSparks(0); api.resize(); await breathe();
    renderer.compile(scene, camera); await breathe();
    if (recovering || gl.isContextLost()) throw new Error('WebGL perso durante la preparazione');
    return api;
  } catch (error) {
    try { api.dispose(); } catch { /* La vista 2D ripulisce il contenitore. */ }
    throw error;
  }
}
