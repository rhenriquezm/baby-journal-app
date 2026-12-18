// Rutina de sueño: noches y siestas. Las horas son "de pared" (hora local de la familia), sin zona horaria.
const router = require('express').Router({ mergeParams: true });
const { z } = require('zod');
const db = require('../config/db');
const { requireAuth, requireMembership } = require('../middleware/auth');

const EDIT = ['owner', 'editor'];
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const bad = (res, msg = 'Datos inválidos') => res.status(400).json({ error: msg });

router.use(requireAuth);

const stamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/).refine(s => Number.isFinite(Date.parse(s + ':00Z')), 'fecha inválida');
const body = z.object({
  kind: z.enum(['night', 'nap']), start: stamp, end: stamp.nullish(),
  wakings: z.number().int().min(0).max(30).nullish(), note: z.string().trim().max(500).nullish(),
}).strict();
const ms = (s) => Date.parse(s + ':00Z');
const toDb = (s) => s.replace('T', ' ') + ':00';
const out = (r) => ({ id: r.id, kind: r.kind, start: r.start_at.replace(' ', 'T').slice(0, 16), end: r.end_at ? r.end_at.replace(' ', 'T').slice(0, 16) : null, wakings: r.wakings, note: r.note });
const COLS = 'id, kind, start_at, end_at, wakings, note';

// Reglas: el despertar es posterior al inicio y dura como máximo 24 h.
const timesOk = (d) => !d.end || (ms(d.end) > ms(d.start) && ms(d.end) - ms(d.start) <= 24 * 3600e3);

router.get('/', requireMembership(), wrap(async (req, res) => {
  const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && Number.isFinite(Date.parse(v + 'T00:00:00Z'));
  const from = isDay(req.query.from) ? req.query.from : null;
  const to = isDay(req.query.to) ? req.query.to : null;   // incluye todo ese día
  const where = ['baby_id = ?']; const args = [+req.params.babyId];
  if (from) { where.push('(end_at IS NULL OR end_at >= ?)'); args.push(from + ' 00:00:00'); }
  if (to) { where.push('start_at < DATE_ADD(?, INTERVAL 1 DAY)'); args.push(to + ' 00:00:00'); }
  const [rows] = await db.query(`SELECT ${COLS} FROM sleep_sessions WHERE ${where.join(' AND ')} ORDER BY start_at DESC LIMIT 3000`, args);
  res.json(rows.map(out));
}));

router.post('/', requireMembership(EDIT), wrap(async (req, res) => {
  const p = body.safeParse(req.body);
  if (!p.success || !timesOk(p.data)) return bad(res, 'Revisa las horas: el despertar debe ser después de dormirse y dentro de 24 horas.');
  const d = p.data, babyId = +req.params.babyId;
  if (!d.end) {
    const [[open]] = await db.query('SELECT id FROM sleep_sessions WHERE baby_id = ? AND end_at IS NULL LIMIT 1', [babyId]);
    if (open) return res.status(409).json({ error: 'Ya hay un sueño en curso. Termínalo antes de empezar otro.' });
  }
  const [r] = await db.query('INSERT INTO sleep_sessions (baby_id, kind, start_at, end_at, wakings, note, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [babyId, d.kind, toDb(d.start), d.end ? toDb(d.end) : null, d.wakings ?? null, d.note || null, req.user.id]);
  const [[row]] = await db.query(`SELECT ${COLS} FROM sleep_sessions WHERE id = ?`, [r.insertId]);
  res.status(201).json(out(row));
}));

router.patch('/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const p = body.safeParse(req.body);
  if (!p.success || !timesOk(p.data)) return bad(res, 'Revisa las horas: el despertar debe ser después de dormirse y dentro de 24 horas.');
  const d = p.data, babyId = +req.params.babyId, id = +req.params.id;
  const [[cur]] = await db.query('SELECT id FROM sleep_sessions WHERE id = ? AND baby_id = ?', [id, babyId]);
  if (!cur) return res.status(404).json({ error: 'No encontrado' });
  if (!d.end) {
    const [[open]] = await db.query('SELECT id FROM sleep_sessions WHERE baby_id = ? AND end_at IS NULL AND id <> ? LIMIT 1', [babyId, id]);
    if (open) return res.status(409).json({ error: 'Ya hay otro sueño en curso.' });
  }
  await db.query('UPDATE sleep_sessions SET kind = ?, start_at = ?, end_at = ?, wakings = ?, note = ? WHERE id = ? AND baby_id = ?',
    [d.kind, toDb(d.start), d.end ? toDb(d.end) : null, d.wakings ?? null, d.note || null, id, babyId]);
  const [[row]] = await db.query(`SELECT ${COLS} FROM sleep_sessions WHERE id = ?`, [id]);
  res.json(out(row));
}));

router.delete('/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const [r] = await db.query('DELETE FROM sleep_sessions WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]);
  if (!r.affectedRows) return res.status(404).json({ error: 'No encontrado' });
  res.json({ ok: true });
}));

module.exports = router;
