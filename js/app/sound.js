// Suoni sintetizzati, vibrazione e schermo acceso. Nessun file audio.
import { disk } from './disk.js';

let ctx = null, out = null, noiseBuf = null;
export const audio = { mute: !!disk.get('mute', false) };

/** Il primo tocco sblocca l'audio (regola di Safari e Chrome). */
export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* non c'e' */ }
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ctx.destination);
      out = ctx.createGain(); out.gain.value = audio.mute ? 0 : 0.9; out.connect(comp);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { /* senza audio si gioca lo stesso */ }
}
export function setMute(m) { audio.mute = m; disk.set('mute', m); if (out) out.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.02); }

function tone(f, t, d, { type = 'sine', g = 0.2, to, a = 0.004, curve = 1 } = {}) {
  const at = ctx.currentTime + t; const o = ctx.createOscillator(), v = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + d * curve);
  v.gain.setValueAtTime(0.0001, at); v.gain.exponentialRampToValueAtTime(g, at + a); v.gain.exponentialRampToValueAtTime(0.0001, at + d);
  o.connect(v).connect(out); o.start(at); o.stop(at + d + 0.03);
}
function noise(t, d, { f = 1200, to, q = 1, g = 0.2, type = 'bandpass', a = 0.004 } = {}) {
  const at = ctx.currentTime + t; const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), v = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, at); if (to) b.frequency.exponentialRampToValueAtTime(to, at + d);
  v.gain.setValueAtTime(0.0001, at); v.gain.exponentialRampToValueAtTime(g, at + a); v.gain.exponentialRampToValueAtTime(0.0001, at + d);
  s.connect(b).connect(v).connect(out); s.start(at, Math.random() * 0.5); s.stop(at + d + 0.03);
}
const bell = (f, t, g = 0.16, d = 0.7) => { tone(f, t, d, { g }); tone(f * 2.76, t, d * 0.45, { g: g * 0.35 }); tone(f * 5.4, t, d * 0.2, { g: g * 0.15 }); };
const NOTE = n => 440 * 2 ** ((n - 69) / 12);
const PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86];

const BANK = {
  tap: () => { tone(520, 0, 0.07, { type: 'triangle', g: 0.14, to: 380 }); noise(0, 0.03, { f: 3000, g: 0.05 }); },
  pop: () => { tone(300, 0, 0.13, { g: 0.2, to: 760 }); },
  back: () => { tone(500, 0, 0.12, { type: 'triangle', g: 0.12, to: 260 }); },
  no: () => { tone(196, 0, 0.14, { type: 'square', g: 0.06 }); tone(165, 0.12, 0.2, { type: 'square', g: 0.06 }); },
  shake: () => { for (let i = 0; i < 6; i++) noise(i * 0.055 + Math.random() * 0.02, 0.04, { f: 1800 + Math.random() * 1400, q: 3, g: 0.2 }); },
  knock: (k = 0) => { tone(210 - k * 30, 0, 0.1, { type: 'triangle', g: 0.3 / (k + 1), to: 90 }); noise(0, 0.05, { f: 1500, q: 1.5, g: 0.22 / (k + 1) }); },
  step: (k = 0) => { const f = NOTE(PENTA[k % PENTA.length] + 12); tone(f, 0, 0.12, { type: 'triangle', g: 0.13 }); noise(0, 0.04, { f: 700, q: 1, g: 0.1 }); },
  fly: () => { noise(0, 0.75, { f: 300, to: 2200, q: 1.2, g: 0.2, a: 0.25 }); tone(260, 0.05, 0.6, { g: 0.07, to: 900, a: 0.2 }); },
  land: () => { tone(150, 0, 0.2, { type: 'triangle', g: 0.32, to: 60 }); noise(0, 0.12, { f: 500, q: 0.8, g: 0.2 }); },
  card: () => { noise(0, 0.16, { f: 900, to: 3600, q: 0.9, g: 0.12 }); bell(NOTE(76), 0.08, 0.09, 0.4); },
  free: () => { [72, 76, 79].forEach((n, i) => bell(NOTE(n), i * 0.09, 0.1, 0.5)); },
  turn: () => { bell(NOTE(74), 0, 0.15, 0.5); bell(NOTE(81), 0.13, 0.16, 0.8); },
  drink: () => { // corno da taverna, poi tre rintocchi: si deve sentire anche con la musica
    for (const [n, t, d] of [[55, 0, 0.2], [55, 0.24, 0.12], [62, 0.4, 0.5]]) { tone(NOTE(n), t, d, { type: 'sawtooth', g: 0.13, a: 0.02 }); tone(NOTE(n) * 1.005, t, d, { type: 'square', g: 0.07, a: 0.02 }); }
    [86, 86, 91].forEach((n, i) => bell(NOTE(n), 0.86 + i * 0.13, 0.17, 0.6));
  },
  gulp: () => { for (let i = 0; i < 3; i++) tone(240 + i * 40, i * 0.13, 0.11, { g: 0.22, to: 110 + i * 26 }); bell(NOTE(84), 0.42, 0.1, 0.5); },
  seat: (k = 0) => { bell(NOTE(PENTA[k % PENTA.length] + 7), 0, 0.2, 0.8); tone(NOTE(PENTA[k % PENTA.length] - 5), 0, 0.2, { type: 'triangle', g: 0.2 }); },
  quake: () => { noise(0, 1.3, { f: 90, q: 0.7, g: 0.6, type: 'lowpass', a: 0.1 }); tone(55, 0, 1.1, { type: 'sawtooth', g: 0.12, to: 38 }); },
  bath: () => { noise(0, 0.9, { f: 700, to: 240, q: 1.4, g: 0.25, a: 0.08 }); },
  join: () => { bell(NOTE(72), 0, 0.1, 0.4); bell(NOTE(79), 0.09, 0.1, 0.5); },
  win: () => {
    [[60, 0], [64, 0.14], [67, 0.28], [72, 0.42], [67, 0.6], [72, 0.74], [76, 0.92]].forEach(([n, t]) => { tone(NOTE(n), t, 0.3, { type: 'sawtooth', g: 0.1, a: 0.015 }); tone(NOTE(n + 12), t, 0.3, { type: 'triangle', g: 0.12 }); });
    [60, 64, 67, 72, 76].forEach(n => tone(NOTE(n), 1.15, 1.6, { type: 'sawtooth', g: 0.06, a: 0.03 })); [84, 88, 91, 96, 100].forEach((n, i) => bell(NOTE(n), 1.2 + i * 0.09, 0.12, 1.2));
    noise(1.1, 1.4, { f: 5000, q: 0.5, g: 0.07, a: 0.02 });
  },
};
export function play(name, arg) {
  if (audio.mute || !ctx || ctx.state !== 'running' || document.hidden) return;
  try { BANK[name]?.(arg); } catch { /* ok */ }
}

/** Android vibra; iOS non lo permette ai siti e quindi conta su suono e schermo intero. */
export function buzz(pattern) { try { if (!document.hidden && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(pattern); } catch { /* ok */ } }

let lock = null, wanted = false;
/** Tiene lo schermo acceso durante la partita, dove il browser lo consente. */
export async function keepAwake(on = wanted) {
  wanted = on;
  try {
    if (!on) { await lock?.release(); lock = null; return; }
    if (document.hidden || (lock && !lock.released) || !navigator.wakeLock) return;
    lock = await navigator.wakeLock.request('screen');
  } catch { lock = null; }
}
