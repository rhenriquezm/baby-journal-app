const router = require('express').Router();
const argon2 = require('@node-rs/argon2');
const { z } = require('zod');
const { rateLimit } = require('express-rate-limit');
const db = require('../config/db');
const { createSession, destroySession, destroyOtherSessions, requireAuth } = require('../middleware/auth');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
const creds = z.object({ email: z.string().email().max(255).toLowerCase(), password: z.string().min(10).max(200) });

router.post('/register', limiter, async (req, res, next) => {
  try {
    if (process.env.ALLOW_REGISTRATION === 'false') return res.status(403).json({ error: 'El registro está cerrado. Pide a quien administra el diario que cree tu cuenta.' });
    const p = creds.safeParse(req.body);
    if (!p.success) return res.status(400).json({ error: 'Datos inválidos (contraseña mínima: 10 caracteres)' });
    const hash = await argon2.hash(p.data.password, { memoryCost: 65536, timeCost: 3 });
    try {
      const [r] = await db.query('INSERT INTO users (email, password_hash) VALUES (?, ?)', [p.data.email, hash]);
      await createSession(res, r.insertId);
      res.status(201).json({ id: r.insertId, email: p.data.email });
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Correo ya registrado' });
      throw e;
    }
  } catch (e) { next(e); }
});

router.post('/login', limiter, async (req, res, next) => {
  try {
    const p = creds.safeParse(req.body);
    if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
    const [[u]] = await db.query('SELECT id, email, password_hash FROM users WHERE email = ?', [p.data.email]);
    if (!u || !(await argon2.verify(u.password_hash, p.data.password))) return res.status(401).json({ error: 'Credenciales incorrectas' });
    await createSession(res, u.id);
    res.json({ id: u.id, email: u.email });
  } catch (e) { next(e); }
});

// Cambiar la contraseña estando conectado: exige la actual y cierra las sesiones de otros dispositivos
const pwLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });
const newPw = z.object({ current: z.string().min(1).max(200), next: z.string().min(10).max(200) }).strict();
router.post('/password', requireAuth, pwLimiter, async (req, res, next) => {
  try {
    const p = newPw.safeParse(req.body);
    if (!p.success) return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 10 caracteres.' });
    const [[u]] = await db.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!u || !(await argon2.verify(u.password_hash, p.data.current))) return res.status(403).json({ error: 'La contraseña actual no es correcta.' });
    if (p.data.next === p.data.current) return res.status(400).json({ error: 'La nueva contraseña debe ser distinta de la actual.' });
    const hash = await argon2.hash(p.data.next, { memoryCost: 65536, timeCost: 3 });
    await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
    await destroyOtherSessions(req, req.user.id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/logout', async (req, res, next) => { try { await destroySession(req, res); res.json({ ok: true }); } catch (e) { next(e); } });
router.get('/me', requireAuth, (req, res) => res.json(req.user));
module.exports = router;
