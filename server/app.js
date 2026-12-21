const path = require('path');
const express = require('express');
const helmet = require('helmet');
const env = require('./config/env');
const { loadUser } = require('./middleware/auth');

const app = express();
app.disable('x-powered-by');
const prod = env.NODE_ENV === 'production';
// Detrás de Passenger/Apache: IP real del cliente (rate limit, auditoría) y detección de HTTPS
if (prod) app.set('trust proxy', 1);
if (prod) app.use((req, res, next) => req.secure || req.path.startsWith('/api/unsubscribe') ? next() : res.redirect(301, `https://${req.headers.host}${req.originalUrl}`));
// Con el login de Google activado se permite cargar su script y su botón (iframe); el resto de la política es la de helmet
const google = !!env.GOOGLE_CLIENT_ID;
const csp = helmet.contentSecurityPolicy.getDefaultDirectives();
if (google) {
  csp['script-src'] = ["'self'", 'https://accounts.google.com/gsi/client'];
  csp['frame-src'] = ["'self'", 'https://accounts.google.com/gsi/'];
  csp['connect-src'] = ["'self'", 'https://accounts.google.com/gsi/'];
  csp['style-src'] = [...(csp['style-src'] || ["'self'"]), 'https://accounts.google.com/gsi/style'];
}
app.use(helmet({ contentSecurityPolicy: { directives: csp }, crossOriginOpenerPolicy: { policy: google ? 'same-origin-allow-popups' : 'same-origin' } }));
app.use(express.json({ limit: '100kb' }));
app.use(loadUser);

// CSRF básico: las mutaciones deben ser JSON (un form cross-site no puede enviarlo) con cookie SameSite=Lax
app.use('/api', (req, res, next) => {
  const ct = (req.headers['content-type'] || '').toLowerCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !ct.startsWith('application/json') && !ct.startsWith('multipart/form-data') && req.path !== '/unsubscribe') return res.status(415).json({ error: 'Content-Type debe ser application/json' });
  next();
});

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/babies/:babyId/photos', require('./routes/photos'));
app.use('/api/babies/:babyId/relatives', require('./routes/relativePhotos'));
app.use('/api/babies/:babyId/sleep', require('./routes/sleep'));
app.use('/api/babies/:babyId/blog', require('./routes/blog'));
app.use('/api/babies/:babyId/pregnancy', require('./routes/pregnancy'));
app.use('/api/babies/:babyId/events', require('./routes/events'));
app.use('/api/babies/:babyId/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/rsvp', require('./routes/rsvp'));
app.use('/api/jobs', require('./routes/jobs'));
const { readUnsubToken, esc } = require('./services/mailer');
const unsubscribe = async (req, res, next) => {
  try {
    const t = readUnsubToken(req.query.t);
    if (!t) return res.status(400).type('html').send('<p>Enlace inválido.</p>');
    await require('./config/db').query('INSERT IGNORE INTO unsubscribes (baby_id, email) VALUES (?, ?)', [t.babyId, t.email]);
    res.type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;background:#FBF7F2;color:#26323A;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px"><div><h1 style="font-family:Georgia,serif">Listo</h1><p>${esc(t.email)} ya no recibirá estos avisos.</p></div>`);
  } catch (e) { next(e); }
};
app.get('/api/unsubscribe', unsubscribe);
app.post('/api/unsubscribe', unsubscribe);
app.use('/api/public', require('./routes/public'));
app.use('/api/babies', require('./routes/babies'));

const dist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(dist));
app.get(/^(?!\/api).*/, (req, res, next) => res.sendFile(path.join(dist, 'index.html'), e => e && next()));

app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Error interno' }); });

const port = +env.PORT || 3000;
(async () => {
  // Despliegue por FTP (sin terminal): con AUTO_MIGRATE=true la app aplica sola las migraciones pendientes al arrancar.
  if (env.AUTO_MIGRATE === 'true') {
    const applied = await require('./db/migrate').migrate();
    if (applied) console.log(`Migraciones aplicadas al arrancar: ${applied}`);
  }
  app.listen(port, () => console.log(`API en http://localhost:${port}`));
})().catch(e => { console.error('No se pudo iniciar (migraciones):', e); process.exit(1); });
