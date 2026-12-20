const test = require('node:test');
const assert = require('node:assert');
const { frameSchema, toFrame, loadFrames, DEFAULT_FRAME } = require('../services/frame');

test('el encuadre acepta valores dentro de rango', () => {
  assert.ok(frameSchema.safeParse({ x: 0, y: 100, z: 100 }).success);
  assert.ok(frameSchema.safeParse({ x: 50, y: 50, z: 300 }).success);
});

test('el encuadre rechaza rangos, decimales, textos y campos extra', () => {
  for (const bad of [{ x: -1, y: 50, z: 100 }, { x: 50, y: 101, z: 100 }, { x: 50, y: 50, z: 99 }, { x: 50, y: 50, z: 301 },
    { x: 50.5, y: 50, z: 100 }, { x: '50', y: 50, z: 100 }, { x: 50, y: 50 }, { x: 50, y: 50, z: 100, file: 'x' }, null]) {
    assert.ok(!frameSchema.safeParse(bad).success, JSON.stringify(bad));
  }
});

test('toFrame devuelve el encuadre por defecto si no hay datos', () => {
  assert.deepStrictEqual(toFrame(undefined), DEFAULT_FRAME);
  assert.deepStrictEqual(toFrame({ focus_x: 20, focus_y: 70, zoom: 150 }), { x: 20, y: 70, z: 150 });
});

test('loadFrames consulta una sola vez, sin repetidos ni vacíos', async () => {
  const calls = [];
  const db = { query: async (sql, args) => { calls.push(args); return [[{ id: 4, focus_x: 10, focus_y: 20, zoom: 200 }]]; } };
  assert.deepStrictEqual(await loadFrames(db, [4, null, 4]), { 4: { x: 10, y: 20, z: 200 } });
  assert.deepStrictEqual(calls, [[[4]]]);
  assert.deepStrictEqual(await loadFrames(db, [null]), {});
  assert.strictEqual(calls.length, 1);
});
