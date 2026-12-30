// Mette insieme cifratura, broker, stanza e memoria del telefono.
import mqtt from '../../vendor/mqtt-5.18.1.js';
import { Room } from '../net/room.js';
import { Transport } from '../net/transport.js';
import { Codec, deriveRoom, rid } from '../net/crypto.js';
import { BUILD } from '../version.js';
import { disk, saveRoom, forgetRoom } from './disk.js';

export class Session {
  /** saved: { pid, S, out } di una partita gia' aperta su questo telefono. on(evento, dati) riceve gli eventi della stanza. */
  constructor({ code, saved = null, on }) {
    this.code = code; this.closed = false; this.keep = !!saved; this.createdAt = Date.now();
    const me = { pid: saved?.pid || rid('p'), sid: rid('s'), boot: Date.now() };
    this.data = { code, pid: me.pid, S: saved?.S || null, out: saved?.out || [], at: Date.now() };
    this.room = new Room({
      code, me, build: BUILD, state: this.data.S, outbox: this.data.out.map(o => ({ cmd: o.cmd, at: o.at, sent: 0 })),
      on: (t, d) => { if (!this.closed) on(t, d); },
      store: {
        save: S => { this.data.S = S; this.persist(); },
        outbox: list => { this.data.out = list.map(o => ({ cmd: o.cmd, at: o.at })); if (list.length) this.keep = true; this.persist(); },
      },
    });
    this.claimTab();
  }

  get pid() { return this.room.me.pid; }

  /** Si salva da quando si e' (o si sta entrando) al tavolo: chi guarda soltanto non lascia tracce. */
  persist() {
    if (this.closed || !this.room || !this.room.active) return;
    if (this.room.member) this.keep = true;
    if (!this.keep) return;
    this.data.at = Date.now();
    saveRoom(this.data);
    if (this.room.member && disk.get('last') !== this.code) disk.set('last', this.code);
  }

  /** Due schede dello stesso browser: vale l'ultima aperta, e l'altra lo sa subito anche senza rete. */
  claimTab() { disk.set('tab', { sid: this.room.me.sid, code: this.code }); }
  onStorage(e) {
    if (e.key !== 'sud.tab' || !e.newValue) return;
    try { const t = JSON.parse(e.newValue); if (t.code === this.code && t.sid !== this.room.me.sid) this.room.deactivate(); } catch { /* ok */ }
  }

  async start() {
    const { key, topic } = await deriveRoom(this.code);
    if (this.closed) return;
    const { room } = this;
    const net = new Transport({
      mqtt, topic, will: () => room.will(),
      onMessage: (ch, bytes, info) => room.receive(ch, bytes, info),
      onStatus: (l, up) => { if (up) room.linkUp(); else room.linkDown(); },
    });
    this.net = net;
    room.attach(net, new Codec(key));
    net.start();
  }

  close() { if (this.closed) return; this.persist(); this.closed = true; this.room.close(); }
  forget() { this.closed = true; this.room.close(); forgetRoom(this.code); }

  /** Uscita definitiva, chiesta e confermata. */
  async leave() {
    this.closed = true; forgetRoom(this.code);
    try { await this.room.leave(); } finally { this.room.close(); }
  }

  /** Il capotavola ha confermato: questo telefono prende il posto di un giocatore scollegato. */
  takeSeat(pid) { this.closed = true; this.room.close(); return { code: this.code, pid, S: this.room.S, out: [], at: Date.now() }; }
}
