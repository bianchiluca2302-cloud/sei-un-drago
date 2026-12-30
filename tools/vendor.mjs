// Copia in vendor/ e fonts/ le librerie installate da npm a versione fissata. Uso: npm run vendor
import { copyFileSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = p => join(root, 'node_modules', p);
const ver = p => JSON.parse(readFileSync(nm(p + '/package.json'), 'utf8')).version;

const LIB = [
  ['three', 'build/three.module.min.js', v => `three-${v}.min.js`, 'MIT', 'LICENSE'],
  ['mqtt', 'dist/mqtt.esm.js', v => `mqtt-${v}.js`, 'MIT', 'LICENSE.md'],
  ['htm', 'preact/standalone.module.js', v => `htm-preact-${v}.js`, 'Apache-2.0 (htm), MIT (preact)', 'LICENSE'],
  ['qrcode-generator', 'dist/qrcode.mjs', v => `qrcode-${v}.js`, 'MIT', null],
];
const FONT = [
  ['@fontsource-variable/unbounded', 'unbounded-latin-wght-normal.woff2', 'Unbounded'],
  ['@fontsource/titan-one', 'titan-one-latin-400-normal.woff2', 'Titan One'],
  ['@fontsource/titan-one', 'titan-one-latin-ext-400-normal.woff2', 'Titan One'],
  ['@fontsource-variable/nunito', 'nunito-latin-wght-normal.woff2', 'Nunito'],
  ['@fontsource-variable/nunito', 'nunito-latin-ext-wght-normal.woff2', 'Nunito'],
];
for (const d of ['vendor', 'fonts']) { rmSync(join(root, d), { recursive: true, force: true }); mkdirSync(join(root, d)); }
let notes = '# Librerie e caratteri inclusi\n\nCopiati da npm con `npm run vendor`, versioni fissate in package.json.\n\n| Pacchetto | Versione | Licenza | File |\n|---|---|---|---|\n';
for (const [pkg, src, name, lic] of LIB) { const v = ver(pkg); copyFileSync(nm(`${pkg}/${src}`), join(root, 'vendor', name(v))); notes += `| ${pkg} | ${v} | ${lic} | vendor/${name(v)} |\n`; }
for (const [pkg, file, fam] of FONT) { copyFileSync(nm(`${pkg}/files/${file}`), join(root, 'fonts', file)); notes += `| ${fam} (${pkg}) | ${ver(pkg)} | OFL-1.1 | fonts/${file} |\n`; }
writeFileSync(join(root, 'vendor', 'LICENZE.md'), notes);
console.log(notes);
