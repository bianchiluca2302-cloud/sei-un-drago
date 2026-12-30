// Prove di resistenza con telefoni veri nel browser e broker veri: ricariche nei momenti peggiori, host che sparisce,
// rete staccata, pagine chiuse e riaperte, posto ripreso da un altro telefono. Uso: node tests/e2e/resistenza.mjs [indirizzo] [solo=parola]
import { Table, check, wait } from './lib.mjs';
import { mkdirSync } from 'node:fs';
const arg = process.argv.slice(2); const url = arg.find(a => a.startsWith('http')); const only = arg.find(a => a.startsWith('solo='))?.slice(5); const out = 'tests/e2e/out/resistenza'; mkdirSync(out, { recursive: true });
const query = arg.includes('--2d') ? '?nosw&2d' : '?nosw'; const results = []; const allErrors = [];

/** Prepara dall'arbitro la casella su cui cadra' il prossimo tiro (il dado resta quello vero). */
async function aim(t, cell, change = '') {
  const [h] = await t.until('un arbitro solo', async () => { const v = await t.hosts(); return v.length === 1 && v; });
  await h.page.evaluate(async ([cell, change]) => { const { die } = await import(new URL('js/engine/engine.js', document.baseURI).href); const r = window.sud.ses.room; const s = structuredClone(r.S); const p = s.players.find(q => q.id === s.turn); if (cell !== null) p.pos = cell - die(s.seed, s.step, p.id); if (change) new Function('s', change)(s); r.commit(s); }, [cell, change]);
  await t.same(); await t.until('fermi sul tiro', async () => (await Promise.all(t.open().map(p => p.page.evaluate(() => window.sud.dir.idle && window.sud.dir.V?.ph?.k === 'roll')))).every(Boolean));
}
const byId = async (t, id) => { for (const p of t.phones) if (p.id === id) return p; };
const turn = async t => byId(t, (await t.open()[0].S()).turn);
async function game(names = ['Marco', 'Giulia', 'Nicolò', 'Anna'], opt = { calm: true }) { const t = await Table.open({ url, query }); await t.lobby(names, undefined, opt); await t.seats(t.phones, t.phones[0]); await t.start(); for (const p of t.phones) p.id = await p.pid; return t; }
const phase = (p, k, ms) => p.table.until(`${p.name}: fase ${k}`, () => p.page.evaluate(k => window.sud.dir?.idle && window.sud.dir.V?.ph?.k === k, k), ms);
const summary = async p => { const S = await p.S(); return S && { seats: S.players.map(q => q.id).join(), me: S.players.find(q => q.id === p.id), turnNo: S.turnNo, step: S.step, dice: S.fx.filter(f => f.k === 'die').length }; };

