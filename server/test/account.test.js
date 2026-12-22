const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const argon2 = require('@node-rs/argon2');

// BD simulada con estado: usuarios y sesiones en memoria
const users = {}, sessions = {}, calls = [];
const fakeDb = {
  async query(sql, args) {
    calls.push([sql, args]);
    if (sql.startsWith('SELECT u.id, u.email')) {
      const s = sessions[args[0]]; const u = s && users[s.user_id];
      return [[u && { id: u.id, email: u.email, display_name: u.display_name, is_admin: u.is_admin, last_seen_at: new Date().toISOString().replace('T', ' ').slice(0, 19), has_password: u.password_hash ? 1 : 0, has_google: u.google_sub ? 1 : 0 }]];
    }
    if (sql.startsWith('UPDATE users SET last_seen_at')) return [{}];
    if (sql.startsWith('SELECT password_hash')) return [[users[args[0]]]];
    if (sql.startsWith('UPDATE users SET password_hash')) { users[args[1]].password_hash = args[0]; return [{}]; }
    if (sql.startsWith('UPDATE users SET display_name')) { users[args[1]].display_name = args[0]; return [{}]; }
    if (sql.startsWith('DELETE FROM sessions WHERE user_id')) {
      let n = 0; for (const k of Object.keys(sessions)) if (sessions[k].user_id === args[0] && k !== args[1]) { delete sessions[k]; n++; }
      return [{ affectedRows: n }];
    }
    if (sql.startsWith('SELECT 1 AS ok FROM sessions')) return [sessions[args[0]]?.recent ? [{ ok: 1 }] : []];
    throw new Error('consulta inesperada ' + sql);
  },
};
require.cache[require.resolve('../config/db')] = { id: 'db', filename: 'db', loaded: true, exports: fakeDb };
const { loadUser } = require('../middleware/auth');
const authRouter = require('../routes/auth');

async function start() {
  const app = express();
  app.use(express.json());
  app.use(loadUser);
  app.use('/api/auth', authRouter);
  const srv = await new Promise(ok => { const s = app.listen(0, () => ok(s)); });
  const call = (method, p, sid, body) => fetch(`http://127.0.0.1:${srv.address().port}/api/auth${p}`, {
    method, headers: { 'Content-Type': 'application/json', ...(sid ? { Cookie: 'sid=' + sid } : {}) }, body: body === undefined ? undefined : JSON.stringify(body),
  }).then(async r => ({ status: r.status, json: await r.json() }));
  return { call, close: () => srv.close() };
}
const OLD = 'clave-vieja-12345', NEW = 'clave-nueva-67890';
async function seed() {
  for (const k of Object.keys(sessions)) delete sessions[k];
  users[1] = { id: 1, email: 'ana.perez@example.com', display_name: null, is_admin: 0, google_sub: null, password_hash: await argon2.hash(OLD, { memoryCost: 8192, timeCost: 1 }) };
  users[2] = { id: 2, email: 'goog@example.com', display_name: 'Goo', is_admin: 0, google_sub: 'G1', password_hash: null };
  sessions.s1 = { user_id: 1 }; sessions.s1b = { user_id: 1 }; sessions.g1 = { user_id: 2, recent: true }; sessions.g2 = { user_id: 2, recent: false };
}

test('sin sesión: 401 en perfil, contraseña y cierre de otras sesiones', async () => {
  await seed(); const { call, close } = await start();
  try {
    assert.equal((await call('PATCH', '/profile', null, { name: 'Ana' })).status, 401);
    assert.equal((await call('POST', '/password', null, { current: OLD, next: NEW })).status, 401);
    assert.equal((await call('POST', '/sessions/revoke-others', null, {})).status, 401);
  } finally { close(); }
});

test('/me devuelve el nombre (con la parte local del correo si no hay) y nada sensible', async () => {
  await seed(); const { call, close } = await start();
  try {
    const a = await call('GET', '/me', 's1');
    assert.equal(a.json.name, 'ana.perez'); assert.equal(a.json.display_name, null); assert.equal(a.json.has_password, true);
    assert.ok(!('password_hash' in a.json));
    assert.equal((await call('GET', '/me', 'g1')).json.name, 'Goo');
  } finally { close(); }
});

