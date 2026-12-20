const router = require('express').Router({ mergeParams: true });
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const db = require('../config/db');
const storage = require('../services/storage');
const { requireAuth, requireMembership } = require('../middleware/auth');
const { frameSchema, loadFrames } = require('../services/frame');

const EDIT = ['owner', 'editor'];
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });
const uploadLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false });

router.use(requireAuth);

// Una portada propia (de la página pública o del blog) es una foto sin hito, entrada, evento ni panza:
// al cambiarla o quitarla se borra para no dejar archivos huérfanos, salvo que siga siendo portada de la otra sección.
const dropOwnCover = async (babyId, oldId) => {
  if (!oldId) return;
  const [[b]] = await db.query('SELECT cover_photo_id, blog_cover_photo_id FROM babies WHERE id = ?', [babyId]);
  if (b && (b.cover_photo_id === oldId || b.blog_cover_photo_id === oldId)) return;
  const [[o]] = await db.query('SELECT id, file FROM photos WHERE id = ? AND baby_id = ? AND milestone_id IS NULL AND post_id IS NULL AND belly_date IS NULL AND event_id IS NULL', [oldId, babyId]);
  if (!o) return;
  await db.query('DELETE FROM photos WHERE id = ?', [o.id]);
  await storage.remove(o.file).catch(() => {});
};

router.get('/', requireMembership(), wrap(async (req, res) => {
  const [rows] = await db.query('SELECT id, milestone_id, featured FROM photos WHERE baby_id = ? AND post_id IS NULL AND milestone_id IS NOT NULL ORDER BY featured DESC, id', [+req.params.babyId]);
  const [[b]] = await db.query('SELECT cover_photo_id FROM babies WHERE id = ?', [+req.params.babyId]);
  const fr = await loadFrames(db, [b?.cover_photo_id]);
  res.json({ photos: rows, cover_photo_id: b?.cover_photo_id ?? null, cover_frame: fr[b?.cover_photo_id] || null });
}));

router.post('/', requireMembership(EDIT), uploadLimiter, upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Falta el archivo' });
  const babyId = +req.params.babyId;
  const mid = req.body.milestone_id ? +req.body.milestone_id : null;
  const pid = req.body.post_id ? +req.body.post_id : null;
  if (mid && pid) return res.status(400).json({ error: 'Una foto va en un hito o en una entrada, no en ambos' });
  if (pid) {
    const [[bp]] = await db.query('SELECT id FROM blog_posts WHERE id = ? AND baby_id = ?', [pid, babyId]); if (!bp) return res.status(404).json({ error: 'Entrada no encontrada' });
    const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM photos WHERE post_id = ?', [pid]); if (n >= 60) return res.status(409).json({ error: 'Una entrada admite hasta 60 fotos.' });
  }
  if (mid) { const [[m]] = await db.query('SELECT id FROM milestones WHERE id = ? AND baby_id = ?', [mid, babyId]); if (!m) return res.status(404).json({ error: 'Hito no encontrado' }); }
  let saved;
  try { saved = await storage.saveImage(req.file.buffer); } catch { return res.status(400).json({ error: 'El archivo no es una imagen válida' }); }
  const eid = req.body.event_id ? +req.body.event_id : null;
  if (eid) {
    const [[ev]] = await db.query('SELECT id FROM events WHERE id = ? AND baby_id = ?', [eid, babyId]);
    const [[{ n: en }]] = await db.query('SELECT COUNT(*) AS n FROM photos WHERE event_id = ?', [eid]);
    if (!ev || mid || pid || en >= 300) { await storage.remove(saved.file).catch(() => {}); return res.status(!ev ? 404 : 409).json({ error: !ev ? 'Evento no encontrado' : 'Un evento admite hasta 300 fotos.' }); }
  }
  const belly = req.body.belly === '1';
  const bellyDate = belly && /^\d{4}-\d{2}-\d{2}$/.test(req.body.belly_date || '') ? req.body.belly_date : null;
  if (belly && (mid || pid || !bellyDate)) { await storage.remove(saved.file).catch(() => {}); return res.status(400).json({ error: 'Indica la fecha de la foto de la panza.' }); }
  const [[has]] = mid ? await db.query('SELECT COUNT(*) AS n FROM photos WHERE milestone_id = ? AND featured = 1', [mid]) : [[{ n: 1 }]];
  const [r] = await db.query('INSERT INTO photos (baby_id, milestone_id, post_id, file, thumb, featured, belly_date, event_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [babyId, mid, pid, saved.file, saved.thumb, has.n ? 0 : 1, bellyDate, eid]);
  if (!mid && !pid && !belly && !eid) {
    const blogCover = req.body.blog_cover === '1';
    if (req.body.cover !== '1' && !blogCover) { await db.query('DELETE FROM photos WHERE id = ?', [r.insertId]); await storage.remove(saved.file).catch(() => {}); return res.status(400).json({ error: 'Indica un hito, una entrada o que es la portada' }); }
    const col = blogCover ? 'blog_cover_photo_id' : 'cover_photo_id';
    const [[b]] = await db.query(`SELECT ${col} AS old FROM babies WHERE id = ?`, [babyId]);
    await db.query(`UPDATE babies SET ${col} = ? WHERE id = ?`, [r.insertId, babyId]);
    await dropOwnCover(babyId, b?.old);
  }
  res.status(201).json({ id: r.insertId, milestone_id: mid, post_id: pid, featured: has.n ? 0 : 1 });
}));

