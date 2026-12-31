// Attrezzi per le prove nel browser: telefoni emulati, ognuno col suo contesto separato, che giocano
// toccando davvero lo schermo. I messaggi passano dai broker pubblici veri.
import { chromium } from 'playwright-core';
import { serve } from '../../tools/serve.mjs';

export const SIZES = [[360, 640], [390, 844], [430, 932], [375, 667], [412, 915], [393, 852]];
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const check = (ok, what) => { if (!ok) throw new Error('Controllo fallito: ' + what); };

/** Sul telefono: quando il dado 3D si ferma, annota il numero uscito e la faccia che guarda in alto. */
const watchDie = () => { window.__facce = []; setInterval(() => { const v = window.sud?.view; if (!v || v.__w || v.kind !== 'world') return; v.__w = true; const roll = v.roll; v.roll = (n, id, rest) => roll(n, id, () => { const s = v.stats(); window.__facce.push([n, s.dado, s.dritto]); rest?.(); }); }, 100); };

export class Table {
  static async open({ url, query = '?nosw', headless = true, args = [] } = {}) {
    const t = new Table(); t.srv = url ? null : await serve(0, { log: false }); t.url = url || t.srv.url; // Il runner Linux non dispone di Direct3D. Consenti il rendering software solo nelle prove locali in CI.
    const software = process.env.GITHUB_ACTIONS === 'true' && process.platform === 'linux' && !url;
    t.query = software ? query + '&soft' : query;
    t.browser = await chromium.launch({ channel: 'chrome', headless, args: [...(software ? ['--use-angle=swiftshader'] : process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', ...args] });
    t.phones = []; t.errors = []; t.dice = new Map(); t.notes = []; t.faces = 0; return t;
  }
  async close() { for (const p of this.phones) p.bot = false; await this.browser.close().catch(() => {}); await this.srv?.close(); }
  log(...a) { console.log(`[${((Date.now() - (this.t0 ||= Date.now())) / 1000).toFixed(1)}s]`, ...a); }

  async phone(name, { size, calm = false, ...ctx } = {}) {
    const [width, height] = size || SIZES[this.phones.length % SIZES.length];
    const c = await this.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'it-IT', reducedMotion: calm ? 'reduce' : 'no-preference', ...ctx });
    if (process.env.SUD_MOCK_MQTT === '1') await (await import('./mock-mqtt.mjs')).broker(c);
    await c.addInitScript(watchDie); const p = new Phone(this, name, c); await p.tab(); this.phones.push(p); return p;
  }
  async until(what, fn, ms = 30000) {
    const end = Date.now() + ms; let last;
    while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } await wait(100); }
    throw new Error(`Tempo scaduto (${ms / 1000}s): ${what}. ${typeof last === 'string' ? last : ''}\n` + await this.dump());
  }
  async dump() { return (await Promise.all(this.phones.map(async p => `  ${p.name}: ${p.page && !p.page.isClosed() ? await p.brief().catch(e => e.message.split('\n')[0]) : 'chiuso'}`))).join('\n'); }
  open() { return this.phones.filter(p => p.page && !p.page.isClosed() && !p.offline); }
  /** Tutti i telefoni hanno lo stesso stato? */
  same() { return this.until('stesso stato su tutti', async () => { const v = await Promise.all(this.open().map(p => p.page.evaluate(() => { const S = window.sud.ses?.room.S; return S && `${S.term}.${S.rev}`; }))); return v[0] && v.every(x => x === v[0]) && v[0]; }, 20000); }
  async hosts() { return (await Promise.all(this.open().map(async p => (await p.page.evaluate(() => window.sud.ses?.room.isHost && window.sud.ses.room.connected)) ? p : null))).filter(Boolean); }