test('cambiar nombre: recorta, guarda y permite borrarlo', async () => {
  await seed(); const { call, close } = await start();
  try {
    const r = await call('PATCH', '/profile', 's1', { name: '  María José  ' });
    assert.equal(r.status, 200); assert.equal(r.json.name, 'María José'); assert.equal(users[1].display_name, 'María José');
    const c = await call('PATCH', '/profile', 's1', { name: '   ' });
    assert.equal(c.status, 200); assert.equal(users[1].display_name, null); assert.equal(c.json.name, 'ana.perez');
  } finally { close(); }
});

test('nombre inválido: demasiado largo, con HTML, tipo incorrecto o campos extra', async () => {
  await seed(); const { call, close } = await start();
  try {
    for (const body of [{ name: 'x'.repeat(61) }, { name: '<b>hola</b>' }, { name: 'a\u0000b' }, { name: 5 }, {}, { name: 'Ana', email: 'otro@example.com' }]) {
      assert.equal((await call('PATCH', '/profile', 's1', body)).status, 400, JSON.stringify(body));
    }
    assert.equal(users[1].display_name, null);
  } finally { close(); }
});

test('no se puede escribir is_admin, correo ni hash por la API', async () => {
  await seed(); const { call, close } = await start();
  try {
    assert.equal((await call('PATCH', '/profile', 's1', { name: 'Ana', is_admin: true })).status, 400);
    assert.equal((await call('POST', '/password', 's1', { current: OLD, next: NEW, is_admin: true })).status, 400);
    assert.equal(users[1].is_admin, 0);
    assert.ok(!calls.some(([s]) => /is_admin\s*=|SET email/.test(s)));
  } finally { close(); }
});

test('contraseña: actual incorrecta 403, política 400, igual a la actual 400, sin cambios en la BD', async () => {
  await seed(); const { call, close } = await start(); const hash = users[1].password_hash;
  try {
    assert.equal((await call('POST', '/password', 's1', { current: 'incorrecta-123', next: NEW })).status, 403);
    assert.equal((await call('POST', '/password', 's1', { next: NEW })).status, 403);
    assert.equal((await call('POST', '/password', 's1', { current: OLD, next: 'corta' })).status, 400);
    assert.equal((await call('POST', '/password', 's1', { current: OLD, next: OLD })).status, 400);
    assert.equal(users[1].password_hash, hash);
  } finally { close(); }
});

test('contraseña: éxito, hash nuevo, sesión actual se mantiene y las demás se cierran', async () => {
  await seed(); const { call, close } = await start();
  try {
    const r = await call('POST', '/password', 's1', { current: OLD, next: NEW });
    assert.equal(r.status, 200); assert.equal(r.json.created, false);
    assert.ok(await argon2.verify(users[1].password_hash, NEW));
    assert.ok(sessions.s1 && !sessions.s1b);
    assert.equal((await call('GET', '/me', 's1')).status, 200);
    assert.equal((await call('GET', '/me', 's1b')).status, 401);
  } finally { close(); }
});

test('cuenta solo Google: crear contraseña únicamente con sesión reciente', async () => {
  await seed(); const { call, close } = await start();
  try {
    assert.equal((await call('POST', '/password', 'g2', { next: NEW })).status, 403);
    assert.equal(users[2].password_hash, null);
    const r = await call('POST', '/password', 'g1', { next: NEW });
    assert.equal(r.status, 200); assert.equal(r.json.created, true);
    assert.ok(await argon2.verify(users[2].password_hash, NEW));
    assert.ok(sessions.g1 && !sessions.g2);
  } finally { close(); }
});

test('cerrar sesión en los demás dispositivos conserva la actual y no toca a otras cuentas', async () => {
  await seed(); const { call, close } = await start();
  try {
    const r = await call('POST', '/sessions/revoke-others', 's1', {});
    assert.equal(r.status, 200); assert.equal(r.json.closed, 1);
    assert.ok(sessions.s1 && !sessions.s1b && sessions.g1 && sessions.g2);
  } finally { close(); }
});
