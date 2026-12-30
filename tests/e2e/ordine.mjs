// Posti riordinati da chi guida il tavolo, percorso sul tabellone, avviso con "Ho bevuto" e "Abbandono".
// Uso: node tests/e2e/ordine.mjs
import { Table, check, wait } from './lib.mjs';
import { mkdirSync } from 'node:fs';
const out = 'tests/e2e/out/ordine'; mkdirSync(out, { recursive: true }); const t = await Table.open({}); let code = 0;
try {
  await t.lobby(['Marco', 'Giulia', 'Nicolò', 'Anna']); const [a, b, c, d] = t.phones; await t.seats(t.phones, a); await a.see('.seats.ok'); await a.shot(`${out}/1-conferma.png`);
  check(!(await b.page.locator('text=Cambia ordine').count()), 'solo chi guida puo cambiare ordine');
  await a.tap('text=Cambia ordine'); await a.tap('[aria-label="Sposta su Anna"]'); await a.tap('[aria-label="Sposta su Anna"]'); await wait(600); await a.shot(`${out}/2-ordine.png`); await a.tap('text=Salva ordine');
  await t.until('ordine su tutti', async () => (await Promise.all(t.phones.map(async p => (await p.S()).seats.acts.length === 4 && (await p.S()).seats.acts[1][0] === await d.pid))).every(Boolean)); await t.start();
  const S = await a.S(); check(S.players.map(p => p.name).join() === 'Marco,Anna,Giulia,Nicolò', 'ordine dei turni: ' + S.players.map(p => p.name)); await wait(900); await a.shot(`${out}/3-percorso.png`);
  await a.page.locator('.round').nth(1).tap(); await wait(900); await a.shot(`${out}/4-mappa.png`); await a.page.locator('.round').nth(1).tap();
  let who; for (const p of t.phones) p.auto(true); await t.until('un avviso', async () => { for (const p of t.phones) if (await p.page.locator('.alert:not(.kiss)').count()) { t.phones.forEach(q => q.auto(false)); await wait(500); if (await p.page.locator('.alert:not(.kiss)').count()) return who = p; t.phones.forEach(q => q.auto(true)); } }, 90000);
  await wait(600); await who.shot(`${out}/5-avviso.png`); check((await who.page.locator('.alert .btn').allInnerTexts()).map(x => x.trim().toLowerCase()).join() === 'ho bevuto,abbandono', 'solo due tasti');
  await who.tap('text=Abbandono'); await wait(300); await who.shot(`${out}/6-abbandono.png`); await who.tap('text=Resto in gioco'); await who.see('text=Ho bevuto'); await wait(500); await who.tap('text=Abbandono'); await wait(400); await who.tap('text=Sì, abbandono');
  const rest = t.phones.filter(p => p !== who); await t.until('via dal tavolo', async () => (await Promise.all(rest.map(p => p.S()))).every(s => s.players.length === 3 && s.phase === 'play')); for (const p of rest) p.auto(true);
  const n = (await rest[0].S()).turnNo; await t.until('la partita continua', async () => (await rest[0].S()).turnNo > n + 2, 90000); t.log('tutto a posto, ha lasciato', who.name);
} catch (e) { code = 1; console.error(e.message); for (const [i, p] of t.phones.entries()) await p.shot(`${out}/errore-${i}.png`).catch(() => {}); }
console.log('errori console', t.errors.length, [...new Set(t.errors)].slice(0, 5).join('\n')); await t.close(); process.exit(code || (t.errors.length ? 2 : 0));
