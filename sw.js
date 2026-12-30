// Tiene una copia del gioco sul telefono: se si ricarica senza rete la pagina si apre lo stesso e si rientra
// al proprio posto appena torna il collegamento. BUILD e FILES li scrive tools/release.mjs.
const BUILD = 7;
const FILES = [
  './',
  'js/app/director.js?v=7',
  'js/app/disk.js?v=7',
  'js/app/session.js?v=7',
  'js/app/sound.js?v=7',
  'js/engine/board.js?v=7',
  'js/engine/engine.js?v=7',
  'js/engine/names.js?v=7',
  'js/engine/validate.js?v=7',
  'js/gfx/confetti.js?v=7',
  'js/gfx/dragon.js?v=7',
  'js/gfx/flat.js?v=7',
  'js/gfx/icons.js?v=7',
  'js/gfx/look.js?v=7',
  'js/gfx/pawn-info.js?v=7',
  'js/gfx/pawns.js?v=7',
  'js/gfx/scenery.js?v=7',
  'js/gfx/shapes.js?v=7',
  'js/gfx/slots.js?v=7',
  'js/gfx/tiles.js?v=7',
  'js/gfx/world.js?v=7',
  'js/main.js?v=7',
  'js/net/crypto.js?v=7',
  'js/net/room.js?v=7',
  'js/net/transport.js?v=7',
  'js/ui/game.js?v=7',
  'js/ui/home.js?v=7',
  'js/ui/kit.js?v=7',
  'js/ui/lobby.js?v=7',
  'js/ui/paper.js?v=7',
  'js/ui/seats.js?v=7',
  'js/ui/sheets.js?v=7',
  'js/ui/texts.js?v=7',
  'js/version.js?v=7',
  'vendor/htm-preact-3.1.1.js?v=7',
  'vendor/mqtt-5.18.1.js?v=7',
  'vendor/qrcode-2.0.4.js?v=7',
  'vendor/three-0.170.0.min.js?v=7',
  'css/fonts.css?v=7',
  'css/style.css?v=7',
  'fonts/nunito-latin-ext-wght-normal.woff2',
  'fonts/nunito-latin-wght-normal.woff2',
  'fonts/titan-one-latin-400-normal.woff2',
  'fonts/titan-one-latin-ext-400-normal.woff2',
  'fonts/unbounded-latin-wght-normal.woff2',
  'assets/home.webp?v=7',
  'assets/pedine/avocado.webp?v=7',
  'assets/pedine/boccale.webp?v=7',
  'assets/pedine/cactus.webp?v=7',
  'assets/pedine/ciambella.webp?v=7',
  'assets/pedine/cocktail.webp?v=7',
  'assets/pedine/elmo.webp?v=7',
  'assets/pedine/fantasma.webp?v=7',
  'assets/pedine/fungo.webp?v=7',
  'assets/pedine/gatto.webp?v=7',
  'assets/pedine/papera.webp?v=7',
  'assets/pedine/peperoncino.webp?v=7',
  'assets/pedine/polpo.webp?v=7',
  'assets/pedine/razzo.webp?v=7',
  'assets/pedine/uovo.webp?v=7',
  'assets/icona-192.png',
  'manifest.webmanifest',
];
const CACHE = 'sud-' + BUILD;

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.all(FILES.map(async f => { try { const r = await fetch(new Request(f, { cache: 'reload' })); if (r.ok) await c.put(f, r); } catch { /* si prendera' al bisogno */ } }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  // Resta anche la versione precedente: chi sta giocando puo' ancora chiederne un pezzo.
  const old = (await caches.keys()).filter(k => k.startsWith('sud-') && k !== CACHE).sort((a, b) => b.slice(4) - a.slice(4));
  await Promise.all(old.slice(1).map(k => caches.delete(k)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== self.location.origin) return;
  if (q.mode === 'navigate') e.respondWith(page(q)); else if (u.pathname.startsWith(new URL('./', self.location.href).pathname)) e.respondWith(file(q));
});

/** La pagina arriva dalla rete, cosi' le novita' si vedono subito; la copia serve solo se la rete non risponde. */
async function page(q) {
  try {
    const r = await Promise.race([fetch(q), new Promise((_, no) => setTimeout(() => no(new Error('lenta')), 4500))]);
    if (r.ok || r.type === 'opaqueredirect') return r;
    throw new Error('risposta ' + r.status);
  } catch { return await caches.match('./') || fetch(q); }
}
/** I file hanno il numero di versione nell'indirizzo: la copia, se c'e', e' sempre quella giusta. */
async function file(q) {
  const hit = await caches.match(q.url);
  if (hit) return hit;
  const r = await fetch(q);
  if (r.ok && r.type === 'basic' && new URL(q.url).searchParams.has('v')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(q.url, copy)).catch(() => {}); }
  return r;
}
