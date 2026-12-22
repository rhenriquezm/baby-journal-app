const crypto = require('crypto');
const db = require('../config/db');
const env = require('../config/env');
const COOKIE = 'sid';

async function createSession(res, userId) {
  const id = crypto.randomBytes(32).toString('hex');
  const days = +env.SESSION_DAYS || 30;
  await db.query('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))', [id, userId, days]);
  res.cookie(COOKIE, id, { httpOnly: true, sameSite: 'lax', secure: env.NODE_ENV === 'production', maxAge: days * 864e5 });
}
async function destroySession(req, res) {
  const id = parseCookies(req)[COOKIE];
  if (id) await db.query('DELETE FROM sessions WHERE id = ?', [id]);
  res.clearCookie(COOKIE);
}
// Cierra todas las sesiones del usuario menos la actual (p. ej. tras cambiar la contraseña)
async function destroyOtherSessions(req, userId) {
  const [r] = await db.query('DELETE FROM sessions WHERE user_id = ? AND id <> ?', [userId, parseCookies(req)[COOKIE] || '']);
  return r?.affectedRows || 0;
}
// ¿La sesión actual se creó hace poco? (no hay columna de creación: es expires_at menos la duración de la sesión)
async function isRecentSession(req, minutes = 15) {
  const id = parseCookies(req)[COOKIE];
  if (!id) return false;
  const days = +env.SESSION_DAYS || 30;
  const [[r]] = await db.query('SELECT 1 AS ok FROM sessions WHERE id = ? AND expires_at > DATE_ADD(NOW(), INTERVAL ? MINUTE)', [id, days * 1440 - minutes]);
  return !!r;
}
// Nombre para mostrar: el elegido o, si no hay, la parte local del correo
const displayName = (name, email) => (name && name.trim()) || String(email || '').split('@')[0];
function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]));
}
async function loadUser(req, res, next) {
  try {
    const id = parseCookies(req)[COOKIE];
    if (id) {
      const [[u]] = await db.query('SELECT u.id, u.email, u.display_name, u.is_admin, u.last_seen_at, (u.password_hash IS NOT NULL) AS has_password, (u.google_sub IS NOT NULL) AS has_google FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > NOW()', [id]);
      req.user = u ? { id: u.id, email: u.email, name: displayName(u.display_name, u.email), display_name: u.display_name || null, is_admin: !!u.is_admin, has_password: !!u.has_password, has_google: !!u.has_google } : null;
      // Última actividad (para las métricas del administrador): como mucho una escritura cada 10 minutos por cuenta
      if (u && (!u.last_seen_at || Date.now() - new Date(String(u.last_seen_at).replace(' ', 'T')).getTime() > 10 * 60 * 1000)) {
        db.query('UPDATE users SET last_seen_at = NOW() WHERE id = ?', [u.id]).catch(() => {});
      }
    }
    next();
  } catch (e) { next(e); }
}
const requireAuth = (req, res, next) => req.user ? next() : res.status(401).json({ error: 'No autenticado' });
const requireAdmin = (req, res, next) => !req.user ? res.status(401).json({ error: 'No autenticado' }) : req.user.is_admin ? next() : res.status(403).json({ error: 'Acceso restringido a administradores' });

// Autorización por membresía en cada consulta de un bebé
const requireMembership = (roles = ['owner', 'editor', 'viewer']) => async (req, res, next) => {
  try {
    const [[m]] = await db.query('SELECT role FROM memberships WHERE user_id = ? AND baby_id = ?', [req.user.id, +req.params.babyId]);
    if (!m || !roles.includes(m.role)) return res.status(404).json({ error: 'No encontrado' });
    req.role = m.role;
    next();
  } catch (e) { next(e); }
};
module.exports = { createSession, destroySession, loadUser, requireAuth, requireAdmin, requireMembership, destroyOtherSessions, isRecentSession, displayName };