router.delete('/cover', requireMembership(EDIT), wrap(async (req, res) => {
  const babyId = +req.params.babyId;
  const [[b]] = await db.query('SELECT cover_photo_id FROM babies WHERE id = ?', [babyId]);
  await db.query('UPDATE babies SET cover_photo_id = NULL WHERE id = ?', [babyId]);
  await dropOwnCover(babyId, b?.cover_photo_id);
  res.json({ ok: true });
}));

router.patch('/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({ featured: z.literal(true).optional(), cover: z.boolean().optional(), frame: frameSchema.optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const babyId = +req.params.babyId, id = +req.params.id;
  const [[ph]] = await db.query('SELECT id, milestone_id FROM photos WHERE id = ? AND baby_id = ?', [id, babyId]);
  if (!ph) return res.status(404).json({ error: 'No encontrado' });
  if (p.data.featured && ph.milestone_id) {
    await db.query('UPDATE photos SET featured = (id = ?) WHERE milestone_id = ?', [id, ph.milestone_id]);
  }
  if (p.data.cover !== undefined) {
    const [[b]] = await db.query('SELECT cover_photo_id FROM babies WHERE id = ?', [babyId]);
    await db.query('UPDATE babies SET cover_photo_id = ? WHERE id = ?', [p.data.cover ? id : null, babyId]);
    await dropOwnCover(babyId, b?.cover_photo_id);
  }
  if (p.data.frame) await db.query('UPDATE photos SET focus_x = ?, focus_y = ?, zoom = ? WHERE id = ? AND baby_id = ?', [p.data.frame.x, p.data.frame.y, p.data.frame.z, id, babyId]);
  res.json({ ok: true });
}));

router.delete('/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const babyId = +req.params.babyId, id = +req.params.id;
  const [[ph]] = await db.query('SELECT id, file, milestone_id, featured FROM photos WHERE id = ? AND baby_id = ?', [id, babyId]);
  if (!ph) return res.status(404).json({ error: 'No encontrado' });
  await db.query('UPDATE babies SET cover_photo_id = NULL WHERE id = ? AND cover_photo_id = ?', [babyId, id]);
  await db.query('UPDATE babies SET blog_cover_photo_id = NULL WHERE id = ? AND blog_cover_photo_id = ?', [babyId, id]);
  await db.query('DELETE FROM photos WHERE id = ?', [id]);
  await storage.remove(ph.file);
  if (ph.featured && ph.milestone_id) await db.query('UPDATE photos SET featured = 1 WHERE milestone_id = ? ORDER BY id LIMIT 1', [ph.milestone_id]);
  res.json({ ok: true });
}));

// Fotos privadas: solo las sirve el backend tras comprobar la membresía
const serve = (kind) => wrap(async (req, res) => {
  const [[ph]] = await db.query('SELECT file FROM photos WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]);
  if (!ph) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=86400');
  res.type('jpeg').sendFile(storage.filePath(kind, ph.file), (e) => { if (e && !res.headersSent) res.status(404).end(); });
});
router.get('/:id/file', requireMembership(), serve('photo'));
router.get('/:id/thumb', requireMembership(), serve('thumb'));
module.exports = router;
