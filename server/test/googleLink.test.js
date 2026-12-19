const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
process.env.GOOGLE_CLIENT_ID = 'cid';

// BD simulada y verificador de Google simulado, inyectados en la caché de require antes de cargar la ruta
const calls = [];
let existing;
const fake = (p, exports) => { const f = require.resolve(p); require.cache[f] = { id: f, filename: f, loaded: true, exports }; };
fake('../config/db', { query: async (sql, params) => {
  calls.push([sql, params]);
  if (/WHERE google_sub = \?/.test(sql)) return [[]];
  if (/WHERE email = \?/.test(sql)) return [[existing]];
  return [{ insertId: 1 }];
} });
fake('../services/googleAuth', { verifyGoogleToken: async () => ({ sub: 'G-VICTIMA', email: 'marta@gmail.com' }) });
fake('../middleware/auth', { createSession: async () => {}, destroySession: async () => {}, destroyOtherSessions: async () => {}, requireAuth: (q, s, n) => n() });

const router = require('../routes/auth');
const handler = router.stack.find(l => l.route?.path === '/google').route.stack.at(-1).handle;
const run = async () => {
  const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ body: { credential: 'x'.repeat(30) } }, res, e => { throw e; });
  return res;
};
const sqls = () => calls.map(c => c[0]);

test('vincular Google a una cuenta sin correo verificado anula su contraseña y sus sesiones', async () => {
  calls.length = 0; existing = { id: 5, email: 'marta@gmail.com', google_sub: null, email_verified_at: null };
  const r = await run();
  assert.equal(r.statusCode, 200);
  assert.ok(sqls().some(s => /SET password_hash = NULL/.test(s)));
  assert.ok(sqls().some(s => /DELETE FROM sessions WHERE user_id/.test(s)));
});

test('una cuenta con correo ya verificado conserva su contraseña al vincular Google', async () => {
  calls.length = 0; existing = { id: 5, email: 'marta@gmail.com', google_sub: null, email_verified_at: new Date() };
  const r = await run();
  assert.equal(r.statusCode, 200);
  assert.ok(!sqls().some(s => /password_hash = NULL/.test(s)));
  assert.ok(sqls().some(s => /SET google_sub = \?/.test(s)));
});