  /** Crea la stanza, fa entrare tutti dal link, scelgono la pedina. */
  async lobby(names, pawns = ['papera', 'gatto', 'razzo', 'cocktail', 'polpo', 'fungo'], opt = {}) {
    for (const n of names) await this.phone(n, opt[n] || opt);
    const [first, ...rest] = this.phones; await first.go(); await first.call(names[0]); await first.tap('text=Crea partita'); await first.see('.lobby', 25000);
    this.code = await first.page.evaluate(() => window.sud.ses.code);
    await Promise.all(rest.map(async p => { await p.go('#' + this.code); await p.see('.invite'); await p.call(p.name); await p.tap('.btn >> text=Entra'); await p.see('.lobby', 25000); }));
    await this.until('tutti al tavolo', async () => (await first.S()).players.length === names.length);
    await Promise.all(this.phones.map(async (p, i) => { if (!pawns[i]) return; if (!await p.page.locator('.pawns').count()) await p.tap('[data-tab=pedina]'); await p.tap(`[data-pawn=${pawns[i]}]`); }));
    await this.until('pedine assegnate', async () => (await first.S()).players.every(x => x.pawn || !pawns.length));
  }
  /** Il giro dei posti: ognuno tocca quando vede il nome di chi sta alla sua destra. */
  async seats(order = this.phones, from) {
    if (from) await from.tap('text=Decidiamo i posti'); let prev = null;
    for (const p of order) { await p.see('.seats'); if (prev) await p.see(`.seats.live .bigname >> text="${prev.name}"`); else await p.see('.seats.live'); await p.page.touchscreen.tap(90, 60); await p.see('.seated, .seats.ok'); prev = p; }
  }
  async start(boss = this.phones[0]) { await boss.tap('text=Tutto giusto', 15000); for (const p of this.open()) await p.see('.game', 15000); }

  /** Registra i dadi visti da ogni telefono: lo stesso tiro deve avere lo stesso numero ovunque. */
  async record() {
    for (const p of this.open()) {
      const d = await p.page.evaluate(() => { const S = window.sud.dir?.S; return S ? S.fx.filter(f => f.k === 'die').map(f => [`${S.seed}#${f.i}`, `${f.p}=${f.v}`]) : []; }).catch(() => []);
      for (const [n, up, flat] of await p.page.evaluate(() => (window.__facce || []).splice(0)).catch(() => [])) { this.faces++; if (n !== up || !flat) throw new Error(`il dado 3D di ${p.name} mostra ${up}${flat ? '' : ' storto'} invece di ${n}`); }
      for (const [k, v] of d) { const o = this.dice.get(k); if (!o) this.dice.set(k, v); else if (o !== v) throw new Error(`dado diverso su ${p.name}: ${k} ${o} / ${v}`); }
    }
  }
  /** Chi deve bere vede l'avviso, e solo lui. Si confrontano telefoni fermi sullo stesso passo. */
  async alerts() {
    const v = await Promise.all(this.open().map(p => p.page.evaluate(() => {
      const a = window.sud, S = a.dir?.V; if (!S || !a.dir.idle || a.tick || a.ses.room.S !== S || a.ses.room.outbox.length) return null; const me = a.ses.pid, ph = S.ph;
      const due = !!(ph && ((ph.k === 'drink' && ph.d[me] && !ph.ok[me]) || (ph.k === 'kiss' && ph.who.includes(me) && !ph.r.includes(me))) || S.extra.some(x => x.p === me && !a.doneExtra.has(x.id)));
      return { due, seen: !!document.querySelector('.alert:not(.sleep)'), n: ph?.k === 'drink' && ph.d[me] ? '×' + ph.d[me] : null, shown: document.querySelector('.al-big b')?.innerText || null, c: ph?.c, step: S.step };
    }).catch(() => null)));
    v.forEach((x, i) => { if (!x) return; const p = this.open()[i]; if (x.due !== x.seen) throw new Error(`avviso sbagliato su ${p?.name}: ${JSON.stringify(x)}`); if (x.seen) this.alertsSeen = (this.alertsSeen || 0) + 1; });
  }
}

