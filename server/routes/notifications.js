const router = require('express').Router({ mergeParams: true });
const db = require('../config/db');
const { requireAuth, requireMembership } = require('../middleware/auth');

router.use(requireAuth);
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const toItem = (r, lastRead) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, link: r.link, created_at: r.created_at, unread: r.id > lastRead });
const state = async (req) => {
  const babyId = +req.params.babyId;
  const [[rd]] = await db.query('SELECT last_id FROM notification_reads WHERE user_id = ? AND baby_id = ?', [req.user.id, babyId]);
  const lastRead = rd ? rd.last_id : 0;
  const [[c]] = await db.query('SELECT COUNT(*) AS unread, COALESCE(MAX(id), 0) AS last_id FROM notifications WHERE baby_id = ? AND id > ?', [babyId, lastRead]);
  const [[m]] = await db.query('SELECT COALESCE(MAX(id), 0) AS last_id FROM notifications WHERE baby_id = ?', [babyId]);
  return { babyId, lastRead, unread: c.unread, last_id: m.last_id };
};

// Historial (lo más reciente primero)
router.get('/', requireMembership(), wrap(async (req, res) => {
  const s = await state(req);
  const [rows] = await db.query('SELECT * FROM notifications WHERE baby_id = ? ORDER BY id DESC LIMIT 100', [s.babyId]);
  res.json({ items: rows.map(r => toItem(r, s.lastRead)), unread: s.unread, last_id: s.last_id });
}));

// Consulta ligera para la campanita: sin «after» solo da el contador; con «after» trae lo nuevo desde ese id
router.get('/poll', requireMembership(), wrap(async (req, res) => {
  const s = await state(req);
  const after = typeof req.query.after === 'string' && /^\d{1,10}$/.test(req.query.after) ? +req.query.after : null;
  let items = [];
  if (after !== null) {
    const [rows] = await db.query('SELECT * FROM notifications WHERE baby_id = ? AND id > ? ORDER BY id LIMIT 20', [s.babyId, after]);
    items = rows.map(r => toItem(r, s.lastRead));
  }
  res.json({ items, unread: s.unread, last_id: s.last_id });
}));

// Marcar todo como leído (solo para quien lo pide)
router.post('/read', requireMembership(), wrap(async (req, res) => {
  const s = await state(req);
  await db.query('INSERT INTO notification_reads (user_id, baby_id, last_id) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE last_id = GREATEST(last_id, VALUES(last_id))', [req.user.id, s.babyId, s.last_id]);
  res.json({ ok: true, unread: 0 });
}));

module.exports = router;
