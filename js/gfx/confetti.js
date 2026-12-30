// Coriandoli su un canvas sopra a tutto: uguali con e senza 3D.
const COLORS = ['#FF5A36', '#FFC233', '#17A88B', '#8B4DFF', '#2FA8FF', '#FF6FAE', '#FFF4DC'];
export function confetti(host, { n = 150, ms = 5200, calm = false } = {}) {
  const cv = document.createElement('canvas'); cv.className = 'confetti'; host.append(cv);
  const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight; cv.width = w * d; cv.height = h * d; const x = cv.getContext('2d'); x.scale(d, d);
  const bits = Array.from({ length: calm ? 40 : n }, (_, i) => ({ x: Math.random() * w, y: calm ? Math.random() * h * 0.6 : -20 - Math.random() * h * 0.8, vx: (Math.random() - 0.5) * 60, vy: 120 + Math.random() * 160, r: Math.random() * 6, vr: (Math.random() - 0.5) * 9, s: 6 + Math.random() * 8, c: COLORS[i % COLORS.length], k: Math.random() * 6 }));
  let t0 = 0, last = 0;
  const frame = t => {
    t0 ||= t; const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t; const age = t - t0; x.clearRect(0, 0, w, h); x.globalAlpha = Math.max(0, Math.min(1, (ms - age) / 900));
    for (const b of bits) { if (!calm) { b.x += (b.vx + Math.sin(t / 420 + b.k) * 46) * dt; b.y += b.vy * dt; b.r += b.vr * dt; } x.save(); x.translate(b.x, b.y); x.rotate(b.r); x.scale(1, Math.cos(b.r * 2.3)); x.fillStyle = b.c; x.fillRect(-b.s / 2, -b.s / 3.2, b.s, b.s / 1.6); x.restore(); }
    if (age < ms && cv.isConnected) requestAnimationFrame(frame); else cv.remove();
  };
  requestAnimationFrame(frame);
}
