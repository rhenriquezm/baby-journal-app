// Blog del bebé: entradas con texto (formato simple), etiquetas y fotos.
const router = require('express').Router({ mergeParams: true });
const { z } = require('zod');
const db = require('../config/db');
const storage = require('../services/storage');
const { parseTags, excerpt, tagLike } = require('../services/blogText');
const { requireAuth, requireMembership } = require('../middleware/auth');
const { loadFrames } = require('../services/frame');
const { blogCover } = require('../services/publicPayload');

const EDIT = ['owner', 'editor'];
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
router.use(requireAuth);

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => Number.isFinite(Date.parse(s + 'T00:00:00Z')), 'fecha inválida');
const tag = z.string().trim().min(1).max(30);
const postSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().max(30000).default(''),
  post_date: day,
  status: z.enum(['draft', 'published']),
  is_public: z.boolean().default(false),
  tags: z.array(tag).max(8).default([]),
  cover_photo_id: z.number().int().positive().nullish(),
}).strict();

// Sin repetidas (ignora mayúsculas) y conserva la primera escritura
const dedupe = (tags) => { const seen = new Set(); return tags.filter(t => { const k = t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); };
const asRow = (r) => ({ id: r.id, title: r.title, post_date: String(r.post_date).slice(0, 10), status: r.status, is_public: !!r.is_public, is_featured: !!r.is_featured, tags: parseTags(r.tags) });
const isViewer = (req) => req.role === 'viewer';

// Lista paginada con búsqueda y etiqueta. Los lectores solo ven lo publicado.
router.get('/', requireMembership(), wrap(async (req, res) => {
  const babyId = +req.params.babyId;
  const per = Math.min(30, Math.max(1, +req.query.per || 9)), page = Math.max(1, +req.query.page || 1);
  const where = ['p.baby_id = ?']; const args = [babyId];
  const status = isViewer(req) ? 'published' : ['draft', 'published'].includes(req.query.status) ? req.query.status : null;
  if (status) { where.push('p.status = ?'); args.push(status); }
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) { const like = '%' + q.replace(/[\\%_]/g, '\\$&') + '%'; where.push('(p.title LIKE ? OR p.body LIKE ?)'); args.push(like, like); }
  const t = String(req.query.tag || '').trim().slice(0, 30);
  if (t) { where.push('p.tags LIKE ?'); args.push(tagLike(t)); }
  const W = where.join(' AND ');
  const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM blog_posts p WHERE ${W}`, args);
  const [rows] = await db.query(`SELECT p.id, p.title, p.body, p.post_date, p.status, p.is_public, p.is_featured, p.tags,
      (SELECT COUNT(*) FROM blog_post_likes l WHERE l.post_id = p.id) AS likes,
      (SELECT ph.id FROM photos ph WHERE ph.id = p.cover_photo_id AND ph.post_id = p.id) AS cover_ok,
      (SELECT ph.id FROM photos ph WHERE ph.post_id = p.id ORDER BY ph.id LIMIT 1) AS first_photo,
      (SELECT COUNT(*) FROM photos ph WHERE ph.post_id = p.id) AS photo_count
    FROM blog_posts p WHERE ${W} ORDER BY p.post_date DESC, p.id DESC LIMIT ? OFFSET ?`, [...args, per, (page - 1) * per]);
  // Etiquetas disponibles (de todo lo que esta persona puede ver)
  const [tr] = await db.query(`SELECT tags FROM blog_posts WHERE baby_id = ?${isViewer(req) ? " AND status = 'published'" : ''} AND tags IS NOT NULL LIMIT 1000`, [babyId]);
  const counts = new Map();
  for (const r of tr) for (const x of parseTags(r.tags)) counts.set(x, (counts.get(x) || 0) + 1);
  const frames = await loadFrames(db, rows.map(r => r.cover_ok || r.first_photo));
  res.json({
    cover: await blogCover(babyId), // portada propia del blog
    items: rows.map(r => { const cid = r.cover_ok || r.first_photo || null; return { ...asRow(r), excerpt: excerpt(r.body), cover_id: cid, cover_frame: frames[cid] || null, photo_count: r.photo_count, likes: +r.likes || 0 }; }),
    total, page, pages: Math.max(1, Math.ceil(total / per)),
    tags: [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 30).map(([name, n]) => ({ name, n })),
  });
}));

async function load(req) {
  const [[p]] = await db.query('SELECT * FROM blog_posts WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]);
  if (!p || (isViewer(req) && p.status !== 'published')) return null;
  const [photos] = await db.query('SELECT id FROM photos WHERE post_id = ? ORDER BY id', [p.id]);
  const frames = await loadFrames(db, photos.map(x => x.id));
  return { ...asRow(p), body: p.body, cover_photo_id: photos.some(x => x.id === p.cover_photo_id) ? p.cover_photo_id : null, photos: photos.map(x => x.id), frames, updated_at: p.updated_at };
}
// Quitar la portada propia del blog (borra su foto)
router.delete('/cover', requireMembership(EDIT), wrap(async (req, res) => {
  const babyId = +req.params.babyId;
  const [[b]] = await db.query('SELECT blog_cover_photo_id AS id FROM babies WHERE id = ?', [babyId]);
  await db.query('UPDATE babies SET blog_cover_photo_id = NULL WHERE id = ?', [babyId]);
  if (b?.id) {
    const [[o]] = await db.query('SELECT file FROM photos WHERE id = ? AND baby_id = ? AND milestone_id IS NULL AND post_id IS NULL AND belly_date IS NULL AND event_id IS NULL', [b.id, babyId]);
    const [[other]] = await db.query('SELECT cover_photo_id FROM babies WHERE id = ?', [babyId]);
    if (o && other.cover_photo_id !== b.id) { await db.query('DELETE FROM photos WHERE id = ?', [b.id]); await storage.remove(o.file).catch(() => {}); }
  }
  res.json({ ok: true });
}));

router.get('/:id', requireMembership(), wrap(async (req, res) => {
  const p = await load(req);
  if (!p) return res.status(404).json({ error: 'No encontrada' });
  res.json(p);
}));

const coverOk = async (postId, coverId) => !coverId || !!(await db.query('SELECT id FROM photos WHERE id = ? AND post_id = ?', [coverId, postId]))[0][0];

router.post('/', requireMembership(EDIT), wrap(async (req, res) => {
  const p = postSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Revisa el título (obligatorio), la fecha y las etiquetas.' });
  const d = p.data;
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM blog_posts WHERE baby_id = ?', [+req.params.babyId]);
  if (n >= 2000) return res.status(409).json({ error: 'Se alcanzó el máximo de entradas.' });
  // Solo el dueño decide qué se publica en la página pública
  const pub = req.role === 'owner' && d.is_public && d.status === 'published' ? 1 : 0;
  const [r] = await db.query('INSERT INTO blog_posts (baby_id, title, body, post_date, status, is_public, tags, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [+req.params.babyId, d.title, d.body, d.post_date, d.status, pub, JSON.stringify(dedupe(d.tags)), req.user.id]);
  req.params.id = r.insertId; req.role = 'owner';
  res.status(201).json(await load(req));
}));

router.patch('/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const p = postSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Revisa el título (obligatorio), la fecha y las etiquetas.' });
  const d = p.data, babyId = +req.params.babyId, id = +req.params.id;
  const [[cur]] = await db.query('SELECT id, is_public FROM blog_posts WHERE id = ? AND baby_id = ?', [id, babyId]);
  if (!cur) return res.status(404).json({ error: 'No encontrada' });
  if (!(await coverOk(id, d.cover_photo_id))) return res.status(400).json({ error: 'La portada debe ser una foto de esta entrada.' });
  const wantPublic = req.role === 'owner' ? d.is_public : !!cur.is_public;
  const pub = wantPublic && d.status === 'published' ? 1 : 0;
  await db.query('UPDATE blog_posts SET title = ?, body = ?, post_date = ?, status = ?, is_public = ?, tags = ?, cover_photo_id = ? WHERE id = ? AND baby_id = ?',
    [d.title, d.body, d.post_date, d.status, pub, JSON.stringify(dedupe(d.tags)), d.cover_photo_id || null, id, babyId]);
  res.json(await load(req));
}));

// Destacar una entrada en la portada pública: solo el dueño
router.patch('/:id/featured', requireMembership(['owner']), wrap(async (req, res) => {
  const p = z.object({ is_featured: z.boolean() }).strict().safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const [r] = await db.query('UPDATE blog_posts SET is_featured = ? WHERE id = ? AND baby_id = ?', [p.data.is_featured ? 1 : 0, +req.params.id, +req.params.babyId]);
  if (!r.affectedRows) return res.status(404).json({ error: 'No encontrada' });
  res.json({ ok: true, is_featured: p.data.is_featured });
}));

router.delete('/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const babyId = +req.params.babyId, id = +req.params.id;
  const [[p]] = await db.query('SELECT id FROM blog_posts WHERE id = ? AND baby_id = ?', [id, babyId]);
  if (!p) return res.status(404).json({ error: 'No encontrada' });
  const [photos] = await db.query('SELECT id, file FROM photos WHERE post_id = ?', [id]);
  const ids = photos.map(x => x.id);
  if (ids.length) await db.query('UPDATE babies SET cover_photo_id = NULL WHERE id = ? AND cover_photo_id IN (?)', [babyId, ids]);
  await db.query('DELETE FROM blog_posts WHERE id = ? AND baby_id = ?', [id, babyId]); // las fotos caen por CASCADE
  for (const f of photos) await storage.remove(f.file).catch(() => {});
  res.json({ ok: true, photos_deleted: photos.length });
}));

module.exports = router;
