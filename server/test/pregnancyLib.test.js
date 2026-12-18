// Semanas de embarazo, trimestres y tamaño del bebé (cliente)
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');
const load = () => import(pathToFileURL(path.join(__dirname, '../../client/src/lib/pregnancy.js')).href);

test('semanas y días cumplidos según la fecha probable de parto', async () => {
  const L = await load();
  const g = L.gestation('2027-02-14', '2026-12-18');          // faltan 58 días → 222 días = 31 semanas + 5
  assert.equal(g.left, 58); assert.equal(g.weeks, 31); assert.equal(g.extra, 5); assert.equal(g.trimester, 3);
  assert.equal(L.gestation('2027-02-14', '2027-02-14').weeks, 40);
  assert.equal(L.gestation('2027-02-14', '2027-02-20').left, -6);
});

test('trimestres: 1–13, 14–27 y 28 en adelante', async () => {
  const L = await load();
  const at = (w) => L.gestation('2027-02-14', new Date(Date.parse('2027-02-14T00:00:00Z') - (280 - w * 7) * 864e5).toISOString().slice(0, 10)).trimester;
  assert.deepEqual([at(5), at(13), at(14), at(27), at(28)], [1, 1, 2, 2, 3]);
});

test('tamaño del bebé existe de la semana 4 a la 42', async () => {
  const L = await load();
  assert.equal(L.sizeOf(3), null);
  for (let w = 4; w <= 45; w++) assert.ok(L.sizeOf(w).cm > 0);
  assert.equal(L.weekOf('2027-02-14', '2026-12-18'), 31);
});
