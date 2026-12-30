import test from 'node:test';
import assert from 'node:assert/strict';
import { spiral, PATH, CELLS, GOAL, GROUPS, PICK_TEXT, OPTION_TEXT } from '../../js/engine/board.js';

const at = i => `${PATH[i].x},${PATH[i].y}`;

test('la spirale ha 72 caselle, tutte diverse e consecutive', () => {
  assert.equal(PATH.length, 72);
  assert.equal(GOAL, 71);
  assert.equal(new Set(PATH.map(p => p.x + ',' + p.y)).size, 72);
  for (let i = 1; i < 72; i++) assert.equal(Math.abs(PATH[i].x - PATH[i - 1].x) + Math.abs(PATH[i].y - PATH[i - 1].y), 1, 'salto alla ' + i);
});

test('la spirale coincide con il tabellone originale tratto per tratto', () => {
  // y = 0 e' la riga in basso, x = 0 la colonna a sinistra
  const run = (from, to, x0, y0, dx, dy) => { for (let i = from, k = 0; i <= to; i++, k++) assert.equal(at(i), `${x0 + dx * k},${y0 + dy * k}`, 'casella ' + i); };
  run(0, 8, 0, 0, 1, 0);    // START e riga in basso verso destra
  run(9, 15, 8, 1, 0, 1);   // colonna destra in su
  run(16, 23, 7, 7, -1, 0); // riga in alto verso sinistra
  run(24, 29, 0, 6, 0, -1); // colonna sinistra in giu', la 29 sopra START
  run(30, 36, 1, 1, 1, 0);
  run(37, 41, 7, 2, 0, 1);
  run(42, 47, 6, 6, -1, 0);
  run(48, 51, 1, 5, 0, -1);
  run(52, 56, 2, 2, 1, 0);
  run(57, 59, 6, 3, 0, 1);
  run(60, 63, 5, 5, -1, 0);
  run(64, 65, 2, 4, 0, -1);
  run(66, 68, 3, 3, 1, 0);
  run(69, 69, 5, 4, 0, 1);
  run(70, 70, 4, 4, -1, 0);
  run(71, 71, 3, 4, 0, 0);
  assert.equal(at(15), '8,7');
  assert.equal(at(23), '0,7');
});

test('spirale generica: copre ogni griglia senza ripetizioni', () => {
  for (const [c, r] of [[1, 1], [1, 5], [5, 1], [2, 2], [3, 4], [9, 8]]) assert.equal(new Set(spiral(c, r).map(p => p.x + ',' + p.y)).size, c * r);
});

test('ogni casella ha testi completi, brevi e un gruppo valido', () => {
  assert.equal(CELLS.length, 72);
  CELLS.forEach((c, i) => {
    assert.ok(GROUPS[c.g], 'gruppo della ' + i);
    assert.ok(c.t && c.t.length <= 24, `titolo della ${i}: ${c.t}`);
    assert.ok(c.d && c.d.length <= 110, `testo della ${i}: ${c.d.length}`);
    assert.ok(c.s.length <= 2 && c.s.every(r => r.length <= 13), 'etichetta della ' + i);
  });
  for (const i of [8, 18, 28, 38, 48, 58, 68]) assert.equal(CELLS[i].g, 'salva');
  for (const k of Object.keys(PICK_TEXT)) assert.ok(PICK_TEXT[k].endsWith('?'));
  for (const k of Object.keys(OPTION_TEXT)) assert.equal(OPTION_TEXT[k].length, 2);
});
