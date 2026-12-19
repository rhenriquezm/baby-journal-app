// Dispara las tareas programadas por HTTP, para que el cron del hosting NO necesite ver el .env ni las variables
// de entorno (credenciales de BD y SMTP): el cron solo hace un curl con un token. Sin CRON_TOKEN definido, no existe.
const router = require('express').Router();
const crypto = require('crypto');
const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');
const { run } = require('../jobs/sendReminders');

router.use(rateLimit({ windowMs: 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false }));
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();
let running = false;

router.post('/reminders', async (req, res) => {
  const token = env.CRON_TOKEN;
  if (!token || token.length < 24) return res.status(404).json({ error: 'No encontrado' });
  const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!crypto.timingSafeEqual(hash(given), hash(token))) return res.status(401).json({ error: 'No autorizado' });
  if (running) return res.status(409).json({ error: 'Ya hay una ejecución en curso' });
  running = true;
  try { const sent = await run(); console.log(`[alertas] ${new Date().toISOString()} (cron http) enviados: ${sent}`); res.json({ ok: true, sent }); }
  catch (e) { console.error('[alertas] error:', e.message); res.status(500).json({ error: 'Error al revisar los avisos' }); }
  finally { running = false; }
});

module.exports = router;
