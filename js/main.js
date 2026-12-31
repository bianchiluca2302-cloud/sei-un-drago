// Sei un drago: avvio, stato dell'applicazione e collegamento tra stanza, regia e schermate.
import { html, render } from '../vendor/htm-preact-3.1.1.js';
import { disk, savedRoom, lastRoom, purge, forgetRoom } from './app/disk.js';
import { Session } from './app/session.js';
import { Director } from './app/director.js';
import { unlock, play, buzz, keepAwake, setMute, audio } from './app/sound.js';
import { cryptoReady, randomCode } from './net/crypto.js';
import { CODE_CHARS, CODE_LEN, isCode } from './engine/validate.js';
import { managerOf, playerOf } from './engine/engine.js';
import { Home, Gate, Waiting, onlyCode } from './ui/home.js';
import { Lobby } from './ui/lobby.js';
import { Seats } from './ui/seats.js';
import { Game } from './ui/game.js';
import { Sheets } from './ui/sheets.js';
import { Btn, useLater } from './ui/kit.js';
import { paper } from './ui/paper.js';
import { REFUSED, toastText } from './ui/texts.js';
import { confetti } from './gfx/confetti.js';

const root = document.getElementById('app'), stage = document.getElementById('stage'), tint = document.querySelector('meta[name=theme-color]');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const WORLD = true; // false = solo tabellone 2D (oppure ?2d nell'indirizzo)
const hashCode = () => { const c = onlyCode(decodeURIComponent(location.hash.slice(1))); return isCode(c) ? c : null; };
const quiet = () => ({ sheet: null, trouble: null, waiting: null, gate: null, claim: null, wish: null, inactive: false, wide: false, wantJoin: null, creating: null, rolling: -1, doneExtra: new Set(), asked: new Set(), cheered: false });

class App {
  constructor() { Object.assign(this, quiet(), { name: disk.get('name', '') || '', sex: disk.get('sex', null), ses: null, dir: null, view: null, invite: null, back: null, newer: false, toasts: [], tick: 0, lost: 0 }); }

  // ---------------------------------------------------------------- disegno
  draw() { if (this.tick) return; this.tick = 1; const go = () => { if (!this.tick) return; this.tick = 0; this.paint(); }; requestAnimationFrame(go); setTimeout(go, 120); }
  paint() {
    render(html`<${Root} app=${this} />`, root);
    const S = this.dir?.V; const on = !!S && !!this.ses?.room.member && (S.phase === 'play' || S.phase === 'end') && !this.trouble;
    if (on || S?.phase === 'seats' && this.ses?.room.member) this.ensureView(); if (on !== this.staged) { this.staged = on; stage.classList.toggle('on', on); this.view?.show(on); if (on) this.measure(); }
    const bar = document.querySelector('.ivory') ? '#f5f4ed' : '#6256d4'; if (tint && tint.content !== bar) tint.content = bar;
  }
  toast(text, ms = 3400) { if (!text) return; const t = { id: Math.random(), text }; this.toasts = [...this.toasts.filter(x => x.text !== text).slice(-2), t]; setTimeout(() => { this.toasts = this.toasts.filter(x => x !== t); this.draw(); }, ms); this.draw(); }
  open(k, extra) { this.sheet = { k, ...extra }; this.draw(); }
  closeSheet() { if (this.sheet) { this.sheet = null; this.draw(); } }

