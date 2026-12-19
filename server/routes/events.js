const router = require('express').Router({ mergeParams: true });
const crypto = require('crypto');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const db = require('../config/db');
const env = require('../config/env');
const storage = require('../services/storage');
const { sendInvitation } = require('../services/mailer');
const { requireAuth, requireMembership } = require('../middleware/auth');

router.use(requireAuth);
const EDIT = ['owner', 'editor'];
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const bad = (res, msg = 'Datos inválidos') => res.status(400).json({ error: msg });
const THEMES = ['pink', 'mint', 'butter', 'mist', 'lilac', 'peach'];
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(Date.parse(v + 'T00:00:00Z')));
const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).nullish();
const text = (max) => z.string().trim().max(max).nullish();
const nul = (v) => (v === undefined || v === '' ? null : v);

const eventBody = z.object({
  kind: z.enum(['cumpleanos', 'babyshower', 'fiesta']).default('cumpleanos'),
  title: z.string().trim().min(1).max(160), date, time: hour, place: text(200), address: text(300), message: text(3000),
  theme: z.enum(THEMES).default('pink'), rsvp_deadline: date.nullish().or(z.literal('')),
}).strict();
const cols = (d) => ({ kind: d.kind, title: d.title, date: d.date, time: d.time || null, place: nul(d.place), address: nul(d.address), message: nul(d.message), theme: d.theme, rsvp_deadline: d.rsvp_deadline || null });
const toEvent = (r) => ({ id: r.id, kind: r.kind, title: r.title, date: r.date, time: r.time ? String(r.time).slice(0, 5) : null, place: r.place, address: r.address, message: r.message || '', theme: r.theme, rsvp_deadline: r.rsvp_deadline });
const toGuest = (g) => ({ id: g.id, name: g.name, email: g.email, status: g.status, party_size: g.party_size, reply_note: g.reply_note, invited: !!g.invited_at, responded_at: g.responded_at });
const own = async (req) => { const [[e]] = await db.query('SELECT * FROM events WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]); return e; };

router.get('/', requireMembership(), wrap(async (req, res) => {
  const kind = ['cumpleanos', 'babyshower', 'fiesta'].includes(req.query.kind) ? req.query.kind : null;
  const [rows] = await db.query(`SELECT e.*,
    (SELECT COUNT(*) FROM event_guests g WHERE g.event_id = e.id) AS guests,
    (SELECT COALESCE(SUM(g.party_size), 0) FROM event_guests g WHERE g.event_id = e.id AND g.status = 'yes') AS yes,
    (SELECT COUNT(*) FROM event_guests g WHERE g.event_id = e.id AND g.status = 'pending') AS pending,
    (SELECT COUNT(*) FROM photos p WHERE p.event_id = e.id) AS photos,
    (SELECT p.id FROM photos p WHERE p.event_id = e.id ORDER BY p.id LIMIT 1) AS cover
    FROM events e WHERE e.baby_id = ? ${kind ? 'AND e.kind = ?' : ''} ORDER BY e.date DESC, e.id DESC`, kind ? [+req.params.babyId, kind] : [+req.params.babyId]);
  res.json(rows.map(r => ({ ...toEvent(r), guests: r.guests, yes: +r.yes, pending: r.pending, photos: r.photos, cover: r.cover })));
}));

router.post('/', requireMembership(EDIT), wrap(async (req, res) => {
  const p = eventBody.safeParse(req.body); if (!p.success) return bad(res);
  const id = +req.params.babyId;
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM events WHERE baby_id = ?', [id]);
  if (n >= 50) return bad(res, 'Se alcanzó el máximo de eventos.');
  const c = cols(p.data);
  const [r] = await db.query('INSERT INTO events (baby_id, kind, title, date, time, place, address, message, theme, rsvp_deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, c.kind, c.title, c.date, c.time, c.place, c.address, c.message, c.theme, c.rsvp_deadline]);
  res.status(201).json({ id: r.insertId });
}));

// Respuestas nuevas de invitados (para avisar en pantalla mientras alguien tiene la página abierta).
// Sin «since» solo devuelve la hora del servidor; con «since» devuelve lo respondido después de esa hora.
router.get('/activity', requireMembership(), wrap(async (req, res) => {
  const [[{ now }]] = await db.query("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s') AS now");
  const since = typeof req.query.since === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(req.query.since) ? req.query.since : null;
  if (!since) return res.json({ now, items: [] });
  const [rows] = await db.query(`SELECT g.id, g.name, g.status, g.party_size, e.id AS event_id, e.title,
      DATE_FORMAT(g.responded_at, '%Y-%m-%d %H:%i:%s') AS at
    FROM event_guests g JOIN events e ON e.id = g.event_id
    WHERE e.baby_id = ? AND g.responded_at > ? AND g.responded_at <= ? ORDER BY g.responded_at LIMIT 20`, [+req.params.babyId, since, now]);
  res.json({ now, items: rows.map(r => ({ id: r.id, name: r.name, status: r.status, party_size: r.party_size, event_id: r.event_id, title: r.title, at: r.at })) });
}));

router.get('/:id', requireMembership(), wrap(async (req, res) => {
  const e = await own(req); if (!e) return res.status(404).json({ error: 'No encontrado' });
  const [guests] = await db.query('SELECT id, name, email, status, party_size, reply_note, invited_at, responded_at FROM event_guests WHERE event_id = ? ORDER BY name, id', [e.id]);
  const [photos] = await db.query('SELECT id FROM photos WHERE event_id = ? ORDER BY id', [e.id]);
  res.json({ event: toEvent(e), guests: guests.map(toGuest), photos: photos.map(p => p.id) });
}));

router.patch('/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const e = await own(req); if (!e) return res.status(404).json({ error: 'No encontrado' });
  const p = eventBody.safeParse(req.body); if (!p.success) return bad(res);
  const c = cols(p.data);
  await db.query('UPDATE events SET kind = ?, title = ?, date = ?, time = ?, place = ?, address = ?, message = ?, theme = ?, rsvp_deadline = ? WHERE id = ?', [c.kind, c.title, c.date, c.time, c.place, c.address, c.message, c.theme, c.rsvp_deadline, e.id]);
  res.json({ ok: true });
}));

router.delete('/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const e = await own(req); if (!e) return res.status(404).json({ error: 'No encontrado' });
  const [photos] = await db.query('SELECT file FROM photos WHERE event_id = ?', [e.id]);
  await db.query('DELETE FROM events WHERE id = ?', [e.id]);     // invitados y fotos (filas) se borran en cascada
  for (const p of photos) await storage.remove(p.file).catch(() => {});
  res.json({ ok: true, photos_deleted: photos.length });
}));

