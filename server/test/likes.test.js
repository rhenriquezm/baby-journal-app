const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { likeRoutes, hash } = require('../services/likes');

// Base de datos simulada: una página pública con blog y dos entradas (7 pública, 8 borrador)
function fakeDb() {
  const likes = new Set(), calls = [];
  return {
    likes, calls,
    async query(sql, args) {
      calls.push([sql, args]);
      if (sql.includes('FROM public_pages')) return [[args[0] === 'ok' ? { baby_id: 1, sections: '{"blog":true}' } : args[0] === 'noblog' ? { baby_id: 1, sections: '{"blog":false}' } : undefined]];
      if (sql.includes('FROM blog_posts')) return [[args[0] === 7 && args[1] === 1 ? { id: 7 } : undefined]];
      if (sql.startsWith('INSERT IGNORE')) { likes.add(args[0] + '|' + args[1]); return [{}]; }
      if (sql.startsWith('DELETE')) { likes.delete(args[0] + '|' + args[1]); return [{}]; }
      if (sql.includes('COUNT(*)')) return [[{ likes: [...likes].filter(k => k.startsWith(args[0] + '|')).length }]];
      throw new Error('consulta inesperada ' + sql);
    },
  };
}
async function start(max) {
  const db = fakeDb(), app = express(), r = express.Router();
  app.use(express.json());
  likeRoutes(r, db, max ? { max } : undefined);
  app.use('/api/public', r);
  const srv = await new Promise(ok => { const s = app.listen(0, () => ok(s)); });
  const call = (method, path, body) => fetch(`http://127.0.0.1:${srv.address().port}/api/public${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async x => ({ status: x.status, json: await x.json() }));
  return { db, call, close: () => srv.close() };
}
const V1 = 'a'.repeat(32), V2 = 'b'.repeat(32);

test('dar «me gusta» es idempotente y cuenta una vez por visitante', async () => {
  const { call, db, close } = await start();
  try {
    assert.deepEqual((await call('POST', '/ok/blog/7/like', { visitor: V1 })).json, { liked: true, likes: 1 });
    assert.deepEqual((await call('POST', '/ok/blog/7/like', { visitor: V1 })).json, { liked: true, likes: 1 });
    assert.deepEqual((await call('POST', '/ok/blog/7/like', { visitor: V2 })).json, { liked: true, likes: 2 });
    // Solo se guarda el hash, nunca el token
    assert.ok(![...db.likes].some(k => k.includes(V1)) && [...db.likes].includes('7|' + hash(V1)));
  } finally { close(); }
});

test('quitar el «me gusta» es idempotente', async () => {
  const { call, close } = await start();
  try {
    await call('POST', '/ok/blog/7/like', { visitor: V1 });
    assert.deepEqual((await call('DELETE', '/ok/blog/7/like', { visitor: V1 })).json, { liked: false, likes: 0 });
    assert.deepEqual((await call('DELETE', '/ok/blog/7/like', { visitor: V1 })).json, { liked: false, likes: 0 });
  } finally { close(); }
});

test('entrada no pública, página inexistente o blog desactivado responden 404', async () => {
  const { call, db, close } = await start();
  try {
    for (const path of ['/ok/blog/8/like', '/nada/blog/7/like', '/noblog/blog/7/like']) {
      assert.equal((await call('POST', path, { visitor: V1 })).status, 404, path);
      assert.equal((await call('DELETE', path, { visitor: V1 })).status, 404, path);
    }
    assert.equal(db.likes.size, 0);
  } finally { close(); }
});

test('rechaza visitantes e ids inválidos y campos extra', async () => {
  const { call, close } = await start();
  try {
    for (const b of [{}, { visitor: 'corto' }, { visitor: 'A'.repeat(32) }, { visitor: V1, extra: 1 }, { visitor: 5 }])
      assert.equal((await call('POST', '/ok/blog/7/like', b)).status, 400);
    assert.equal((await call('POST', '/ok/blog/abc/like', { visitor: V1 })).status, 400);
  } finally { close(); }
});

test('el límite de tasa responde 429', async () => {
  const { call, close } = await start(3);
  try {
    for (let i = 0; i < 3; i++) assert.equal((await call('POST', '/ok/blog/7/like', { visitor: V1 })).status, 200);
    assert.equal((await call('POST', '/ok/blog/7/like', { visitor: V1 })).status, 429);
  } finally { close(); }
});
