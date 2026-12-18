// Cálculos de la rutina de sueño (cliente): cruce de medianoche, solapes y promedios
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');
const load = () => import(pathToFileURL(path.join(__dirname, '../../client/src/lib/sleep.js')).href);
const S = (kind, start, end) => ({ kind, start, end, open: false, to: end });

test('una noche que cruza la medianoche se reparte entre dos días sin duplicar', async () => {
  const L = await load();
  const list = [S('night', '2026-12-01T21:00', '2026-12-02T06:00')];
  const rows = L.perDay(list, ['2026-12-01', '2026-12-02']);
  assert.equal(rows[0].night, 180); assert.equal(rows[1].night, 360);
  assert.equal(rows[0].night + rows[1].night, 540);
});

test('registros que se solapan cuentan cada minuto una sola vez', async () => {
  const L = await load();
  const list = [S('nap', '2026-12-02T10:00', '2026-12-02T11:30'), S('nap', '2026-12-02T11:00', '2026-12-02T12:00')];
  const [r] = L.perDay(list, ['2026-12-02']);
  assert.equal(r.nap, 120);
});

test('dayPieces completa con tramos despierto y hoy llega solo hasta ahora', async () => {
  const L = await load();
  const segs = L.segments([S('night', '2026-12-01T21:00', '2026-12-02T06:00'), S('nap', '2026-12-02T13:00', '2026-12-02T14:00')]);
  const p = L.dayPieces('2026-12-02', segs, 15 * 60);
  assert.deepEqual(p.map(x => [x.kind, x.from, x.to]), [['night', 0, 360], ['awake', 360, 780], ['nap', 780, 840], ['awake', 840, 900]]);
  assert.deepEqual(L.dayPieces('2026-12-05', segs, null), []);
});

test('promedios: despierto = 24 h menos el sueño y hora de dormir circular', async () => {
  const L = await load();
  const list = [S('night', '2026-12-01T23:50', '2026-12-02T07:00'), S('night', '2026-12-02T00:10', '2026-12-02T07:10'), S('nap', '2026-12-02T13:00', '2026-12-02T14:00')];
  const days = ['2026-12-01', '2026-12-02'];
  const rows = L.perDay(list, days);
  const st = L.stats(list, rows, '', '2026-12-03T12:00');
  assert.equal(st.awake, (1440 - rows[0].total + 1440 - rows[1].total) / 2);
  assert.equal(st.napTotal, 30);
  assert.equal(Math.round(st.bedtime), 0);   // 23:50 y 00:10 → medianoche
});
