// Controlla che il tocco attraversi lo strato dell'interfaccia e apra la casella giusta.
import { Table, check, wait } from './lib.mjs';
import { PATH, COLS, ROWS } from '../../js/engine/board.js';

const t = await Table.open({ query: '?nosw&2d' });
try {
  await t.lobby(['Marco', 'Giulia']);
  await t.seats(t.phones, t.phones[0]);
  await t.start();
  for (const phone of t.phones) {
    await phone.see('.flat-w');
    for (const wide of [false, true]) {
      if (wide) await phone.tap('[aria-label="Vedi tutto il tabellone"]');
      await wait(1400);
      const points = await phone.page.evaluate(({ path, cols, rows }) => {
        const rect = document.querySelector('.flat-w').getBoundingClientRect();
        return path.map(({ x, y }, i) => [
          i, rect.left + (x + .5) * rect.width / cols,
          rect.top + (rows - y - .5) * rect.height / rows
        ]).filter(([, x, y]) => document.elementFromPoint(x, y)?.closest('.flat'));
      }, { path: PATH, cols: COLS, rows: ROWS });
      check(points.length > (wide ? 60 : 8), 'caselle raggiungibili ' + points.length);
      for (const [i, x, y] of points.filter((_, n) => n % (wide ? 6 : 3) === 0)) {
        await phone.page.touchscreen.tap(x, y);
        await phone.see('dialog[open]', 3000);
        check(await phone.page.evaluate(() => window.sud.sheet?.i) === i, 'casella ' + i);
        await phone.page.locator('dialog[open] .x').tap({ timeout: 5000 });
        await phone.page.waitForFunction(() => !document.querySelector('dialog[open]'));
      }
    }
  }
  check(!t.errors.length, t.errors.join(' | '));
} finally { await t.close(); }