// ---- Invitados
const guestBody = z.object({ guests: z.array(z.object({ name: z.string().trim().min(1).max(120), email: z.string().trim().toLowerCase().email().max(255) }).strict()).min(1).max(50) }).strict();
router.post('/:id/guests', requireMembership(EDIT), wrap(async (req, res) => {
  const e = await own(req); if (!e) return res.status(404).json({ error: 'No encontrado' });
  const p = guestBody.safeParse(req.body); if (!p.success) return bad(res, 'Revisa los nombres y correos.');
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM event_guests WHERE event_id = ?', [e.id]);
  if (n + p.data.guests.length > 150) return bad(res, 'Un evento admite hasta 150 invitados.');
  let added = 0, dup = 0;
  for (const g of p.data.guests) {
    const [r] = await db.query('INSERT IGNORE INTO event_guests (event_id, name, email, token) VALUES (?, ?, ?, ?)', [e.id, g.name, g.email, crypto.randomBytes(16).toString('hex')]);
    r.affectedRows ? added++ : dup++;
  }
  res.status(201).json({ added, duplicated: dup });
}));
router.delete('/:id/guests/:gid', requireMembership(EDIT), wrap(async (req, res) => {
  const e = await own(req); if (!e) return res.status(404).json({ error: 'No encontrado' });
  const [r] = await db.query('DELETE FROM event_guests WHERE id = ? AND event_id = ?', [+req.params.gid, e.id]);
  r.affectedRows ? res.json({ ok: true }) : res.status(404).json({ error: 'No encontrado' });
}));

// Enlace personal de un invitado (para compartirlo por otro medio, p. ej. WhatsApp)
router.get('/:id/guests/:gid/link', requireMembership(EDIT), wrap(async (req, res) => {
  const e = await own(req); if (!e) return res.status(404).json({ error: 'No encontrado' });
  const [[g]] = await db.query('SELECT token FROM event_guests WHERE id = ? AND event_id = ?', [+req.params.gid, e.id]);
  if (!g) return res.status(404).json({ error: 'No encontrado' });
  res.json({ url: `${env.APP_URL}/rsvp/${g.token}` });
}));

// Enviar invitaciones por correo: a los que aún no la reciben, o a los elegidos (reenvío)
const inviteLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 15, standardHeaders: true, legacyHeaders: false });
router.post('/:id/invite', requireMembership(EDIT), inviteLimiter, wrap(async (req, res) => {
  const e = await own(req); if (!e) return res.status(404).json({ error: 'No encontrado' });
  const p = z.object({ guest_ids: z.array(z.number().int()).max(150).optional() }).strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const [guests] = p.data.guest_ids?.length
    ? await db.query('SELECT * FROM event_guests WHERE event_id = ? AND id IN (?)', [e.id, p.data.guest_ids])
    : await db.query('SELECT * FROM event_guests WHERE event_id = ? AND invited_at IS NULL', [e.id]);
  if (!guests.length) return bad(res, 'No hay invitados pendientes de invitar.');
  const [[b]] = await db.query('SELECT name FROM babies WHERE id = ?', [+req.params.babyId]);
  let sent = 0; const failed = [];
  for (const g of guests.slice(0, 100)) {
    try {
      await sendInvitation(g.email, { replyTo: req.user.email, babyName: b.name, event: toEvent(e), guestName: g.name, token: g.token });
      await db.query('UPDATE event_guests SET invited_at = NOW() WHERE id = ?', [g.id]); sent++;
    } catch (err) { console.error('[invitaciones] fallo enviando a', g.email, err.message); failed.push(g.email); }
  }
  res.json({ sent, failed });
}));

module.exports = router;
