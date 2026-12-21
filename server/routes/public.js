const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const db = require('../config/db');
const { build, publicMilestones, normSections, publicPosts, publicTags, blogCover } = require('../services/publicPayload');
const { loadFrames } = require('../services/frame');
const storage = require('../services/storage');
const { parseTags } = require('../services/blogText');
const { likeRoutes } = require('../services/likes');

router.use(rateLimit({ windowMs: 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false }));

router.get('/:slug', async (req, res, next) => {
  try {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg) return res.status(404).json({ error: 'No encontrado' });
    res.json(await build(pg.baby_id, pg.sections));
  } catch (e) { next(e); }
});

// Todos los hitos públicos (página propia de momentos): mismos campos que la portada, sin la marca de favorito
router.get('/:slug/milestones', async (req, res, next) => {
  try {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    const [[pg]] = await db.query('SELECT baby_id FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg) return res.status(404).json({ error: 'No encontrado' });
    const [[baby]] = await db.query('SELECT name, birth_date FROM babies WHERE id = ?', [pg.baby_id]);
    const milestones = (await publicMilestones(pg.baby_id)).map(({ is_favorite, ...m }) => m);
    res.json({ baby, milestones });
  } catch (e) { next(e); }
});

// Foto pública: solo la portada o la foto destacada de un hito público, con la página activa. Nunca el original completo sin EXIF: se re-procesó al subir.
router.get('/:slug/photo/:id', async (req, res, next) => {
  try {
    const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg) return res.status(404).end();
    const sec = normSections(pg.sections);
    // Portada, cualquier foto de un hito público, o foto de una entrada pública (con el blog activo)
    const [[ph]] = await db.query(`SELECT p.file FROM photos p
      LEFT JOIN milestones m ON m.id = p.milestone_id
      LEFT JOIN blog_posts bp ON bp.id = p.post_id
      JOIN babies b ON b.id = p.baby_id
      WHERE p.id = ? AND p.baby_id = ? AND (b.cover_photo_id = p.id OR m.is_public = 1
        OR (? AND (b.blog_cover_photo_id = p.id OR (bp.status = 'published' AND bp.is_public = 1))))`, [+req.params.id, pg.baby_id, sec.blog ? 1 : 0]);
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
// Blog público: lista por tandas (limit/offset validados, etiqueta opcional) y entrada completa (solo con la sección activa)
const BLOG_MAX = 24;
router.get('/:slug/blog', async (req, res, next) => {
  try {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    const { limit: l = '12', offset: o = '0', tag: t = '' } = req.query;
    if ([l, o, t].some(v => typeof v !== 'string') || !/^\d{1,3}$/.test(l) || !/^\d{1,5}$/.test(o) || t.length > 30) return res.status(400).json({ error: 'Parámetros inválidos' });
    const limit = +l, offset = +o;
    if (limit < 1 || limit > BLOG_MAX) return res.status(400).json({ error: 'Parámetros inválidos' });
    const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg || !normSections(pg.sections).blog) return res.status(404).json({ error: 'No encontrado' });
    const { items, total } = await publicPosts(pg.baby_id, { limit, offset, tag: t.trim() });
    const first = offset === 0;
    const [[baby]] = await db.query('SELECT name, birth_date FROM babies WHERE id = ?', [pg.baby_id]);
    res.json({ baby, ...(first && { cover: await blogCover(pg.baby_id), tags: await publicTags(pg.baby_id) }), items, total, offset, has_more: offset + items.length < total });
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
    const coverId = photos.some(x => x.id === p.cover_photo_id) ? p.cover_photo_id : (photos[0]?.id || null);
    const frames = await loadFrames(db, [coverId]);
    const [[{ likes }]] = await db.query('SELECT COUNT(*) AS likes FROM blog_post_likes WHERE post_id = ?', [p.id]);
    res.json({ baby, post: { id: p.id, title: p.title, body: p.body, likes: +likes, post_date: String(p.post_date).slice(0, 10), tags: parseTags(p.tags), cover_id: coverId, cover_frame: frames[coverId] || null, photos: photos.map(x => x.id) } });
  } catch (e) { next(e); }
});
likeRoutes(router, db);
module.exports = router;