export class Phone {
  constructor(table, name, ctx) { Object.assign(this, { table, name, ctx, bot: false, offline: false }); }
  async tab() {
    const p = await this.ctx.newPage(); this.page = p;
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { const line = `${this.name}: ${m.text()} ${m.location().url || ''}`; if (!(this.offline || this.wasOffline) || !/ERR_INTERNET_DISCONNECTED|WebSocket/.test(line)) this.table.errors.push(line); } });
    p.on('pageerror', e => this.table.errors.push(`${this.name}: ${e.stack || e.message}`));
    return p;
  }
  async go(hash = '') { await this.page.goto(this.table.url + this.table.query + hash); }
  async see(sel, ms = 12000) { await this.page.waitForSelector(sel, { timeout: ms }).catch(async e => { throw new Error(`${this.name} non vede "${sel}"\n${await this.table.dump()}\n${e.message.split('\n')[0]}`); }); }
  /** Un dito vero: tocca il centro dell'elemento, e solo se in quel punto non c'e' sopra altro. */
  async press(loc, ms = 8000) {
    const end = Date.now() + ms; let why = 'non trovato'; const l = loc.first();
    while (Date.now() < end) {
      const at = await l.evaluate(e => { if (e.disabled) return 'disattivato'; e.scrollIntoView({ block: e.closest('.card-b, dialog') ? 'center' : 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); if (r.width < 2) return 'nascosto'; const x = r.left + r.width / 2, y = r.top + r.height / 2; const top = document.elementFromPoint(x, y); return top && (e.contains(top) || top.contains(e) && top.closest('button,label,input,a') === e.closest('button,label,input,a')) ? [x, y] : 'coperto da ' + (top?.className || top?.tagName); }, null, { timeout: Math.max(50, end - Date.now()) }).catch(e => e.message.split('\n')[0]);
      if (Array.isArray(at)) { await this.page.touchscreen.tap(at[0], at[1]); return; } why = at; await wait(60);
    }
    throw new Error(why);
  }
  async tap(sel, ms = 8000) { await this.press(this.page.locator(sel), ms).catch(async e => { throw new Error(`${this.name} non riesce a toccare "${sel}": ${e.message}\n${await this.table.dump()}`); }); }
  async call(n) { await this.page.fill('input[name=soprannome]', n); if (await this.page.locator('.sexes').count()) await this.tap(`[data-sex=${/a$/i.test(n) ? 'f' : 'm'}]`); }
  async S() { return this.page.evaluate(() => window.sud.ses?.room.S); }
  get pid() { return this.page.evaluate(() => window.sud.ses?.pid); }
  async brief() { return this.page.evaluate(() => { const a = window.sud, r = a.ses?.room, S = r?.S; return JSON.stringify({ ruolo: r?.role, rete: r?.net?.names?.(), v: S && `${S.term}.${S.rev}`, fase: S?.phase, turno: S?.turnNo, ph: S?.ph, coda: r?.outbox.map(o => o.cmd.k), cur: a.dir?.cur?.k, idle: a.dir?.idle, guaio: a.trouble?.title, vista: document.querySelector('main')?.className }); }); }
  async shot(file) { await this.page.screenshot({ path: file }); }

  /** Un gesto, come lo farebbe la persona davanti allo schermo. */
  async step() {
    const p = this.page; if (!p || p.isClosed()) return;
    const what = await p.evaluate(() => {
      const on = s => { const e = document.querySelector(s); return e && !e.disabled && e.offsetParent !== null; };
      if (on('.alert:not(.sleep) .al-act .btn')) return 'alert'; if (document.querySelector('dialog[open]')) return 'dialog'; if (on('.picker .choice')) return 'pick:' + (window.sud.dir.V.ph?.min || 1) + ':' + document.querySelectorAll('.choice').length;
      if (on('.ask .pair .btn')) return 'ask'; if (on('.card .btn:not(:disabled)')) return 'card'; if (on('.throw .btn')) return 'roll'; return null;
    }).catch(() => null);
    if (!what) return; const t = 1500; const R = Math.random;
    try {
      if (what === 'alert') { await this.press(p.locator('.alert .al-act .btn').nth(await p.locator('.alert.kiss').count() && R() < 0.5 ? 1 : 0), t); }
      else if (what === 'dialog') await this.press(p.locator('dialog[open] .x, dialog[open] .btn'), t);
      else if (what.startsWith('pick')) { const [, n, all] = what.split(':').map(Number); const from = Math.floor(R() * all); for (let k = 0; k < n; k++) await this.press(p.locator('.choice').nth((from + k) % all), t); await this.press(p.locator('.picker .btn'), t); }
      else if (what === 'ask') await this.press(p.locator('.ask .pair .btn').nth(R() < 0.5 ? 0 : 1), t);
      else if (what === 'card') { const b = p.locator('.card .btn:not(:disabled)'); await this.press(b.nth(Math.floor(R() * Math.min(2, await b.count()))), t); }
      else { await this.press(p.locator('.throw .btn'), t); if (R() < 0.3) await this.press(p.locator('.throw .btn'), 60).catch(() => {}); } // dita nervose
    } catch { /* la schermata e' cambiata mentre si toccava */ }
  }
  /** Gioca da solo finche' non si spegne. */
  auto(on = true, every = 160) { if (this.bot === on) return; this.bot = on; if (on) (async () => { while (this.bot) { await this.step(); await wait(every + Math.random() * every); } })(); }
}
