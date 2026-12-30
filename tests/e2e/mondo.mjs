// Il tabellone 3D dentro alla partita: facce del dado, tocchi, salti di stato, grafica persa, telefoni senza WebGL.
// Uso: node tests/e2e/mondo.mjs [parte del nome]
import { mkdirSync } from 'node:fs';
import { Table, check, wait } from './lib.mjs';
const only = process.argv[2]; const out = 'tests/e2e/out/mondo'; mkdirSync(out, { recursive: true }); let bad = 0, good = 0;
const prova = async (name, { names = ['Marco', 'Giulia'], open = {}, ctx = {} }, fn) => {
  if (only && !name.includes(only)) return; const t = await Table.open(open); const t0 = Date.now();
  try { await t.lobby(names, undefined, ctx); await t.seats(t.phones, t.phones[0]); await t.start(); const note = await fn(t, ...t.phones); check(!t.errors.length, 'console pulita: ' + t.errors.slice(0, 4).join(' | ')); good++; console.log('ok      ', name, `(${((Date.now() - t0) / 1000).toFixed(0)}s)`, note || ''); }
  catch (e) { bad++; console.log('FALLITA ', name, '\n  ', e.message); for (const [i, p] of t.phones.entries()) await p.shot(`${out}/errore-${i}.png`).catch(() => {}); }
  await t.close();
};
const ready = (p, kind = 'world', ms = 15000) => p.page.waitForFunction(k => window.sud.view?.kind === k && !window.sud.making && window.sud.dir.idle, kind, { timeout: ms }).catch(async () => { throw new Error(`${p.name}: atteso ${kind}, trovato ${await p.page.evaluate(() => window.sud.view?.kind)}`); });
const roll = async (t, p) => { const n = (await p.S()).rev; await p.see('.throw .btn'); await p.tap('.throw .btn'); await t.until('il tiro arriva', async () => (await p.S()).rev > n); };
const faces = p => p.page.evaluate(async () => { const v = window.sud.view, r = []; for (const n of [1, 2, 3, 4, 5, 6, 5, 3, 1, 6, 4, 2]) await v.roll(n, window.sud.ses.pid, () => { const s = v.stats(); r.push([n, s.dado, s.dritto]); }); return r; });
const right = p => p.page.evaluate(() => { const S = window.sud.dir.S, s = window.sud.view.stats(); return S.players.filter(q => s.posti[q.id] !== q.pos).map(q => `${q.name}: ${s.posti[q.id]} invece di ${q.pos}`).join(', ') || true; });
/** Le caselle che si vedono libere da scritte e pulsanti. */
const free = p => p.page.evaluate(() => { const v = window.sud.view, r = []; for (let i = 0; i <= 71; i++) { const { x, y } = v.where(i); if (x > 12 && x < innerWidth - 12 && document.elementFromPoint(x, y)?.closest('#stage')) r.push([i, x, y]); } return r; });
const drag = async (p, x, y, dx, dy) => { const c = await p.ctx.newCDPSession(p.page); const at = (type, k) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * k, y: y + dy * k }] }); await at('touchStart', 0); for (let k = 1; k <= 8; k++) { await at('touchMove', k / 8); await wait(16); } await at('touchEnd', 1); await c.detach(); };

