// Prova lunga, da lanciare a mano: node tests/unit/soak.mjs [quante]
// Partite intere con arbitri che cadono, ricariche in massa, offline e messaggi persi, tutto insieme.
import { mock } from 'node:test';
import { World, assert } from './net-sim.mjs';
mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1.8e12 });
const runs = Number(process.argv[2] || 40);
let dice = 0, kills = 0, all = 0, off = 0, conflicts = 0, multi = 0, worst = 0;
for (let i = 0; i < runs; i++) {
  const n = 2 + (i % 7); const w = new World(1000 + i, n, { dup: 0.15, loss: i % 3 ? 0.05 : 0, lat: [10, i % 4 ? 200 : 900], brokers: 1 + (i % 3) });
  await w.setup();
  let next = w.t + 5000, double = 0; const back = [];
  const closed = () => w.phones.filter(p => !p.room).length;
  await w.until(() => {
    const live = w.hosts().filter(p => p.room.connected); // un arbitro fuori rete e' in pausa: non conta come secondo
    double = live.length > 1 ? double + 50 : 0; worst = Math.max(worst, double);
    if (double > 6000) { multi++; throw new Error('due arbitri collegati per oltre 6 secondi, seme ' + (1000 + i) + '\n' + w.dump()); }
    if (w.t > next) {
      const x = w.r(); next = w.t + 6000 + w.r() * 12000;
      if (x < 0.12) { all++; for (const p of w.phones) if (p.room) { p.close({ abrupt: w.r() < 0.5 }); back.push([w.t + w.r() * 5000, () => p.room || p.open()]); } }
      else if (x < 0.6) { const h = w.hosts()[0]; if (h && closed() < n - 1) { kills++; h.close({ abrupt: w.r() < 0.6 }); back.push([w.t + 800 + w.r() * 15000, () => h.room || h.open()]); } }
      else if (x < 0.85) { const p = w.phones[Math.floor(w.r() * n)]; if (p.room) { off++; const net = p.net; net.setOffline(true); back.push([w.t + 1000 + w.r() * 14000, () => { if (p.net === net && p.room) { net.offline = false; net.start(); p.room.wake(); } }]); } }
      else { const p = w.phones[Math.floor(w.r() * n)]; if (p.room) { p.room.setVisible(false); back.push([w.t + 500 + w.r() * 12000, () => p.room && p.room.setVisible(true)]); } }
    }
    for (const b of [...back]) if (w.t > b[0]) { back.splice(back.indexOf(b), 1); b[1](); }
    return w.phones.some(p => p.S && p.S.phase === 'end');
  }, 200 * 60000, 'fine partita, seme ' + (1000 + i));
  for (const b of back) b[1]();
  await w.until(() => w.same() && w.hosts().length === 1, 40000, 'convergenza, seme ' + (1000 + i));
  assert.ok(w.phones.every(p => p.S.phase === 'end'));
  dice += w.dice.size; conflicts += w.conflicts.length;
  if (w.conflicts.length) console.log('seme', 1000 + i, n, 'giocatori, tiri rivisti:', w.conflicts.length);
  w.end();
}
console.log(JSON.stringify({ partite: runs, tiri: dice, arbitriCaduti: kills, ricaricheInMassa: all, offline: off, tiriDiversi: conflicts, doppiArbitri: multi, sovrapposizioneMassimaMs: worst }));
process.exit(0);