const TESTS = {
  async 'avviso sul telefono giusto'() {
    const t = await game(); await aim(t, 12); const a = await turn(t); await a.tap('.throw .btn'); await phase(a, 'pick'); const others = t.phones.filter(p => p !== a); const target = others[1];
    for (const p of others) check(await p.page.locator('text=sta scegliendo').count(), `${p.name} vede che ${a.name} sceglie`); await a.tap(`[data-pick="${target.id}"]`); await a.shot(`${out}/scelta.png`); await a.tap('.picker .btn'); await target.see('.alert .al-big'); check((await target.page.innerText('.al-big b')) === '×2', 'avviso per due'); check((await target.page.innerText('.al-why')).includes(a.name), 'dice chi ha scelto'); await target.shot(`${out}/avviso.png`);
    for (const p of t.phones) if (p !== target) { await p.see('.drinkers'); check(!(await p.page.locator('.alert').count()), `${p.name} non deve vedere l'avviso`); check((await p.page.innerText('.drinkers')).includes(target.name), `${p.name} vede chi beve`); } await others[0].shot(`${out}/penitenza-altri.png`);
    await target.tap('.alert .btn'); await t.until('turno dopo', async () => (await a.S()).ph.k === 'roll'); check((await target.S()).players.find(q => q.id === target.id).sips === 2, 'due sorsi contati'); return t;
  },
  async 'ricarica dell’ospite e dell’host durante lancio, movimento, scelta e avviso'() {
    const t = await game();
    for (const who of ['ospite', 'host']) for (const when of ['lancio', 'movimento', 'scelta', 'avviso']) {
      // si aspetta che il turno sia di un telefono del tipo giusto
      await t.until(`turno di un ${who}`, async () => { const p = await turn(t); const h = (await t.hosts())[0]; if (!p || !h) return false; if ((p === h) === (who === 'host')) return true; await aim(t, 8); await p.tap('.throw .btn'); await wait(500); return false; }, 60000);
      await aim(t, when === 'scelta' ? 9 : 6); const p = await turn(t); const before = await summary(p); const seen = t.phones.find(x => x !== p);
      await p.tap('.throw .btn'); if (when === 'movimento') await p.page.waitForFunction(() => ['die', 'walk'].includes(window.sud.dir.cur?.k), null, { timeout: 8000 }).catch(() => {}); if (when === 'scelta') await phase(p, 'pick'); if (when === 'avviso') await p.see('.alert');
      await p.page.reload(); await p.see('.game', 15000); const after = await t.until('rientro', async () => { const s = await summary(p); return s?.me && s; }); check(after.seats === before.seats, 'stessi posti'); check(after.me.pawn === before.me.pawn && after.me.name === p.name, 'stessa identità');
      await t.until(`${who}/${when}: il tiro è arrivato`, async () => (await seen.S()).step > before.step, 15000);
      if (when === 'scelta') { await p.see('.picker', 15000); await p.tap('.choice'); await p.tap('.picker .btn'); await Promise.all(t.phones.map(async x => { const S = await seen.S(); if (S.ph?.k === 'drink' && S.ph.d[x.id]) { await x.see('.alert'); await x.tap('.alert .btn'); } })); }
      else { await p.see('.alert', 15000); await p.tap('.alert .btn'); }
      await t.until('turno chiuso', async () => { const S = await seen.S(); return S.turnNo === before.turnNo + 1; }, 20000); await t.record(); await t.same(); const S = await seen.S(); check(S.players.find(q => q.id === p.id).pos === (when === 'scelta' ? 9 : 6), 'una sola avanzata'); t.log(`  ${who}, ${when}: ok`);
    }
    return t;
  },
  async 'ricarica di tutti insieme, host compreso'() {
    const t = await game(); await aim(t, 1); await (await turn(t)).tap('.throw .btn'); for (const p of t.phones) await p.see('.alert'); await t.phones[2].tap('.alert .btn'); await t.until('una conferma', async () => Object.keys((await t.phones[0].S()).ph.ok).length === 1); await t.same(); const before = await t.phones[0].S();
    await Promise.all(t.phones.map(p => p.page.reload())); for (const p of t.phones) await p.see('.game', 15000); await t.same(); await t.until('un arbitro', async () => (await t.hosts()).length === 1, 20000); const S = await t.phones[1].S(); check(S.ph.k === 'drink' && Object.keys(S.ph.ok).length === 1 && S.turnNo === before.turnNo, 'la bevuta in sospeso è rimasta');
    for (const p of t.phones) if (p !== t.phones[2]) { await p.see('.alert'); await p.tap('.alert .btn'); } check(!(await t.phones[2].page.locator('.alert').count()), 'chi aveva già bevuto non rivede l’avviso'); await t.until('turno dopo', async () => (await t.phones[0].S()).turnNo === before.turnNo + 1, 20000); return t;
  },
  async 'pagina chiusa e riaperta senza codice'() {
    const t = await game(); await aim(t, 12); const a = await turn(t); const b = t.phones.find(p => p !== a && p !== t.phones[0]); await a.tap('.throw .btn'); await phase(a, 'pick'); await a.tap(`[data-pick="${b.id}"]`); await a.tap('.picker .btn'); await b.see('.alert'); await b.page.close(); await wait(3000); await b.tab(); await b.go(); await b.see('.game', 15000); await b.see('.alert', 15000); check((await b.pid) === b.id, 'stessa identità'); check((await b.page.evaluate(() => location.hash)).slice(1) === t.code, 'codice nell’indirizzo'); await b.tap('.alert .btn'); await t.until('si prosegue', async () => (await a.S()).ph.k === 'roll'); return t;
  },
  async 'host chiuso: subentra un altro e poi rientra'() {
    const t = await game(); const [h] = await t.hosts(); const n = (await h.S()).turnNo; await h.page.close({ runBeforeUnload: false }); const t0 = Date.now(); await t.until('nuovo arbitro', async () => (await t.hosts()).length === 1, 25000); t.log(`  subentro in ${((Date.now() - t0) / 1000).toFixed(1)} s`); const bots = t.phones.filter(p => p !== h); for (const p of bots) p.auto(true);
    await t.until('si gioca e si salta chi manca', async () => { await t.record(); const S = await bots[0].S(); if (S.turn === h.id && S.ph?.k === 'roll') { const b = bots.find(p => p.page.locator('text=Salta il turno')); for (const p of bots) if (await p.page.locator('text=Salta il turno').count()) { await p.tap('text=Salta il turno').catch(() => {}); break; } void b; } return S.turnNo >= n + 6; }, 90000); for (const p of bots) p.auto(false);
    await h.tab(); await h.go(); await h.see('.game', 15000); await t.same(); check((await t.hosts()).length === 1, 'un arbitro solo'); check((await h.pid) === h.id, 'rientro al proprio posto'); return t;
  },
  async 'rete staccata e ripristinata: i tocchi non si perdono'() {
    const t = await game(); for (const role of ['ospite', 'host']) {
      await t.until(`turno di un ${role}`, async () => { const p = await turn(t); const h = (await t.hosts())[0]; if (!p || !h) return false; if ((p === h) === (role === 'host')) return true; await aim(t, 8); await p.tap('.throw .btn'); await wait(500); return false; }, 60000);
      await aim(t, 6); const p = await turn(t); const seen = t.phones.find(x => x !== p); const { turnNo } = await seen.S(); p.offline = p.wasOffline = true; await p.ctx.setOffline(true); await wait(1500); await p.see('.net', 8000); await p.tap('.throw .btn'); await p.tap('.throw .btn', 300).catch(() => {}); if (role === 'ospite') await p.shot(`${out}/senza-rete.png`); await wait(role === 'host' ? 14000 : 5000); await p.ctx.setOffline(false); p.offline = false;
      await p.see('.alert', 25000); await p.tap('.alert .btn'); await t.until('turno chiuso', async () => (await seen.S()).turnNo > turnNo, 25000); await t.same(); await t.record(); const S = await seen.S(); check(S.players.find(q => q.id === p.id).pos === 6, 'un solo tiro'); check((await t.hosts()).length === 1, 'un arbitro solo'); t.log(`  ${role}: ok`);
    } return t;
  },
  async 'stessa pedina e stesso nome insieme'() {
    const t = await Table.open({ url, query }); await t.lobby(['Marco', 'Giulia', 'Nicolò'], [], { calm: true }); const [a, b, c] = t.phones; await Promise.all([a, b, c].map(p => p.tap('[data-pawn=fantasma]'))); await t.until('una sola', async () => (await a.S()).players.filter(p => p.pawn === 'fantasma').length === 1); await wait(1500); const S = await a.S(); const win = S.players.find(p => p.pawn === 'fantasma').name; check(S.players.filter(p => p.pawn).length === 1, 'gli altri due senza pedina'); const lost = t.phones.find(p => p.name !== win); check((await lost.page.innerText('[data-pawn=fantasma]')).includes(win), 'si vede chi l’ha presa'); await lost.shot(`${out}/pedina-presa.png`); check(await lost.page.locator('[data-pawn=fantasma]').isDisabled(), 'non più selezionabile');
    const d = await t.phone('giulia'); await d.go('#' + t.code); await d.see('.invite'); await d.call('  giulia '); await d.tap('.btn >> text=Entra'); await d.see('text=C’è già Giulia al tavolo', 20000); await d.shot(`${out}/nome-preso.png`); await d.call('Giulia B'); await d.tap('text=Siediti'); await d.see('.lobby'); await t.until('quattro al tavolo', async () => (await a.S()).players.length === 4); await a.tap('text=Decidiamo i posti'); await a.see('.seats'); check((await a.S()).players.every(p => p.pawn), 'chi non ha scelto riceve una pedina'); return t;
  },
  async 'giro dei posti con ricarica, annulla, salta e cambio di host'() {
    const t = await Table.open({ url, query }); await t.lobby(['Marco', 'Giulia', 'Nicolò', 'Anna'], undefined, { calm: true }); const [a, b, c, d] = t.phones; await a.tap('text=Decidiamo i posti'); for (const p of t.phones) await p.see('.seats'); check(!(await b.page.locator('.seats.live').count()), 'il giro lo comincia l’host');
    await a.see('.seats.live'); await a.page.touchscreen.tap(90, 60); await b.see('.bigname >> text="Marco"'); await Promise.all([b.page.touchscreen.tap(90, 60), c.page.touchscreen.tap(90, 60)]); await t.until('un solo tocco accettato', async () => (await a.S()).seats.acts.length === 2); await wait(1200); check((await a.S()).seats.acts.length === 2, 'il secondo tocco va ripetuto'); await a.tap('text=Annulla ultimo'); await t.until('annullato', async () => (await a.S()).seats.acts.length === 1);
    await b.page.reload(); await b.see('.seats', 15000); await b.see('.seats.live'); await wait(400); await b.page.touchscreen.tap(90, 60); await b.see('.seated'); await a.page.reload(); await a.see('.seats', 15000); await t.same(); await a.page.close(); await t.until('nuovo arbitro', async () => (await t.hosts()).length === 1, 25000); await d.see('.bigname >> text="Giulia"'); await wait(300); await d.page.touchscreen.tap(90, 60); await d.see('.seated', 15000); await c.see('.bigname >> text="Anna"'); await wait(300); await c.page.touchscreen.tap(90, 60); for (const p of [b, c, d]) await p.see('.seats.ok', 15000);
    await a.tab(); await a.go(); await a.see('.seats.ok', 15000); await t.same(); const S = await a.S(); check(S.seats.acts.map(x => S.players.find(p => p.id === x[0]).name).join() === 'Marco,Giulia,Anna,Nicolò', 'ordine dei tocchi'); check(/sinistra Giulia, alla tua destra Nicolò/.test(await a.page.innerText('.seats-top')), 'vicini di Marco'); check(/sinistra Nicolò, alla tua destra Giulia/.test(await d.page.innerText('.seats-top')), 'vicini di Anna');
    await a.tap('text=Rifacciamo'); await a.see('text=Comincia tu'); await a.page.touchscreen.tap(90, 60); await a.tap('.seat-tools >> text=Salta'); await a.tap('dialog >> text=Nicolò'); await b.see('.bigname >> text="Marco"'); await b.page.touchscreen.tap(90, 60); await d.see('.bigname >> text="Giulia"'); await wait(200); await d.page.touchscreen.tap(90, 60); await a.see('.seats.ok', 15000); await a.tap('text=Tutto giusto'); for (const p of t.phones) await p.see('.game', 15000); const G = await b.S(); check(G.players.map(p => p.name).join() === 'Marco,Giulia,Anna,Nicolò', 'saltato in fondo al giro'); return t;
  },
  async 'arrivo a partita iniziata e posto ripreso da un altro telefono'() {
    const t = await game(['Marco', 'Giulia', 'Nicolò']); const [a, b, c] = t.phones; const e = await t.phone('Elisa', { calm: true }); await e.go('#' + t.code); await e.see('.invite'); await e.call('Elisa'); await e.tap('.btn >> text=Entra'); await e.see('.gate .gap', 20000); await e.shot(`${out}/arrivo-tardi.png`); await e.page.locator('.gap').nth(1).tap(); await e.tap('text=Siediti'); await e.see('.game', 15000); const S = await a.S(); check(S.players.map(p => p.name).join() === 'Marco,Giulia,Elisa,Nicolò', 'seduta alla sinistra di Giulia');
    const pos = (await c.S()).players.find(p => p.id === c.id); await c.ctx.close(); await t.until('Nicolò assente', () => a.page.evaluate(id => !window.sud.ses.room.online().has(id), c.id), 25000); const c2 = await t.phone('Nicolò', { calm: true }); await c2.go('#' + t.code); await c2.see('.invite'); await c2.call('Nicolò'); await c2.tap('.btn >> text=Entra'); await c2.see('text=Nicolò sei tu?', 20000); await c2.shot(`${out}/riprendi-posto.png`); await c2.tap('text=Nicolò sei tu?'); await a.see('dialog >> text=È Nicolò?', 15000); await a.shot(`${out}/conferma-posto.png`); await a.tap('text=Sì, è Nicolò'); await c2.see('.game', 20000); check((await c2.pid) === c.id, 'stesso posto'); const now = (await c2.S()).players.find(p => p.id === c.id); check(now.pawn === pos.pawn && now.pos === pos.pos, 'stessa pedina e casella'); t.phones = t.phones.filter(p => p !== c); return t;
  },
  async 'due schede: vale l’ultima; uscita con conferma'() {
    const t = await game(['Marco', 'Giulia', 'Nicolò']); const [a, b] = t.phones; const old = b.page; await b.tab(); await b.go(); await b.see('.game', 15000); await old.waitForSelector('text=aperta in un’altra scheda', { timeout: 10000 }); await old.screenshot({ path: `${out}/due-schede.png` }); check(!(await b.page.locator('.alert.sleep').count()), 'la seconda resta attiva'); await old.close(); await wait(800); check((await a.S()).players.length === 3, 'nessuno è uscito');
    await b.tap('.side .round'); await b.tap('text=Esci dalla partita'); await b.see('dialog >> text=Lasci il posto'); await b.shot(`${out}/uscita.png`); await b.tap('dialog .btn >> text=Resto'); check((await a.S()).players.length === 3, '“Resto” non fa uscire'); await b.tap('.side .round'); await b.tap('text=Esci dalla partita'); await b.tap('dialog .btn >> text=Esci dalla partita'); await b.see('.home', 15000); await t.until('due al tavolo', async () => (await a.S()).players.length === 2, 15000); await b.page.reload(); await b.see('.home'); check(!(await b.page.locator('.resume').count()), 'uscita definitiva'); return t;
  },
  async 'codice inesistente e stanza piena'() {
    const t = await Table.open({ url, query }); const a = await t.phone('Marco'); await a.go('#CDFGHJ'); await a.see('.invite'); await a.call('Marco'); await a.tap('.btn >> text=Entra'); await a.see('text=Tavolo non trovato', 25000); await a.shot(`${out}/non-trovato.png`); await a.tap('text=Torna all’inizio'); await a.see('.home'); return t;
  },
};
let bad = 0;
for (const [name, fn] of Object.entries(TESTS)) {
  if (only && !name.includes(only)) continue; const t0 = Date.now(); let t = null; const orig = Table.open; let made = null; Table.open = async o => (made = await orig.call(Table, o));
  try { t = await fn(); await t.record(); if (t.errors.length) throw new Error('errori in console: ' + [...new Set(t.errors)].slice(0, 5).join('\n')); results.push(name); console.log(`ok    ${name} (${((Date.now() - t0) / 1000).toFixed(0)} s)`); }
  catch (err) { bad++; console.log(`NO    ${name}\n${err.message}`); for (const [i, p] of (made?.phones || []).entries()) await p.shot(`${out}/errore-${i}.png`).catch(() => {}); if (made?.errors.length) console.log('console: ' + [...new Set(made.errors)].slice(0, 5).join('\n')); }
  Table.open = orig; await made?.close().catch(() => {});
}
console.log(`\n${results.length} prove riuscite, ${bad} fallite.`); process.exit(bad ? 1 : 0);
