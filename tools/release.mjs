// Prepara una pubblicazione: alza il numero di versione e lo scrive negli indirizzi di tutti i file, cosi' un telefono
// non mescola mai pezzi vecchi e nuovi. Uso: npm run release   (oppure: node tools/release.mjs 12)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const walk = d => readdirSync(join(root, d)).flatMap(f => { const p = join(d, f); return statSync(join(root, p)).isDirectory() ? walk(p) : [p.replaceAll('\\', '/')]; });
const read = f => readFileSync(join(root, f), 'utf8');
const put = (f, t) => writeFileSync(join(root, f), t);
const swap = (t, re, by, what) => { if (!re.test(t)) throw new Error('Non trovo il punto da aggiornare: ' + what); return t.replace(re, () => by); };

const old = Number(/BUILD = (\d+)/.exec(read('js/version.js'))[1]);
const build = Number(process.argv[2]) || old + 1;
const js = [...walk('js'), ...walk('vendor').filter(f => f.endsWith('.js'))].sort();
const v = f => `${f}?v=${build}`;

put('js/version.js', swap(read('js/version.js'), /BUILD = \d+/, 'BUILD = ' + build, 'versione'));
const imports = js.map(f => `  "./${f}": "./${v(f)}"`).join(',\n');
put('index.html', swap(read('index.html'), /<!--versione-->[\s\S]*<!--\/versione-->/, `<!--versione-->
<link rel="stylesheet" href="${v('css/fonts.css')}">
<link rel="stylesheet" href="${v('css/style.css')}">
<script type="importmap">
{ "imports": {
${imports}
} }
</script>
<link rel="modulepreload" href="${v('js/main.js')}">
<script type="module" src="${v('js/main.js')}"></script>
<!--/versione-->`, 'index.html'));
const files = ['./', ...js.map(v), v('css/fonts.css'), v('css/style.css'), ...walk('fonts').filter(f => f.endsWith('.woff2')), ...walk('assets').filter(f => /\.webp$/.test(f)).map(v), 'assets/icona-192.png', 'manifest.webmanifest'];
put('sw.js', swap(swap(read('sw.js'), /const BUILD = \d+;/, `const BUILD = ${build};`, 'sw.js'), /const FILES = \[[\s\S]*?\];/, 'const FILES = [\n' + files.map(f => `  '${f}',`).join('\n') + '\n];', 'elenco dei file'));
const kb = files.slice(1).reduce((a, f) => a + statSync(join(root, f.split('?')[0])).size, 0) / 1024;
console.log(`Versione ${build}: ${files.length} file, ${Math.round(kb)} KB in tutto.`);
