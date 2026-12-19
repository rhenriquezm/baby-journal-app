// Confirmación de asistencia: pública, el enlace personal de cada invitado es su clave
const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const db = require('../config/db');

router.use(rateLimit({ windowMs: 10 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false }));
const ok = (t) => /^[a-f0-9]{32}$/.test(t || '');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const load = async (token) => {
  if (!ok(token)) return null;
  const [[r]] = await db.query(`SELECT g.name AS guest_name, g.status, g.party_size, g.reply_note, g.id AS gid,
    e.title, e.date, e.time, e.place, e.address, e.message, e.theme, e.rsvp_deadline, e.kind, b.name AS baby_name
    FROM event_guests g JOIN events e ON e.id = g.event_id JOIN babies b ON b.id = e.baby_id WHERE g.token = ?`, [token]);
  return r || null;
};

router.get('/:token', async (req, res, next) => {
  try {
    res.set('X-Robots-Tag', 'noindex, nofollow'); res.set('Cache-Control', 'no-store');
    const r = await load(req.params.token);
    if (!r) return res.status(404).json({ error: 'Invitación no encontrada' });
    res.json({
      guest: { name: r.guest_name, status: r.status, party_size: r.party_size, note: r.reply_note || '' },
      event: { title: r.title, date: r.date, time: r.time ? String(r.time).slice(0, 5) : null, place: r.place, address: r.address, message: r.message || '', theme: r.theme, kind: r.kind, rsvp_deadline: r.rsvp_deadline },
      baby: { name: r.baby_name }, closed: !!r.rsvp_deadline && r.rsvp_deadline < today(),
    });
  } catch (e) { next(e); }
});

router.post('/:token', async (req, res, next) => {
  try {
    const r = await load(req.params.token);
    if (!r) return res.status(404).json({ error: 'Invitación no encontrada' });
    const p = z.object({ status: z.enum(['yes', 'no', 'maybe']), party_size: z.number().int().min(1).max(10).optional(), note: z.string().trim().max(500).nullish() }).strict().safeParse(req.body);
    if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
    if (r.rsvp_deadline && r.rsvp_deadline < today()) return res.status(409).json({ error: 'El plazo para confirmar ya terminó.' });
    await db.query('UPDATE event_guests SET status = ?, party_size = ?, reply_note = ?, responded_at = NOW() WHERE id = ?', [p.data.status, p.data.status === 'no' ? 1 : (p.data.party_size || 1), p.data.note || null, r.gid]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
module.exports = router;
