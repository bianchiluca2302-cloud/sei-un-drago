// Genera le anteprime delle pedine (assets/pedine/*.webp) con lo stesso codice 3D del gioco. Uso: node tools/pawns.mjs
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';
import { PAWNS } from '../js/engine/engine.js';
const s = await serve(0); const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('console', m => console.log(m.type(), m.text())); p.on('pageerror', e => console.log('errore', e.message));
await p.goto(s.url + 'tools/pawns.html'); await p.waitForFunction(() => window.shoot, null, { timeout: 15000 });
mkdirSync('assets/pedine', { recursive: true }); let tot = 0;
for (const id of PAWNS) { const u = await p.evaluate(x => window.shoot(x), id); const d = Buffer.from(u.split(',')[1], 'base64'); tot += d.length; writeFileSync(`assets/pedine/${id}.webp`, d); }
console.log(PAWNS.length + ' pedine, ' + Math.round(tot / 1024) + ' KB');
await p.setContent(`<body style="margin:0;background:#2b1a3d;display:grid;grid-template-columns:repeat(7,170px);gap:6px;padding:10px">${PAWNS.map(id => `<img width=170 src="${s.url}assets/pedine/${id}.webp">`).join('')}</body>`);
await p.waitForTimeout(500); await p.setViewportSize({ width: 1260, height: 380 }); await p.screenshot({ path: 'tests/e2e/out/pedine.png' });
await b.close(); await s.close();
