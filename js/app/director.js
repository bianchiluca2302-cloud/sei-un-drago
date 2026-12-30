// La regia: lo stato vero arriva tutto insieme, sullo schermo si racconta un pezzo alla volta.
// V e' lo stato gia' mostrato, S quello vero, cur l'animazione in corso.

import { play, buzz } from './sound.js';

const FX_KEPT = 28;
const NOTE_MS = 2300;

export class Director {
  constructor({ onChange, onToast, me }) {
    Object.assign(this, { onChange, onToast, me });
    this.V = null; this.S = null; this.last = 0; this.q = []; this.cur = null; this.view = null; this.gen = 0; this.cut = null;
    this.waiters = new Set();
  }

  /** Mostra subito uno stato, senza raccontare quello che e' successo prima. */
  jump(S) {
    this.gen++; this.S = this.V = S; this.last = S.fxn; this.q = []; this.cur = null; this.busy = false; this.pos = null;
    for (const f of [...this.waiters]) f(); this.waiters.clear();
    this.view?.setState(S);
    this.onChange();
  }

  push(S) {
    if (!this.S || S.fxn < this.last || S.code !== this.S.code) return this.jump(S);
    const fresh = S.fx.filter(f => f.i > this.last);
    const lost = S.fxn - this.last > fresh.length || fresh.length >= FX_KEPT;
    const turns = [...this.q, ...fresh].filter(f => f.k === 'turn').length;
    const was = this.S.phase; this.S = S;
    // In due, se una persona lascia si torna in lobby: chi resta deve sapere perche'.
    const gone = was === 'play' && S.phase === 'lobby' && fresh.find(f => f.k === 'left' || f.k === 'kick');
    if (gone) { this.jump(S); return this.onToast({ ...gone, alone: true }); }
    if (document.hidden || lost || turns > 2 || (S.phase !== 'play' && S.phase !== 'end')) return this.jump(S);
    this.last = S.fxn;
    this.q.push(...fresh);
    if (this.busy) return this.onChange();
    if (this.q.length) this.run(); else { this.V = S; this.view?.sync(S); this.onChange(); }
  }

  get idle() { return !this.busy; }

  sleep(ms, cuttable) {
    return new Promise(res => {
      const done = () => { clearTimeout(t); this.waiters.delete(done); if (this.cut === done) this.cut = null; res(); };
      const t = setTimeout(done, ms);
      this.waiters.add(done);
      if (cuttable) this.cut = done;
    });
  }
  /** Un tocco chiude in anticipo la carta che si leggerebbe per qualche secondo. */
  skip() { this.cut?.(); }

  async run() {
    const gen = ++this.gen; this.busy = true;
    while (this.q.length) {
      const f = this.q.shift(); this.cur = f; this.onChange();
      try { await Promise.race([this.show(f), this.guard(f)]); } catch (err) { console.warn('animazione', err); }
      if (gen !== this.gen) return;
    }
    this.cur = null; this.busy = false; this.V = this.S; this.view?.sync(this.S); this.onChange();
  }
  /** Se un'animazione si pianta (scheda rallentata, grafica persa) la partita va avanti lo stesso. */
  guard(f) { return this.sleep(f.k === 'walk' ? 1500 + Math.abs(f.t - f.f) * 700 : f.k === 'win' ? 7000 : 5000); }

  async show(f) {
    const { view } = this;
    switch (f.k) {
      case 'turn': view?.turn(f.p); if (f.p === this.me) { play('turn'); buzz([60, 60, 60]); } return this.sleep(260);
      case 'die': { const rest = () => { this.rest = f.i; this.onChange(); }; if (view) return view.roll(f.v, f.p, rest); rest(); return this.sleep(900); }
      case 'walk': return view ? view.walk(f.p, f.f, f.t) : this.sleep(300);
      case 'fly': return view ? view.fly(f.p, f.f, f.t) : this.sleep(300);
      case 'note':
        play(f.m === 'terremoto' ? 'quake' : ['libera', 'salvo', 'salvi', 'primo', 'rinuncia', 'bacio'].includes(f.m) ? 'free' : 'card');
        if (f.m === 'terremoto') view?.quake?.();
        return this.sleep(NOTE_MS, true);
      case 'win': play('win'); buzz([90, 60, 90, 60, 260]); return view ? view.win(f.p) : this.sleep(1200);
      default:
        if (f.k === 'join') play('join'); if (f.k === 'bath') play('bath');
        this.onToast(f); if (f.k === 'join' || f.k === 'left' || f.k === 'kick') view?.sync(this.S);
        return this.sleep(f.k === 'skip' || f.k === 'out' ? 700 : 60);
    }
  }
}
