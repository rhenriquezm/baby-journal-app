const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const db = require('../config/db');

router.use(rateLimit({ windowMs: 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false }));

router.get('/:slug', async (req, res, next) => {
  try {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg) return res.status(404).json({ error: 'No encontrado' });
    const sections = typeof pg.sections === 'string' ? JSON.parse(pg.sections) : pg.sections || {};
    const [[baby]] = await db.query('SELECT name, birth_date, sex, cover_photo_id FROM babies WHERE id = ?', [pg.baby_id]);
    const [milestones] = await db.query(`SELECT m.id, m.date, m.title,
      (SELECT p.id FROM photos p WHERE p.milestone_id = m.id ORDER BY p.featured DESC, p.id LIMIT 1) AS photo_id
      FROM milestones m WHERE m.baby_id = ? AND m.is_public = 1 ORDER BY m.date DESC`, [pg.baby_id]);
    let growth = null;
    if (sections.growth) {
      const [[c]] = await db.query('SELECT date, weight_kg, height_cm, head_cm FROM checkups WHERE baby_id = ? ORDER BY date DESC, id DESC LIMIT 1', [pg.baby_id]);
      growth = c || null;
    }
    res.json({ baby, milestones, growth });
  } catch (e) { next(e); }
});

// Foto pública: solo la portada o la foto destacada de un hito público, con la página activa. Nunca el original completo sin EXIF: se re-procesó al subir.
router.get('/:slug/photo/:id', async (req, res, next) => {
  try {
    const [[pg]] = await db.query('SELECT baby_id FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
    if (!pg) return res.status(404).end();
    const [[ph]] = await db.query(`SELECT p.file FROM photos p
      LEFT JOIN milestones m ON m.id = p.milestone_id
      JOIN babies b ON b.id = p.baby_id
      WHERE p.id = ? AND p.baby_id = ? AND (b.cover_photo_id = p.id OR (m.is_public = 1 AND p.featured = 1))`, [+req.params.id, pg.baby_id]);
    if (!ph) return res.status(404).end();
    res.set({ 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': 'noindex' });
    res.type('jpeg').sendFile(require('../services/storage').filePath(req.query.full ? 'photo' : 'thumb', ph.file), (e) => { if (e && !res.headersSent) res.status(404).end(); });
  } catch (e) { next(e); }
});
module.exports = router;
