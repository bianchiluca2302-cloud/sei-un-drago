// Partita intera con quattro telefoni sui broker veri: lobby, posti, gioco fino alla vittoria, rivincita.
// Uso: node tests/e2e/partita.mjs [--calma] [--2d] [indirizzo]
import { Table, check, wait } from './lib.mjs';
import { mkdirSync } from 'node:fs';
const arg = process.argv.slice(2); const calm = arg.includes('--calma'); const url = arg.find(a => a.startsWith('http')); const out = 'tests/e2e/out/partita'; mkdirSync(out, { recursive: true });
const t = await Table.open({ url, query: arg.includes('--2d') ? '?nosw&2d' : '?nosw' }); let code = 0;
try {
  await t.lobby(['Marco', 'Giulia', 'Nicolò', 'Anna'], undefined, { calm }); t.log('lobby pronta', t.code);
  await t.seats(t.phones, t.phones[0]); await t.start(); t.log('posti decisi, si gioca'); const [a] = t.phones; const kinds = {};
  for (const p of t.phones) p.auto(true); let n = 0, last = 0, seenTurn = 0;
  await t.until('vittoria', async () => {
    await t.record(); await t.alerts(); const S = await a.S(); if (S.turnNo >= seenTurn + 20) { seenTurn = S.turnNo; t.log('turno', S.turnNo, S.players.map(p => `${p.name} ${p.pos}/${p.sips}`).join('  ')); }
    const key = S.ph ? S.ph.k : S.phase; if (!kinds[key] && !(await a.page.evaluate(() => window.sud.dir.busy))) { kinds[key] = 1; const who = S.ph?.k === 'drink' ? await (async () => { for (const p of t.phones) if (S.ph.d[await p.pid]) return p; })() : a; await (who || a).shot(`${out}/${String(++n).padStart(2, '0')}-${key}.png`).catch(() => {}); }
    if (Date.now() - last > 9000) { last = Date.now(); } return S.phase === 'end';
  }, 25 * 60000);
  for (const p of t.phones) p.auto(false); await t.same(); const S = await a.S(); t.log('vince', S.players.find(p => p.id === S.win).name, 'al turno', S.turnNo, 'dadi registrati', t.dice.size, 'avvisi verificati', t.alertsSeen, 'facce del dado 3D controllate', t.faces);
  for (const p of t.phones) await p.see('.end', 15000); await wait(1500); await a.shot(`${out}/90-fine.png`); await t.phones[1].shot(`${out}/91-fine-ospite.png`);
  await a.tap('text=Rivincita'); await t.until('rivincita su tutti', async () => (await Promise.all(t.phones.map(p => p.S()))).every(x => x.phase === 'play' && x.game === 2)); const R = await a.S(); check(R.players.every((p, i) => p.id === S.players[i].id), 'la rivincita tiene i posti'); check(R.players.every(p => p.pos === 0 && p.sips === 0), 'tutti a START');
  for (const p of t.phones) await p.see('.game'); for (const p of t.phones) p.auto(true); await t.until('primi turni della rivincita', async () => { await t.record(); await t.alerts(); return (await a.S()).turnNo > 4; }, 90000); t.log('rivincita partita');
} catch (err) { code = 1; console.error(err.message); for (const [i, p] of t.phones.entries()) await p.shot(`${out}/errore-${i}.png`).catch(() => {}); }
console.log('Errori in console:', t.errors.length, '\n' + [...new Set(t.errors)].slice(0, 10).join('\n')); await t.close(); process.exit(code || (t.errors.length ? 2 : 0));