  // ---------------------------------------------------------------- ingresso
  start() {
    purge(); const code = hashCode(); const saved = code ? savedRoom(code) : lastRoom();
    if (/[?&]b=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
    if (saved) return this.enter(saved.code, saved);
    if (code) { this.invite = code; this.back = lastRoom(); }
    this.draw();
  }
  setName(n) { this.name = n; disk.set('name', n); }
  setSex(x) { this.sex = x; disk.set('sex', x); this.draw(); }
  clearInvite() { this.invite = null; history.replaceState(null, '', location.pathname); this.draw(); }

  enter(code, saved = null, extra = {}) {
    this.ses?.close(); Object.assign(this, quiet(), extra); this.invite = null; this.back = null;
    if (!cryptoReady()) { this.ses = null; this.trouble = { title: 'Browser troppo vecchio', text: 'Apri il link con Safari o Chrome aggiornati, da un indirizzo https.' }; return this.draw(); }
    const ses = new Session({ code, saved, on: (t, d) => { if (this.ses === ses) this.event(t, d); } });
    this.ses = ses; this.dir = new Director({ me: ses.pid, onChange: () => this.changed(), onToast: f => this.toast(toastText(this.dir.S, f), f.alone ? 7000 : undefined) }); this.dir.view = this.view;
    if (location.hash.slice(1) !== code) history.replaceState(null, '', location.pathname + location.search + '#' + code);
    if (ses.room.S) this.dir.jump(ses.room.S);
    keepAwake(true); this.draw(); ses.start().catch(err => { console.warn(err); this.fail(); });
    return ses;
  }
  create(name) {
    this.setName(name); const code = randomCode(CODE_CHARS, CODE_LEN); const ses = this.enter(code, null, { waiting: 'Preparo il tavolo', creating: name }); if (!ses) return;
    const seed = randomCode('abcdefghijkmnpqrstuvwxyz23456789', 18); const t0 = Date.now();
    const iv = setInterval(() => {
      if (this.ses !== ses || ses.closed) return clearInterval(iv); const { room } = ses;
      if (room.S) { clearInterval(iv); return this.create(name); } // codice gia' in uso: se ne prova un altro
      if (room.connected && Date.now() - room.upSince > 900) { clearInterval(iv); this.creating = null; room.create(name, seed, this.sex); ses.keep = true; ses.persist(); } else if (Date.now() - t0 > 14000) { clearInterval(iv); this.trouble = { title: 'Niente connessione', text: 'Controlla la rete del telefono e riprova.', retry: () => this.create(name) }; this.draw(); }
    }, 100);
  }
  join(code, name) { this.setName(name); this.enter(code, savedRoom(code), { waiting: 'Cerco il tavolo', wantJoin: name }); }
  resume() { if (this.back) this.enter(this.back.code, this.back); }
  sit(name, after) { this.setName(name); this.gate = null; this.ses.room.cancel('join'); const S = this.ses.room.S; this.wantJoin = name; this.act('join', S.phase === 'play' || S.phase === 'end' ? { name, sex: this.sex, after } : { name, sex: this.sex }); }
  goHome() {
    const { ses } = this; const stay = ses && ses.room.member; if (ses) { if (stay) ses.close(); else ses.forget(); }
    Object.assign(this, quiet(), { ses: null, dir: null, invite: null }); this.back = lastRoom(); history.replaceState(null, '', location.pathname); keepAwake(false); this.draw();
  }
  async leave() { const { ses } = this; Object.assign(this, quiet(), { waiting: 'Lascio il tavolo' }); this.leaving = true; this.draw(); try { await ses.leave(); } catch { /* si esce comunque */ } this.leaving = false; Object.assign(this, quiet(), { ses: null, dir: null, invite: null, back: null }); history.replaceState(null, '', location.pathname); keepAwake(false); this.draw(); }
  fail() { this.trouble = { title: 'Qualcosa non va', text: 'Non riesco ad aprire la stanza. Riprova tra un attimo.', retry: () => location.reload() }; this.draw(); }

  // ---------------------------------------------------------------- posto da riprendere
  askSeat(target) { this.ses.room.cancel('claim'); this.claim = { target, id: this.act('claim', { target }) }; this.draw(); }
  dropClaim() { this.ses.room.cancel('claim'); this.claim = null; this.draw(); }

  // ---------------------------------------------------------------- comandi
  /** I tocchi valgono per il passo che si vede sullo schermo, non per quello gia' arrivato dalla rete. */
  act(k, a = {}, { step = false } = {}) { const id = this.ses.room.act(k, a, { step: step === true ? this.dir.V.step : step }); this.draw(); return id; }
  roll() { this.rolling = this.dir.V.step; buzz(30); this.view?.spin?.(); this.act('roll', {}, { step: true }); }
  pickPawn(w) { this.wish = w; play('pop'); buzz(15); this.ses.room.cancel('pawn'); this.act('pawn', { w }); }
  rename(n) { this.setName(n); this.act('rename', { name: n, sex: this.sex }); }
  toggleMute() { setMute(!audio.mute); if (!audio.mute) { unlock(); play('tap'); } this.draw(); }
  toggleMap() { this.wide = !this.wide; this.view?.overview(this.wide); this.draw(); }

  link() { return location.origin + location.pathname + '#' + this.ses.code; }
  async share() {
    const url = this.link(); const data = { title: 'Sei un drago', text: `Siediti al tavolo di Sei un drago, stanza ${this.ses.code}`, url };
    if (navigator.share) try { await navigator.share(data); return; } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); this.toast('Link copiato: incollalo in chat'); }
    catch { const t = document.createElement('textarea'); t.value = url; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); this.toast(ok ? 'Link copiato: incollalo in chat' : `Dai il codice ${this.ses.code}`); }
  }
  /** Versione nuova del sito: si ricarica solo se lo chiede chi gioca, e si torna al proprio posto. */
  update() { this.ses?.persist(); location.replace(`${location.pathname}?b=${Date.now()}${location.hash}`); }

  // ---------------------------------------------------------------- eventi della stanza
  event(t, d) {
    const { room } = this.ses; const { S } = room;
    if (t === 'state') {
      this.trouble = null; if (S.phase !== 'play') this.doneExtra.clear(); if (S.phase !== 'end') this.cheered = false;
      this.dir.push(S); this.atDoor(S); this.claims(S);
    } else if (t === 'presence') { if (S) { this.atDoor(S); this.claims(S); } }
    else if (t === 'ack') this.answer(d);
    else if (t === 'removed') { this.ses.forget(); const code = this.ses.code; Object.assign(this, quiet(), { ses: null, dir: null }); this.trouble = { title: 'Non sei più al tavolo', text: 'Il capotavola ha liberato il tuo posto. Se è uno sbaglio puoi rientrare.', retryLabel: 'Rientra', retry: () => this.join(code, this.name) }; }
    else if (t === 'inactive') { this.inactive = true; this.sheet = null; }
    else if (t === 'active') this.inactive = false;
    else if (t === 'notfound' && !this.creating) { const code = this.ses.code; const retry = () => { const n = this.wantJoin; this.enter(code, savedRoom(code), { waiting: 'Cerco il tavolo', wantJoin: n }); }; this.trouble = room.connected ? { title: 'Tavolo non trovato', text: `Nella stanza ${code} non c’è nessuno. Controlla il codice sul telefono di chi ti ha invitato.`, retry } : { title: 'Niente connessione', text: 'Controlla la rete del telefono e riprova.', retry }; }
    else if (t === 'newer') { if (!this.newer) { this.newer = true; if (!S || S.phase === 'lobby') this.toast('C’è una versione nuova: la trovi nel menu'); } }
    else if (t === 'error') console.warn('comando scartato', d);
    this.draw();
  }
  /** Chi ha scritto il nome e trova la stanza in attesa si siede da solo; il resto lo decide alla porta. */
  atDoor(S) {
    const { room } = this.ses;
    if (this.claim) { const c = S.claims.find(x => x.id === this.claim.id); if (c && c.ok === 1) { const seat = this.ses.takeSeat(this.claim.target); this.enter(seat.code, seat); this.ses.keep = true; this.toast('Eccoti al tuo posto'); return; } if (c && c.ok === 0) { this.claim = null; this.toast('Il capotavola non ha confermato'); } }
    if (!room.member && this.wantJoin && !this.gate && !this.claim && (S.phase === 'lobby' || S.phase === 'seats') && !room.pending('join')) this.act('join', { name: this.wantJoin, sex: this.sex });
    if (room.member) { this.wantJoin = null; this.gate = null; this.claim = null; if (disk.get('last') !== this.ses.code) this.ses.persist(); }
  }
  /** Qualcuno chiede di riprendere un posto: lo decide il capotavola. */
  claims(S) {
    const { room } = this.ses; if (!room.member || managerOf(S, room.online()) !== room.me.pid) return;
    const c = S.claims.find(x => x.ok === null && !this.asked.has(x.id) && playerOf(S, x.target)); if (!c || this.sheet) return;
    this.asked.add(c.id); play('join'); buzz([40, 60, 40]); this.open('claim', { c });
  }
  answer({ k, code }) {
    const fine = code === 'ok' || code === 'dup';
    if (k === 'pawn') { this.wish = null; if (code === 'taken') { play('no'); buzz([30, 40, 30]); this.toast(REFUSED.taken); } return; }
    if (k === 'join' && !fine) { this.gate = { code }; this.wantJoin = null; if (code === 'gone') { const c = this.ses.code; this.ses.forget(); this.enter(c, null, { waiting: 'Cerco il tavolo', wantJoin: this.name }); return; } if (code !== 'name' && code !== 'full') this.toast(code === 'where' ? 'Quella persona si è alzata: riscegli il posto' : REFUSED[code]); return; }
    if (k === 'claim' && !fine) { this.claim = null; this.toast(code === 'online' ? 'Quel telefono è ancora collegato' : code === 'busy' ? 'Troppe richieste insieme: riprova tra poco' : 'Posto non più disponibile'); return; }
    if (k === 'tap' && (code === 'late' || code === 'wait')) { play('no'); buzz([30, 50, 30]); this.toast(REFUSED[code], 4200); return; }
    if (k === 'rename' && !fine) { this.toast(REFUSED[code]); return; }
    if (code === 'few' || code === 'noname') this.toast(REFUSED[code]); if (code === 'error') this.toast('Non ha funzionato: riprova');
  }

  // ---------------------------------------------------------------- tabellone
  changed() { if (this.dir?.idle && this.rolling >= 0 && this.dir.V.step !== this.rolling) this.rolling = -1; if (this.dir?.cur?.k === 'win' && !this.cheered) { this.cheered = true; confetti(document.body, { calm: calm.matches }); } this.draw(); }
  async ensureView() {
    if (this.view || this.making) return; this.making = true; const opt = { calm: calm.matches, me: this.ses?.pid, onCell: i => { play('tap'); this.open('cell', { i }); } };
    try { if (!WORLD || /[?&]2d/.test(location.search)) throw new Error('richiesto'); const m = await import('./gfx/world.js'); this.view = await m.createWorld(stage, opt); }
    catch (err) { console.info('Tabellone 2D:', err.message); stage.textContent = ''; const m = await import('./gfx/flat.js'); this.view = await m.createFlat(stage, opt); }
    this.view.onLost = () => this.fallback(opt); this.useView();
  }
  /** La grafica 3D puo' sparire (memoria, telefono bloccato a lungo): si ricrea una volta, poi si passa al 2D. */
  async fallback(opt) {
    const old = this.view; if (!old || this.making) return; this.making = true; this.view = null; if (this.dir) this.dir.view = null; try { old.dispose(); } catch { /* ok */ } stage.textContent = '';
    try { if (this.lost++) throw new Error('grafica persa due volte'); await new Promise(r => setTimeout(r, 400)); const m = await import('./gfx/world.js'); this.view = await m.createWorld(stage, opt); }
    catch (err) { console.info('Tabellone 2D:', err.message); stage.textContent = ''; const m = await import('./gfx/flat.js'); this.view = await m.createFlat(stage, opt); }
    this.view.onLost = () => this.fallback(opt); this.useView();
  }
  useView() { this.making = false; this.view.me = this.ses?.pid; this.view.show(!!this.staged); this.measure(); if (this.dir) { this.dir.view = this.view; if (this.dir.S) this.dir.jump(this.dir.S); } this.view.overview(this.wide); stage.classList.add('ready'); this.draw(); }
  /** La parte di tabellone in vista sta tra la striscia dei giocatori e la carta: la camera inquadra quella. */
  measure() { requestAnimationFrame(() => { const t = document.querySelector('.top')?.getBoundingClientRect().bottom || 120; this.view?.insets(t, Math.min(innerHeight * 0.56, Math.max(104, this.low || 0) + 14)); }); }
  inset(h) { if (Math.abs(h - (this.low || 0)) > 8) { this.low = h; this.measure(); } }
}

