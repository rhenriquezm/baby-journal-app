// Guarda una notificación en el historial del bebé. Nunca debe hacer fallar a quien la llama.
const db = require('../config/db');

async function notify(babyId, kind, title, body = null, link = null) {
  try {
    await db.query('INSERT INTO notifications (baby_id, kind, title, body, link) VALUES (?, ?, ?, ?, ?)',
      [babyId, kind, String(title).slice(0, 200), body ? String(body).slice(0, 500) : null, link]);
    await db.query('DELETE FROM notifications WHERE baby_id = ? AND created_at < NOW() - INTERVAL 180 DAY', [babyId]);
  } catch (e) { console.error('[notificaciones] no se pudo guardar:', e.message); }
}
module.exports = { notify };
