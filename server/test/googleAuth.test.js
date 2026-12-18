// node --test server/test
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const http = require('http');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const CLIENT = 'cliente-de-prueba.apps.googleusercontent.com';
const now = Math.floor(Date.now() / 1000);
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (claims, { key = privateKey, header = { alg: 'RS256', kid: 'k1', typ: 'JWT' } } = {}) => {
  const body = `${b(header)}.${b(claims)}`;
  return `${body}.${crypto.sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
};
const good = { iss: 'https://accounts.google.com', aud: CLIENT, sub: '1234567890', email: 'Mamá@Example.com', email_verified: true, iat: now, exp: now + 3600, name: 'Mamá' };

let server;
test.before(async () => {
  server = http.createServer((req, res) => { res.setHeader('Cache-Control', 'public, max-age=300'); res.end(JSON.stringify({ keys: [jwk] })); });
  await new Promise(r => server.listen(0, r));
  process.env.GOOGLE_JWKS_URL = `http://127.0.0.1:${server.address().port}/certs`;
});
test.after(() => server.close());
const verify = (t, c = CLIENT, at) => require('../services/googleAuth').verifyGoogleToken(t, c, at);

test('acepta un token válido y normaliza el correo', async () => {
  const g = await verify(sign(good));
  assert.equal(g.sub, '1234567890'); assert.equal(g.email, 'mamá@example.com');
});
test('rechaza firma de otra clave', async () => { await assert.rejects(verify(sign(good, { key: other.privateKey })), /Firma/); });
test('rechaza otra aplicación (aud)', async () => { await assert.rejects(verify(sign({ ...good, aud: 'otra' })), /otra aplicación/); });
test('rechaza emisor falso', async () => { await assert.rejects(verify(sign({ ...good, iss: 'https://evil.example' })), /Emisor/); });
test('rechaza token vencido', async () => { await assert.rejects(verify(sign({ ...good, exp: now - 3600 })), /vencido/); });
test('rechaza correo sin verificar', async () => { await assert.rejects(verify(sign({ ...good, email_verified: false })), /verificado/); });
test('rechaza alg distinto de RS256 (none/HS256)', async () => {
  await assert.rejects(verify(sign(good, { header: { alg: 'none', kid: 'k1' } })), /Algoritmo/);
  await assert.rejects(verify(sign(good, { header: { alg: 'HS256', kid: 'k1' } })), /Algoritmo/);
});
test('rechaza kid desconocido', async () => { await assert.rejects(verify(sign(good, { header: { alg: 'RS256', kid: 'zzz' } })), /Clave desconocida/); });
test('rechaza basura y sin configurar', async () => {
  await assert.rejects(verify('abc'), /formato/);
  await assert.rejects(verify('a.b.c'), /formato/);
  await assert.rejects(verify(sign(good), ''), /sin configurar/);
});
