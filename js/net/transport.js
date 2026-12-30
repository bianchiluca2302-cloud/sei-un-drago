// Collegamenti MQTT in parallelo verso piu' broker pubblici. Ogni messaggio parte su tutti quelli attivi
// e viene consegnato una volta sola: finche' un broker comune resta su, la partita continua.

export const BROKERS = [
  { id: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt', v: 5 },
  { id: 'EMQX', url: 'wss://broker.emqx.io:8084/mqtt', v: 5 },
  { id: 'shiftr', url: 'wss://public.cloud.shiftr.io:443', v: 4, username: 'public', password: 'public' },
  { id: 'Coreflux', url: 'wss://iot.coreflux.cloud:443/mqtt', v: 5 },
];
/** Usato solo se restano meno di due collegamenti. */
export const RESERVE = [
  { id: 'Mosquitto', url: 'wss://test.mosquitto.org:8081', v: 5 },
];

const RETAIN_S = 86400;
const DEAD_MS = 9000;
const SEEN_MAX = 600;

export class Transport {
  constructor({ mqtt, topic, will, brokers = BROKERS, reserve = RESERVE, onMessage, onStatus }) {
    this.mqtt = mqtt; this.topic = topic; this.will = will;
    this.onMessage = onMessage; this.onStatus = onStatus;
    this.links = brokers.map(b => this.mkLink(b));
    this.reserve = reserve;
    this.seen = new Map();
    this.stopped = false;
    this.lowSince = 0;
  }

  mkLink(b) { return { b, c: null, up: false, tries: 0, nextAt: 0, lastRx: 0, upAt: 0, gen: 0 }; }

  start() { for (const l of this.links) this.open(l); }

  get up() { let n = 0; for (const l of this.links) if (l.up) n++; return n; }
  /** Ultimo segno di vita ricevuto da un broker qualsiasi (compresa l'eco dei propri messaggi). */
  get lastRx() { return Math.max(0, ...this.links.map(l => l.lastRx)); }
  names() { return this.links.filter(l => l.up).map(l => l.b.id); }

  async open(l) {
    if (this.stopped) return;
    const gen = ++l.gen;
    l.up = false; l.nextAt = 0;
    const b = l.b;
    let will;
    try { will = this.will ? { topic: this.topic + '/m', payload: this.pack(await this.will()), qos: 0, retain: false } : undefined; } catch { /* senza testamento */ }
    if (gen !== l.gen || this.stopped) return;
    let c;
    try {
      c = this.mqtt.connect(b.url, {
        protocolVersion: b.v, clean: true, keepalive: 30, reconnectPeriod: 0, connectTimeout: 9000,
        queueQoSZero: false, resubscribe: false, clientId: 'sud' + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8),
        username: b.username, password: b.password, will,
      });
    } catch { this.retry(l); return; }
    l.c = c;
    const mine = () => gen === l.gen;
    c.on('connect', () => {
      if (!mine()) return;
      c.subscribe([this.topic + '/s', this.topic + '/m'], { qos: 0 }, err => {
        if (!mine()) return;
        if (err) { this.drop(l); return; }
        l.up = true; l.tries = 0; l.upAt = l.lastRx = Date.now();
        this.onStatus?.(l, true);
      });
    });
    c.on('message', (topic, payload, packet) => {
      if (!mine()) return;
      l.lastRx = Date.now();
      const ch = topic.slice(-1);
      if (!payload.length || topic !== this.topic + '/' + ch) return;
      const bytes = new Uint8Array(payload);
      let key = ''; for (let i = 0; i < 13; i++) key += String.fromCharCode(bytes[i]);
      if (this.seen.has(key)) return;
      this.seen.set(key, 1);
      if (this.seen.size > SEEN_MAX) this.seen.delete(this.seen.keys().next().value);
      this.onMessage(ch, bytes, { retained: !!packet.retain, link: b.id });
    });
    c.on('close', () => { if (mine()) this.drop(l); });
    c.on('error', () => { if (mine()) this.drop(l); });
  }

  pack(bytes) { return this.mqtt.toBuffer ? this.mqtt.toBuffer(bytes) : bytes; }

  drop(l) {
    const was = l.up;
    l.gen++; l.up = false;
    const c = l.c; l.c = null;
    if (c) { c.on('error', () => {}); try { c.end(true); } catch { /* gia' chiuso */ } }
    this.retry(l);
    if (was) this.onStatus?.(l, false);
  }

  retry(l) {
    if (this.stopped) return;
    const wait = Math.min(12000, 700 * 2 ** l.tries) * (0.8 + Math.random() * 0.4);
    l.tries++;
    l.nextAt = Date.now() + wait;
  }

  /** Da chiamare spesso: riapre i collegamenti caduti e scova quelli morti in silenzio. */
  tick(now = Date.now()) {
    if (this.stopped) return;
    for (const l of this.links) {
      if (l.up && now - l.lastRx > DEAD_MS && now - l.upAt > DEAD_MS) this.drop(l);
      else if (!l.c && l.nextAt && now >= l.nextAt) this.open(l);
    }
    if (this.up >= 2) this.lowSince = 0;
    else {
      this.lowSince ||= now;
      if (now - this.lowSince > 7000 && this.reserve.length) for (const b of this.reserve.splice(0)) { const l = this.mkLink(b); this.links.push(l); this.open(l); }
    }
  }

  /** Il telefono si e' risvegliato: i collegamenti rimasti muti si rifanno subito, senza aspettare. */
  kick(maxSilence = 4000) {
    const now = Date.now();
    for (const l of this.links) {
      l.tries = 0;
      if (l.up && now - l.lastRx > maxSilence) { l.up = false; const c = l.c; l.gen++; l.c = null; try { c?.end(true); } catch { /* ok */ } this.onStatus?.(l, false); this.open(l); }
      else if (!l.up && !l.c) this.open(l);
      else if (!l.up && l.c && now - (l.openAt || 0) > 5000) this.open(l);
    }
  }

  send(ch, bytes, { retain = false } = {}) {
    const p = this.pack(bytes);
    let n = 0;
    for (const l of this.links) if (l.up && l.c) {
      const o = { qos: 0, retain };
      if (retain && l.b.v === 5) o.properties = { messageExpiryInterval: RETAIN_S };
      try { l.c.publish(this.topic + '/' + ch, p, o); n++; } catch { this.drop(l); }
    }
    return n;
  }

  /** Toglie lo stato conservato dai broker (messaggio vuoto con retain). */
  clearRetained() {
    for (const l of this.links) if (l.up && l.c) try { l.c.publish(this.topic + '/s', this.pack(new Uint8Array(0)), { qos: 1, retain: true }); } catch { /* ok */ }
  }

  stop() {
    this.stopped = true;
    for (const l of this.links) { l.gen++; l.up = false; const c = l.c; l.c = null; if (c) { c.on('error', () => {}); try { c.end(false, {}, () => {}); } catch { /* ok */ } } }
  }
}
