const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const express = require('express');

// Base de datos simulada: responde según la tabla consultada
const calls = [];
const fakeDb = {
  async query(sql, args) {
    calls.push(sql);
    if (sql.startsWith('SELECT u.id, u.email')) {
      const sid = args[0];
      const u = { admin: { id: 1, email: 'admin@example.com', is_admin: 1, last_seen_at: new Date().toISOString().replace('T', ' ').slice(0, 19) }, user: { id: 2, email: 'user@example.com', is_admin: 0, last_seen_at: null } }[sid];
      return [[u]];
    }
    if (sql.startsWith('UPDATE users SET last_seen_at')) return [{}];
    if (sql.includes('FROM users') && sql.includes('AS total')) return [[{ total: '5', today: '1', d7: '2', d30: '4', google: '2', email: '3', admins: '1', active1: '1', active7: '3', active30: '4', ever_seen: '4' }]];
    if (sql.includes('(SELECT COUNT(*) FROM babies WHERE born = 1)')) return [[{ babies_born: '3', babies_pregnancy: '1', milestones: '10', photos: '20', checkups: '4', sleep_sessions: '8', posts_published: '3', posts_draft: '1', posts_public: '2', likes: '6', public_pages: '2', guests: '9', guests_replied: '5', notifications: '12', reminders: '5', reminders_sent: '2' }]];
    if (sql.includes('users_cur')) return [[{ users_cur: '2', users_prev: '1', posts_cur: '1', posts_prev: '0', events_cur: '1', events_prev: '1', notif_cur: '3', notif_prev: '2', active_cur: '3', active_prev: '2' }]];
    if (sql.includes('FROM events GROUP BY kind')) return [[{ kind: 'cumpleanos', c: '2' }, { kind: 'babyshower', c: '1' }]];
    if (sql.includes('FROM notifications WHERE') && sql.includes('GROUP BY kind')) return [[{ kind: 'rsvp', c: '3' }]];
    if (sql.includes('FROM memberships')) return [[{ role: 'owner', c: '3' }, { role: 'viewer', c: '2' }]];
    if (sql.startsWith('SELECT DATE(')) return [[{ d: new Date().toISOString().slice(0, 10), c: '1' }]];
    throw new Error('consulta inesperada ' + sql);
  },
};
require.cache[require.resolve('../config/db')] = { id: 'db', filename: 'db', loaded: true, exports: fakeDb };
const { loadUser, requireAdmin } = require('../middleware/auth');
const adminRouter = require('../routes/admin');
const { clearCache, fillDays } = require('../services/adminMetrics');

async function start() {
  const app = express();
  app.use(express.json());
  app.use(loadUser);
  app.use('/api/admin', adminRouter);
  app.get('/api/me', (req, res) => res.json(req.user));
  const srv = await new Promise(ok => { const s = app.listen(0, () => ok(s)); });
  const get = (p, sid) => fetch(`http://127.0.0.1:${srv.address().port}${p}`, { headers: sid ? { Cookie: 'sid=' + sid } : {} }).then(async r => ({ status: r.status, json: await r.json() }));
  return { get, close: () => srv.close() };
}

test('sin sesión 401, usuario normal 403, admin 200', async () => {
  const { get, close } = await start();
  try {
    assert.equal((await get('/api/admin/metrics')).status, 401);
    assert.equal((await get('/api/admin/metrics', 'user')).status, 403);
    assert.equal((await get('/api/admin/metrics', 'admin')).status, 200);
  } finally { close(); }
});

test('el usuario normal no dispara ninguna consulta de métricas', async () => {
  const { get, close } = await start();
  try {
    calls.length = 0;
    await get('/api/admin/metrics', 'user');
    assert.ok(!calls.some(s => s.includes('COUNT(*)')));
  } finally { close(); }
});

test('forma de la respuesta y tipos numéricos', async () => {
  clearCache();
  const { get, close } = await start();
  try {
    const { json: m } = await get('/api/admin/metrics?days=7', 'admin');
    assert.equal(m.days, 7);
    assert.equal(m.users.total, 5);
    assert.deepEqual(m.users.by_method, { with_google: 2, with_email_login: 3 });
    assert.equal(m.users.signups_series.length, 7);
    assert.ok(m.users.signups_series.every(s => /^\d{4}-\d{2}-\d{2}$/.test(s.date) && Number.isInteger(s.count)));
    assert.deepEqual(m.roles, { owners: 3, editors: 0, viewers: 2 });
    assert.equal(m.content.babies, 4);
    assert.deepEqual(m.events.by_kind, { cumpleanos: 2, babyshower: 1 });
    assert.equal(m.activity.recent_days.length, 7);
    assert.deepEqual(m.users.new_period, { current: 2, previous: 1 });
    assert.equal((await get('/api/admin/metrics?days=999', 'admin')).json.days, 30);
  } finally { close(); }
});

test('la respuesta no contiene datos privados (correos, nombres, textos)', async () => {
  clearCache();
  const { get, close } = await start();
  try {
    const { json } = await get('/api/admin/metrics?days=30', 'admin');
    const text = JSON.stringify(json);
    assert.ok(!text.includes('@') && !text.includes('example.com'));
    const keys = [];
    (function walk(o) { for (const [k, v] of Object.entries(o)) { keys.push(k); if (v && typeof v === 'object') walk(v); } })(json);
    for (const bad of ['email', 'password', 'password_hash', 'google_sub', 'name', 'title', 'note', 'body', 'slug', 'token']) assert.ok(!keys.includes(bad), bad);
  } finally { close(); }
});

test('/me expone is_admin solo del propio usuario, como booleano', async () => {
  const { get, close } = await start();
  try {
    const me = (await get('/api/me', 'admin')).json;
    assert.equal(me.is_admin, true); assert.equal(me.email, 'admin@example.com'); assert.ok(!('password_hash' in me));
    assert.equal((await get('/api/me', 'user')).json.is_admin, false);
  } finally { close(); }
});

test('requireAdmin: sin usuario 401, sin permiso 403', () => {
  const res = () => ({ code: 0, status(c) { this.code = c; return this; }, json() { return this; } });
  let r = res(); requireAdmin({}, r, () => assert.fail());
  assert.equal(r.code, 401);
  r = res(); requireAdmin({ user: { is_admin: false } }, r, () => assert.fail());
  assert.equal(r.code, 403);
  let ok = false; requireAdmin({ user: { is_admin: true } }, res(), () => { ok = true; });
  assert.ok(ok);
});

test('fillDays rellena con ceros los días sin datos', () => {
  const out = fillDays([{ d: '2026-12-20', c: '2' }], 3, new Date(2026, 11, 21));
  assert.deepEqual(out, [{ date: '2026-12-19', count: 0 }, { date: '2026-12-20', count: 2 }, { date: '2026-12-21', count: 0 }]);
});

test('ninguna ruta de la API escribe is_admin (sin asignación masiva)', () => {
  const fs = require('fs');
  const dirs = ['routes', 'services', 'jobs'].map(d => path.join(__dirname, '..', d));
  for (const d of dirs) for (const f of fs.readdirSync(d).filter(f => f.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(d, f), 'utf8');
    assert.ok(!/is_admin\s*=|SET[^;]*is_admin/i.test(src), `${d}/${f} escribe is_admin`);
  }
});
