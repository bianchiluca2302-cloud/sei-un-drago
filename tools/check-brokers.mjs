// Verifica quali broker MQTT pubblici rispondono davvero: connessione, eco, retained, scadenza, pulizia.
// Uso: node tools/check-brokers.mjs
import mqtt from 'mqtt';
import { randomBytes } from 'node:crypto';

const URLS = process.argv.slice(2).length ? process.argv.slice(2) : [
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
  'wss://test.mosquitto.org:8081',
  'wss://mqtt.eclipseprojects.io:443/mqtt',
];
const wait = ms => new Promise(r => setTimeout(r, ms));

async function check(url) {
  const id = randomBytes(8).toString('hex');
  const topic = `sudtest/${id}/s`;
  const t0 = performance.now();
  const out = { url };
  const open = () => new Promise((res, rej) => {
    const c = mqtt.connect(url, { protocolVersion: 5, clean: true, clientId: 'sudt' + randomBytes(6).toString('hex'), keepalive: 20, reconnectPeriod: 0, connectTimeout: 9000 });
    const to = setTimeout(() => { c.end(true); rej(new Error('timeout')); }, 10000);
    c.once('connect', () => { clearTimeout(to); res(c); });
    c.once('error', e => { clearTimeout(to); c.end(true); rej(e); });
  });
  try {
    const a = await open();
    out.connectMs = Math.round(performance.now() - t0);
    await a.subscribeAsync(topic, { qos: 0 });
    const lat = [];
    for (let i = 0; i < 6; i++) {
      const s = performance.now();
      await new Promise((res, rej) => {
        const to = setTimeout(() => rej(new Error('eco assente')), 5000);
        a.once('message', () => { clearTimeout(to); lat.push(performance.now() - s); res(); });
        a.publish(topic, Buffer.from('ping' + i), { qos: 0 });
      });
      await wait(120);
    }
    out.echoMs = Math.round(lat.sort((x, y) => x - y)[Math.floor(lat.length / 2)]);
    // retained con scadenza
    await a.publishAsync(topic, randomBytes(6000), { qos: 1, retain: true, properties: { messageExpiryInterval: 3600 } });
    await wait(300);
    const b = await open();
    out.retained = await new Promise(res => {
      const to = setTimeout(() => res(false), 4000);
      b.once('message', (t, p, k) => { clearTimeout(to); res(p.length === 6000 && k.retain === true); });
      b.subscribe(topic);
    });
    await a.publishAsync(topic, Buffer.alloc(0), { qos: 1, retain: true });
    await wait(300);
    const c = await open();
    out.cleaned = await new Promise(res => {
      const to = setTimeout(() => res(true), 1800);
      c.once('message', () => { clearTimeout(to); res(false); });
      c.subscribe(topic);
    });
    a.end(true); b.end(true); c.end(true);
    out.ok = true;
  } catch (e) { out.ok = false; out.err = e.message || String(e); }
  return out;
}
console.table(await Promise.all(URLS.map(check)));
process.exit(0);
