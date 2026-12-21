// «Me gusta» anónimos del blog público. El visitante es un token aleatorio de su navegador; se guarda solo su hash.
const crypto = require('crypto');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');

const body = z.object({ visitor: z.string().regex(/^[a-f0-9]{32}$/) }).strict();
const hash = (t) => crypto.createHash('sha256').update('bebe-like:' + t).digest('hex');

function likeRoutes(router, db, { max = 30 } = {}) {
  // Límite propio y más estricto que el de lectura: son escrituras anónimas
  const limit = rateLimit({ windowMs: 10 * 60 * 1000, max, standardHeaders: true, legacyHeaders: false, message: { error: 'Demasiados intentos. Prueba más tarde.' } });
  const handler = (add) => async (req, res, next) => {
    try {
      res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
      const p = body.safeParse(req.body);
      if (!p.success || !/^\d{1,10}$/.test(req.params.id)) return res.status(400).json({ error: 'Datos inválidos' });
      const [[pg]] = await db.query('SELECT baby_id, sections FROM public_pages WHERE slug = ? AND active = 1', [req.params.slug]);
      const sec = pg && (typeof pg.sections === 'string' ? JSON.parse(pg.sections) : pg.sections || {});
      if (!pg || !sec.blog) return res.status(404).json({ error: 'No encontrado' });
      const [[post]] = await db.query("SELECT id FROM blog_posts WHERE id = ? AND baby_id = ? AND status = 'published' AND is_public = 1", [+req.params.id, pg.baby_id]);
      if (!post) return res.status(404).json({ error: 'No encontrado' });
      const v = hash(p.data.visitor);
      if (add) await db.query('INSERT IGNORE INTO blog_post_likes (post_id, visitor) VALUES (?, ?)', [post.id, v]);
      else await db.query('DELETE FROM blog_post_likes WHERE post_id = ? AND visitor = ?', [post.id, v]);
      const [[{ likes }]] = await db.query('SELECT COUNT(*) AS likes FROM blog_post_likes WHERE post_id = ?', [post.id]);
      res.json({ liked: add, likes: +likes });
    } catch (e) { next(e); }
  };
  router.post('/:slug/blog/:id/like', limit, handler(true));
  router.delete('/:slug/blog/:id/like', limit, handler(false));
}
module.exports = { likeRoutes, hash };