await prova('facce del dado', {}, async (t, a, b) => { await ready(a); await ready(b); const r = (await Promise.all([faces(a), faces(b)])).flat(); const no = r.filter(([n, up, flat]) => n !== up || !flat); check(!no.length, 'facce sbagliate ' + JSON.stringify(no)); return `${r.length} tiri, tutte le facce giuste`; });
await prova('facce con movimento ridotto', { ctx: { calm: true } }, async (t, a) => { await ready(a); const r = await faces(a); check(r.every(([n, up, flat]) => n === up && flat), JSON.stringify(r)); return `${r.length} tiri`; });
for (const kind of ['world', 'flat']) await prova(`toccare le caselle, ${kind === 'flat' ? '2D' : '3D'}`, { open: kind === 'flat' ? { query: '?nosw&2d' } : {} }, async (t, a, b) => {
  let n = 0; for (const p of [a, b]) for (const wide of [false, true]) {
    await ready(p, kind); if (wide) await p.tap('[aria-label="Vedi tutto il tabellone"]'); await wait(1400); const list = await free(p); check(list.length > (wide ? 60 : 8), `caselle libere ${list.length}`); if (wide) await p.shot(`${out}/insieme-${p.name}.png`);
    for (const [i, x, y] of list.filter((_, k) => k % (wide ? 6 : 3) === 0)) { await p.page.touchscreen.tap(x, y); await p.see('dialog[open]', 3000); const got = await p.page.evaluate(() => window.sud.sheet?.i); check(got === i, `toccata la ${i}, aperta la ${got}`); await p.page.locator('dialog[open] .x').tap({ timeout: 5000 }); await p.page.waitForFunction(() => !document.querySelector('dialog[open]')); n++; }
  } return `${n} caselle toccate, tutte giuste`;
});
await prova('trascinare la vista', {}, async (t, a) => {
  await ready(a); await wait(1200); const at = () => a.page.evaluate(() => window.sud.view.where(2)); const p0 = await at(); const y = await a.page.evaluate(() => innerHeight / 2); await drag(a, 300, y, -140, 0); await wait(1300); const p1 = await at(); check(p1.x < p0.x - 60, `la vista si sposta: ${p0.x.toFixed()} -> ${p1.x.toFixed()}`); check(!(await a.page.evaluate(() => window.sud.sheet)), 'trascinare non apre la casella');
  await drag(a, 180, y - 40, 0, 120); await wait(1000); check(!(await a.page.evaluate(() => window.sud.sheet)), 'nemmeno in verticale'); await roll(t, a); await t.until('la vista torna sulla pedina', async () => { const s = await a.page.evaluate(() => { const S = window.sud.dir.S; const p = S.players.find(q => q.id === window.sud.ses.pid); return { ...window.sud.view.where(p.pos), w: innerWidth, idle: window.sud.dir.idle }; }); return s.idle && s.x > 0 && s.x < s.w; }, 15000);
});
await prova('stato che salta a meta di un movimento', { names: ['Marco', 'Giulia', 'Nicolò'] }, async (t, a, b, c) => {
  for (const p of t.phones) await ready(p); let cuts = 0; for (const p of t.phones) p.auto(true);
  for (let k = 0; k < 14; k++) { const v = k % 2 ? b : c; const seen = await v.page.waitForFunction(() => ['walk', 'die', 'fly'].includes(window.sud.dir.cur?.k), null, { timeout: 30000 }).then(() => 1).catch(() => 0); if (!seen) break; await wait(120 + k * 70); const mid = await v.page.evaluate(() => { const d = window.sud.dir, k = d.cur?.k; d.jump(d.S); return k; }); if (mid) cuts++; await wait(900); }
  for (const p of t.phones) p.auto(false); for (const p of t.phones) await t.until(`pedine al loro posto su ${p.name}`, async () => (await p.page.evaluate(() => window.sud.dir.idle)) && (await right(p)) === true, 20000); return `${cuts} salti`;
});
await prova('errore durante il rendering', {}, async (t, a) => {
  await ready(a);
  const failFrame = () => a.page.evaluate(() => {
    const gl = document.querySelector('#stage canvas').getContext('webgl2');
    window.__vecchia = window.sud.view;
    const original = gl.drawElements;
    gl.drawElements = function () {
      gl.drawElements = original;
      throw new Error('Errore di rendering simulato');
    };
  });
  await failFrame();
  await a.page.waitForFunction(() => window.sud.view && window.sud.view !== window.__vecchia, null, { timeout: 15000 });
  await ready(a);
  check(await right(a) === true, 'posizioni ripristinate dopo errore di disegno');
  await failFrame();
  await ready(a, 'flat', 15000);
  const expected = line => line.includes('Ripristino del tabellone 3D') && line.includes('Errore di rendering simulato');
  check(t.errors.filter(expected).length === 2, 'entrambi gli errori simulati intercettati');
  t.errors = t.errors.filter(line => !expected(line));
  await roll(t, a);
});
await prova('grafica persa', {}, async (t, a, b) => {
  await ready(a); const lose = () => a.page.evaluate(() => { document.querySelector('#stage canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); }); const old = await a.page.evaluate(() => (window.__vecchia = window.sud.view, 1));
  await lose(); await a.page.waitForFunction(() => window.sud.view && window.sud.view !== window.__vecchia, null, { timeout: 15000 }); await ready(a); check(old && await right(a) === true, 'pedine al loro posto dopo la prima'); await a.shot(`${out}/persa-1.png`); await roll(t, a); await wait(6000);
  await lose(); await ready(a, 'flat', 15000); await a.shot(`${out}/persa-2.png`); for (const p of t.phones) p.auto(true); const n = (await a.S()).turnNo; await t.until('la partita continua', async () => (await a.S()).turnNo > n + 3, 60000); for (const p of t.phones) p.auto(false); return 'prima si ricrea in 3D, poi passa al 2D';
});
await prova('telefono senza WebGL', { open: { args: ['--disable-3d-apis'] } }, async (t, a, b) => { await ready(a, 'flat'); await ready(b, 'flat'); for (const p of t.phones) p.auto(true); await t.until('si gioca in 2D', async () => (await a.S()).turnNo > 4, 60000); for (const p of t.phones) p.auto(false); });
await prova('finestra che cambia', {}, async (t, a) => { await ready(a); for (const [w, h] of [[360, 560], [360, 640], [430, 932], [844, 390], [390, 844]]) { await a.page.setViewportSize({ width: w, height: h }); await wait(500); const c = await a.page.evaluate(() => { const r = document.querySelector('#stage canvas').getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight]; }); check(Math.abs(c[0] - c[2]) < 2 && Math.abs(c[1] - c[3]) < 2, 'la tela riempie lo schermo ' + c); if (w > h) await a.shot(`${out}/orizzontale.png`); } });
await prova('telefono lento', {}, async (t, a, b) => {
  const c = await a.ctx.newCDPSession(a.page); await c.send('Emulation.setCPUThrottlingRate', { rate: 5 }); await a.page.reload(); await a.see('.game', 30000); const t0 = Date.now(); await ready(a, 'world', 30000); const made = Date.now() - t0; for (const p of t.phones) p.auto(true); const n = (await a.S()).turnNo; await t.until('si gioca', async () => { await t.record(); return (await a.S()).turnNo > n + 6; }, 120000); for (const p of t.phones) p.auto(false); const s = await a.page.evaluate(() => window.sud.view.stats()); return `pronto in ${made} ms, ${s.ms} ms a fotogramma, passo ${s.passo}, ${s.triangles} triangoli, ${s.calls} chiamate, ${t.faces} facce giuste`;
});
console.log(`\nTabellone 3D: ${good} ok, ${bad} fallite`); process.exit(bad ? 1 : 0);
