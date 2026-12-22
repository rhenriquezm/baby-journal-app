const router = require('express').Router();
const argon2 = require('@node-rs/argon2');
const { z } = require('zod');
const { rateLimit } = require('express-rate-limit');
const db = require('../config/db');
const { verifyGoogleToken } = require('../services/googleAuth');
const { createSession, destroySession, destroyOtherSessions, isRecentSession, displayName, requireAuth } = require('../middleware/auth');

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
    if (!u || !u.password_hash || !(await argon2.verify(u.password_hash, p.data.password))) return res.status(401).json({ error: 'Credenciales incorrectas' });
    await createSession(res, u.id);
    res.json({ id: u.id, email: u.email });
  } catch (e) { next(e); }
});

// Cambiar (o crear) la contraseña estando conectado: cierra las sesiones de otros dispositivos y conserva la actual.
// Cuentas que entran solo con Google no tienen contraseña actual: pueden crearla únicamente con una sesión recién iniciada
// (si alguien robara una cookie vieja no podría fijar una contraseña propia y quedarse con la cuenta).
const pwLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });
const newPw = z.object({ current: z.string().max(200).optional(), next: z.string().min(10).max(200) }).strict();
router.post('/password', requireAuth, pwLimiter, async (req, res, next) => {
  try {
    const p = newPw.safeParse(req.body);
    if (!p.success) return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 10 caracteres.' });
    const [[u]] = await db.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!u) return res.status(401).json({ error: 'No autenticado' });
    const hadPassword = !!u.password_hash;
    if (hadPassword) {
      if (!p.data.current || !(await argon2.verify(u.password_hash, p.data.current))) return res.status(403).json({ error: 'La contraseña actual no es correcta.' });
      if (p.data.next === p.data.current) return res.status(400).json({ error: 'La nueva contraseña debe ser distinta de la actual.' });
    } else if (!(await isRecentSession(req))) {
      return res.status(403).json({ error: 'Por seguridad, cierra sesión y vuelve a entrar con Google; luego crea tu contraseña de inmediato.' });
    }
    const hash = await argon2.hash(p.data.next, { memoryCost: 65536, timeCost: 3 });
    await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
    await destroyOtherSessions(req, req.user.id);
    res.json({ ok: true, created: !hadPassword });
  } catch (e) { next(e); }
});

// Perfil: solo el nombre para mostrar (lista cerrada de campos; nada de is_admin ni del correo)
const profileLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
const profile = z.object({
  name: z.string().trim().max(60).regex(/^[^<>\u0000-\u001f\u007f]*$/, 'sin símbolos < >').nullable(),
}).strict();
router.patch('/profile', requireAuth, profileLimiter, async (req, res, next) => {
  try {
    const p = profile.safeParse(req.body);
    if (!p.success) return res.status(400).json({ error: 'El nombre puede tener hasta 60 caracteres y no puede incluir < ni >.' });
    const name = p.data.name || null;
    await db.query('UPDATE users SET display_name = ? WHERE id = ?', [name, req.user.id]);
    res.json({ ...req.user, name: displayName(name, req.user.email), display_name: name });
  } catch (e) { next(e); }
});

// Cerrar sesión en todos los demás dispositivos
router.post('/sessions/revoke-others', requireAuth, profileLimiter, async (req, res, next) => {
  try { res.json({ ok: true, closed: await destroyOtherSessions(req, req.user.id) }); } catch (e) { next(e); }
});

// Login con Google (Google Identity Services): el navegador entrega un ID token y aquí se verifica
router.get('/config', (req, res) => res.json({ google_client_id: process.env.GOOGLE_CLIENT_ID || null }));
router.post('/google', limiter, async (req, res, next) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) return res.status(404).json({ error: 'El acceso con Google no está activado.' });
    const p = z.object({ credential: z.string().min(20).max(5000) }).strict().safeParse(req.body);
    if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
    let g;
    try { g = await verifyGoogleToken(p.data.credential, clientId); }
    catch (e) { console.error('[google]', e.message); return res.status(401).json({ error: 'No se pudo verificar tu cuenta de Google.' }); }
    let [[u]] = await db.query('SELECT id, email FROM users WHERE google_sub = ?', [g.sub]);
    if (!u) {
      [[u]] = await db.query('SELECT id, email, google_sub, email_verified_at FROM users WHERE email = ?', [g.email]);
      if (u) {
        // Misma persona: Google confirmó que el correo es suyo, se vincula a la cuenta existente
        if (u.google_sub && u.google_sub !== g.sub) return res.status(409).json({ error: 'Ese correo ya está vinculado a otra cuenta de Google.' });
        // Si la cuenta se creó por registro sin verificar el correo, quien la creó pudo no ser el dueño del correo:
        // se anulan su contraseña y sus sesiones para que no conserve acceso (pre-hijacking)
        if (!u.email_verified_at) {
          await db.query('UPDATE users SET password_hash = NULL WHERE id = ?', [u.id]);
          await db.query('DELETE FROM sessions WHERE user_id = ?', [u.id]);
        }
        await db.query('UPDATE users SET google_sub = ?, email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = ?', [g.sub, u.id]);
      } else {
        if (process.env.ALLOW_REGISTRATION === 'false') return res.status(403).json({ error: 'El registro está cerrado. Pide a quien administra el diario que cree tu cuenta.' });
        const [r] = await db.query('INSERT INTO users (email, password_hash, google_sub, email_verified_at) VALUES (?, NULL, ?, NOW())', [g.email, g.sub]);
        u = { id: r.insertId, email: g.email };
      }
    }
    await createSession(res, u.id);
    res.json({ id: u.id, email: u.email });
  } catch (e) { next(e); }
});

router.post('/logout', async (req, res, next) => { try { await destroySession(req, res); res.json({ ok: true }); } catch (e) { next(e); } });
router.get('/me', requireAuth, (req, res) => res.json(req.user));
module.exports = router;
