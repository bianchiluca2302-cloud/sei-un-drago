// Genera icone e immagine della home con lo stesso codice 3D del gioco. Uso: node tools/arte.mjs
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';
const s = await serve(0); const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', e => console.log('errore', e.message)); await p.goto(s.url + 'tools/arte.html'); await p.waitForFunction(() => window.ready, null, { timeout: 20000 });
const save = (f, u) => { const d = Buffer.from(u.split(',')[1], 'base64'); writeFileSync(f, d); console.log(f, Math.round(d.length / 1024) + ' KB'); };
for (const n of [180, 192, 512]) save(`assets/icona-${n}.png`, await p.evaluate(k => window.icon(k), n));
save('assets/home.webp', await p.evaluate(() => window.home(1120, 600)));
await b.close(); await s.close();