function Net({ app }) {
  const room = app.ses.room; const late = useLater('' + room.connected, 900);
  if (room.connected || !late) return null;
  return html`<div class="net" role="status"><i class="wait3"></i>Riconnessione… i tuoi tocchi non si perdono</div>`;
}

function Root({ app }) {
  const room = app.ses?.room; const S = room?.S; let main;
  if (app.leaving || app.trouble || (app.ses && !S)) main = html`<${Waiting} app=${app} />`;
  else if (!app.ses) main = html`<${Home} app=${app} />`;
  else if (!room.member) main = app.wantJoin && !app.gate && !app.claim && (S.phase === 'lobby' || S.phase === 'seats') ? html`<${Waiting} app=${app} />` : html`<${Gate} app=${app} S=${S} />`;
  else if (S.phase === 'lobby') main = html`<${Lobby} app=${app} S=${S} />`;
  else if (S.phase === 'seats') main = html`<${Seats} app=${app} S=${S} />`;
  else main = html`<${Game} app=${app} />`;
  const live = app.ses && S && !app.leaving && !app.trouble;
  return html`${main}
    ${live && html`<${Net} key=${app.ses.pid} app=${app} />`}
    ${(live && room.member || app.sheet?.k === 'rules') && html`<${Sheets} key=${app.sheet ? app.sheet.k + (app.sheet.i ?? '') : ''} app=${app} S=${S} />`}
    ${app.inactive && html`<div class="alert sleep" role="alertdialog" aria-label="Partita aperta altrove"><div class="alert-in"><h2>La partita è aperta in un’altra scheda</h2><p class="al-why">Si gioca da una sola alla volta, per non fare confusione con i tocchi.</p><${Btn} big onTap=${() => location.reload()}>Gioca qui<//></div></div>`}
    <div class="toasts" role="status" aria-live="polite">${app.toasts.map(t => html`<div key=${t.id} class="toast">${t.text}</div>`)}</div>`;
}

// ---------------------------------------------------------------- telefono
const app = new App(); window.sud = app;
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, unlock, { passive: true, capture: true });
document.addEventListener('visibilitychange', () => { const v = !document.hidden; app.ses?.room.setVisible(v); if (v) { keepAwake(); unlock(); if (app.dir?.S && app.dir.S !== app.dir.V) app.dir.jump(app.dir.S); } app.view?.awake?.(v); });
addEventListener('pageshow', e => { if (e.persisted) { app.ses?.room.wake(); keepAwake(); } });
addEventListener('pagehide', () => { app.ses?.persist(); app.ses?.room.pageHide(); });
addEventListener('online', () => app.ses?.room.wake());
addEventListener('offline', () => app.ses?.net?.lost());
addEventListener('storage', e => app.ses?.onStorage(e));
addEventListener('hashchange', () => { const c = hashCode(); if (!c || c === app.ses?.code) return; if (app.ses) { app.ses.persist(); location.reload(); } else { app.invite = c; app.draw(); } });
addEventListener('resize', () => { app.view?.resize(); app.measure(); app.draw(); });
document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });
document.fonts?.ready.then(() => app.draw()); document.fonts?.addEventListener?.('loadingdone', () => app.draw());
paper(); app.start();
if ('serviceWorker' in navigator && document.querySelector('script[type=importmap]') && !/[?&]nosw/.test(location.search)) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
