// Foto de un familiar (el círculo junto a su nombre). Se guarda en disco igual que las demás fotos,
// reprocesada (sin EXIF/GPS) y recortada en cuadrado; solo se sirve con sesión y membresía.
const router = require('express').Router({ mergeParams: true });
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const db = require('../config/db');
const storage = require('../services/storage');
const { requireAuth, requireMembership } = require('../middleware/auth');

const EDIT = ['owner', 'editor'];
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });
const limiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false });

router.use(requireAuth);

const find = async (req) => {
  const [[r]] = await db.query('SELECT id, photo_file FROM relatives WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]);
  return r;
};

router.post('/:id/photo', requireMembership(EDIT), limiter, upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Falta el archivo' });
  const rel = await find(req);
  if (!rel) return res.status(404).json({ error: 'No encontrado' });
  let saved;
  try { saved = await storage.saveImage(req.file.buffer); } catch { return res.status(400).json({ error: 'El archivo no es una imagen válida' }); }
  await db.query('UPDATE relatives SET photo_file = ? WHERE id = ?', [saved.file, rel.id]);
  if (rel.photo_file) await storage.remove(rel.photo_file).catch(() => {});
  res.status(201).json({ photo_v: saved.file.slice(0, 8) });
}));

router.delete('/:id/photo', requireMembership(EDIT), wrap(async (req, res) => {
  const rel = await find(req);
  if (!rel) return res.status(404).json({ error: 'No encontrado' });
  await db.query('UPDATE relatives SET photo_file = NULL WHERE id = ?', [rel.id]);
  if (rel.photo_file) await storage.remove(rel.photo_file).catch(() => {});
  res.json({ ok: true });
}));

router.get('/:id/photo', requireMembership(), wrap(async (req, res) => {
  const rel = await find(req);
  if (!rel || !rel.photo_file) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=86400');
  res.type('jpeg').sendFile(storage.filePath('thumb', rel.photo_file), (e) => { if (e && !res.headersSent) res.status(404).end(); });
}));

module.exports = router;
