// Server statico di prova: serve il progetto sotto /sei-un-drago/ come fara' GitHub Pages.
// Uso: node tools/serve.mjs [porta]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/sei-un-drago/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.md': 'text/plain; charset=utf-8' };

export function serve(port = 8123, { log = false } = {}) {
  const srv = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/' || url.pathname === BASE.slice(0, -1)) { res.writeHead(302, { Location: BASE }); return res.end(); }
    let path = decodeURIComponent(url.pathname);
    if (!path.startsWith(BASE)) { res.writeHead(404); return res.end('404'); }
    path = normalize(join(root, path.slice(BASE.length) || 'index.html'));
    if (!path.startsWith(root + sep) || /[\\/](node_modules|\.git)[\\/]/.test(path)) { res.writeHead(403); return res.end(); }
    try {
      if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
      const body = await readFile(path);
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
      res.end(body);
      if (log) console.log(200, url.pathname);
    } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('404'); if (log) console.log(404, url.pathname); }
  });
  return new Promise((ok, ko) => { srv.once('error', ko); srv.listen(port, '127.0.0.1', () => ok({ srv, url: `http://localhost:${srv.address().port}${BASE}`, close: () => new Promise(r => { srv.closeAllConnections?.(); srv.close(r); }) })); });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) {
  const { url } = await serve(Number(process.argv[2]) || 8123, { log: true });
  console.log('In ascolto su ' + url);
}
