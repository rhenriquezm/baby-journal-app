const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const db = require('../config/db');
const { build, normSections } = require('../services/publicPayload');
const storage = require('../services/storage');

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
    const gallery = normSections(pg.sections).gallery;
    // Portada, foto destacada de un hito público o (si el álbum está activo) cualquier foto de un hito público
    const [[ph]] = await db.query(`SELECT p.file FROM photos p
      LEFT JOIN milestones m ON m.id = p.milestone_id
      JOIN babies b ON b.id = p.baby_id
      WHERE p.id = ? AND p.baby_id = ? AND (b.cover_photo_id = p.id OR (m.is_public = 1 AND (p.featured = 1 OR ?)))`, [+req.params.id, pg.baby_id, gallery ? 1 : 0]);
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
module.exports = router;
