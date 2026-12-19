// Confirmación de asistencia: pública, el enlace personal de cada invitado es su clave
const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const db = require('../config/db');
const { sendRsvpNotice } = require('../services/mailer');
const { notify } = require('../services/notify');

router.use(rateLimit({ windowMs: 10 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false }));
const ok = (t) => /^[a-f0-9]{32}$/.test(t || '');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const load = async (token) => {
  if (!ok(token)) return null;
  const [[r]] = await db.query(`SELECT g.name AS guest_name, g.status, g.party_size, g.reply_note, g.id AS gid, e.id AS event_id, e.baby_id,
    e.title, e.date, e.time, e.place, e.address, e.message, e.theme, e.rsvp_deadline, e.kind, b.name AS baby_name
    FROM event_guests g JOIN events e ON e.id = g.event_id JOIN babies b ON b.id = e.baby_id WHERE g.token = ?`, [token]);
  return r || null;
};

// Avisa por correo a quienes administran el diario (dueños) que un invitado respondió. Nunca hace fallar la respuesta.
async function notifyOwners(r, status, partySize, note) {
  const [owners] = await db.query("SELECT u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.baby_id = ? AND m.role = 'owner'", [r.baby_id]);
  if (!owners.length) return;
  const [[t]] = await db.query(`SELECT COALESCE(SUM(CASE WHEN status = 'yes' THEN party_size END), 0) AS yes,
    SUM(status = 'maybe') AS maybe, SUM(status = 'no') AS no, SUM(status = 'pending') AS pending FROM event_guests WHERE event_id = ?`, [r.event_id]);
  const event = { title: r.title, date: r.date, time: r.time ? String(r.time).slice(0, 5) : null };
  for (const o of owners) {
    await sendRsvpNotice(o.email, { babyName: r.baby_name, event, eventId: r.event_id, guestName: r.guest_name, status, partySize, note,
      totals: { yes: +t.yes, maybe: +t.maybe, no: +t.no, pending: +t.pending } });
  }
}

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
    const size = p.data.status === 'no' ? 1 : (p.data.party_size || 1), note = p.data.note || null;
    const changed = r.status !== p.data.status || r.party_size !== size || (r.reply_note || null) !== note;
    await db.query('UPDATE event_guests SET status = ?, party_size = ?, reply_note = ?, responded_at = NOW() WHERE id = ?', [p.data.status, size, note, r.gid]);
    res.json({ ok: true });
    if (changed) {
      const verb = { yes: 'confirmó que va', maybe: 'respondió «quizás»', no: 'no podrá ir' }[p.data.status];
      notify(r.baby_id, 'rsvp', `${r.guest_name} ${verb}`, `${r.title}${p.data.status === 'yes' && size > 1 ? ` · ${size} personas` : ''}${note ? ` — “${note}”` : ''}`, `/cumpleanos/${r.event_id}`);
    }
    if (changed) notifyOwners(r, p.data.status, size, note).catch(e => console.error('[rsvp] aviso por correo:', e.message));
  } catch (e) { next(e); }
});
module.exports = router;
