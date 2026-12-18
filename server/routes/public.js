const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const db = require('../config/db');
const { build, normSections, publicPosts } = require('../services/publicPayload');
const storage = require('../services/storage');
const { parseTags } = require('../services/blogText');

router.use(rateLimit({ windowMs: 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false }));

router.get('/:slug', async (req, res, next) => {
  try {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg) return res.status(404).json({ error: 'No encontrado' });
    res.json(await build(pg.baby_id, pg.sections));
  } catch (e) { next(e); }
});

// Foto pública: solo la portada o la foto destacada de un hito público, con la página activa. Nunca el original completo sin EXIF: se re-procesó al subir.
router.get('/:slug/photo/:id', async (req, res, next) => {
  try {
    const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg) return res.status(404).end();
    const sec = normSections(pg.sections), gallery = sec.gallery;
    // Portada, foto destacada de un hito público o (si el álbum está activo) cualquier foto de un hito público
    const [[ph]] = await db.query(`SELECT p.file FROM photos p
      LEFT JOIN milestones m ON m.id = p.milestone_id
      LEFT JOIN blog_posts bp ON bp.id = p.post_id
      JOIN babies b ON b.id = p.baby_id
      WHERE p.id = ? AND p.baby_id = ? AND (b.cover_photo_id = p.id OR (m.is_public = 1 AND (p.featured = 1 OR ?))
        OR (? AND bp.status = 'published' AND bp.is_public = 1))`, [+req.params.id, pg.baby_id, gallery ? 1 : 0, sec.blog ? 1 : 0]);
    if (!ph) return res.status(404).end();
    res.set({ 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': 'noindex' });
    res.type('jpeg').sendFile(storage.filePath(req.query.full ? 'photo' : 'thumb', ph.file), (e) => { if (e && !res.headersSent) res.status(404).end(); });
  } catch (e) { next(e); }
});

// Foto de un familiar: solo con la sección Familia activa
router.get('/:slug/relative/:id/photo', async (req, res, next) => {
  try {
    const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg || !normSections(pg.sections).family) return res.status(404).end();
    const [[r]] = await db.query('SELECT photo_file FROM relatives WHERE id = ? AND baby_id = ? AND photo_file IS NOT NULL', [+req.params.id, pg.baby_id]);
    if (!r) return res.status(404).end();
    res.set({ 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': 'noindex' });
    res.type('jpeg').sendFile(storage.filePath('thumb', r.photo_file), (e) => { if (e && !res.headersSent) res.status(404).end(); });
  } catch (e) { next(e); }
});
// Blog público: lista paginada y entrada completa (solo con la sección activa)
router.get('/:slug/blog', async (req, res, next) => {
  try {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg || !normSections(pg.sections).blog) return res.status(404).json({ error: 'No encontrado' });
    const per = 12, page = Math.max(1, +req.query.page || 1);
    const [[{ total }]] = await db.query("SELECT COUNT(*) AS total FROM blog_posts WHERE baby_id = ? AND status = 'published' AND is_public = 1", [pg.baby_id]);
    const [[baby]] = await db.query('SELECT name, birth_date FROM babies WHERE id = ?', [pg.baby_id]);
    res.json({ baby, items: await publicPosts(pg.baby_id, page, per), total, page, pages: Math.max(1, Math.ceil(total / per)) });
  } catch (e) { next(e); }
});
router.get('/:slug/blog/:id', async (req, res, next) => {
  try {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg || !normSections(pg.sections).blog) return res.status(404).json({ error: 'No encontrado' });
    const [[p]] = await db.query("SELECT id, title, body, post_date, tags, cover_photo_id FROM blog_posts WHERE id = ? AND baby_id = ? AND status = 'published' AND is_public = 1", [+req.params.id, pg.baby_id]);
    if (!p) return res.status(404).json({ error: 'No encontrado' });
    const [photos] = await db.query('SELECT id FROM photos WHERE post_id = ? ORDER BY id', [p.id]);
    const [[baby]] = await db.query('SELECT name, birth_date FROM babies WHERE id = ?', [pg.baby_id]);
    res.json({ baby, post: { id: p.id, title: p.title, body: p.body, post_date: String(p.post_date).slice(0, 10), tags: parseTags(p.tags), cover_id: photos.some(x => x.id === p.cover_photo_id) ? p.cover_photo_id : (photos[0]?.id || null), photos: photos.map(x => x.id) } });
  } catch (e) { next(e); }
});
module.exports = router;
