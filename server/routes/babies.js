const router = require('express').Router();
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../config/db');
const { sendReminder } = require('../services/mailer');
const storage = require('../services/storage');
const { requireAuth, requireMembership } = require('../middleware/auth');

router.use(requireAuth);

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const num = (max) => z.number().positive().max(max).nullish();
const EDIT = ['owner', 'editor'];
const bad = (res) => res.status(400).json({ error: 'Datos inválidos' });
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

// ---- Bebés
router.get('/', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT b.id, b.name, b.birth_date, b.sex, m.role FROM babies b JOIN memberships m ON m.baby_id = b.id WHERE m.user_id = ? ORDER BY b.id', [req.user.id]);
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  const p = z.object({ name: z.string().trim().min(1).max(120), birth_date: date, sex: z.enum(['f', 'm']).nullish() }).safeParse(req.body);
  if (!p.success) return bad(res);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query('INSERT INTO babies (name, birth_date, sex) VALUES (?, ?, ?)', [p.data.name, p.data.birth_date, p.data.sex ?? null]);
    await conn.query("INSERT INTO memberships (user_id, baby_id, role) VALUES (?, ?, 'owner')", [req.user.id, r.insertId]);
    await conn.commit();
    res.status(201).json({ id: r.insertId, ...p.data, role: 'owner' });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

// ---- Hitos
router.get('/:babyId/milestones', requireMembership(), wrap(async (req, res) => {
  const [rows] = await db.query('SELECT id, date, title, note, category, is_public FROM milestones WHERE baby_id = ? ORDER BY date DESC, id DESC', [+req.params.babyId]);
  res.json(rows);
}));

router.post('/:babyId/milestones', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({ date, title: z.string().trim().min(1).max(200), note: z.string().max(5000).nullish(), category: z.string().max(60).nullish() }).safeParse(req.body);
  if (!p.success) return bad(res);
  const d = p.data;
  const [r] = await db.query('INSERT INTO milestones (baby_id, date, title, note, category) VALUES (?, ?, ?, ?, ?)', [+req.params.babyId, d.date, d.title, d.note ?? null, d.category ?? null]);
  res.status(201).json({ id: r.insertId, ...d, is_public: 0 });
}));

// Editar un hito. Título, fecha, nota y categoría: dueño y editores. Visibilidad pública: solo el dueño.
router.patch('/:babyId/milestones/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({
    date: date.optional(), title: z.string().trim().min(1).max(200).optional(),
    note: z.string().max(5000).nullish(), category: z.string().max(60).nullish(), is_public: z.boolean().optional(),
  }).strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const d = p.data;
  if (d.is_public !== undefined && req.role !== 'owner') return res.status(403).json({ error: 'Solo el dueño puede cambiar lo que es público' });
  const sets = [], vals = [];
  for (const k of ['date', 'title', 'note', 'category']) if (d[k] !== undefined) { sets.push(`${k} = ?`); vals.push(d[k] === '' ? null : d[k]); }
  if (d.is_public !== undefined) { sets.push('is_public = ?'); vals.push(d.is_public ? 1 : 0); }
  if (!sets.length) return bad(res);
  const [r] = await db.query(`UPDATE milestones SET ${sets.join(', ')} WHERE id = ? AND baby_id = ?`, [...vals, +req.params.id, +req.params.babyId]);
  if (!r.affectedRows) return res.status(404).json({ error: 'No encontrado' });
  res.json({ ok: true });
}));

router.delete('/:babyId/milestones/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const babyId = +req.params.babyId, id = +req.params.id;
  const [[m]] = await db.query('SELECT id, title FROM milestones WHERE id = ? AND baby_id = ?', [id, babyId]);
  if (!m) return res.status(404).json({ error: 'No encontrado' });
  // Las fotos del hito se eliminan también (filas y archivos en disco); si una era la portada, se limpia.
  const [photos] = await db.query('SELECT id, file FROM photos WHERE milestone_id = ? AND baby_id = ?', [id, babyId]);
  if (photos.length) {
    await db.query('UPDATE babies SET cover_photo_id = NULL WHERE id = ? AND cover_photo_id IN (?)', [babyId, photos.map(p => p.id)]);
    await db.query('DELETE FROM photos WHERE milestone_id = ? AND baby_id = ?', [id, babyId]);
  }
  await db.query('DELETE FROM milestones WHERE id = ? AND baby_id = ?', [id, babyId]);
  for (const p of photos) await storage.remove(p.file).catch(() => {});
  await db.query('INSERT INTO audit_log (user_id, action, entity, ip) VALUES (?, ?, ?, ?)', [req.user.id, 'milestone_delete', `baby:${babyId}/milestone:${id}`, req.ip]);
  res.json({ ok: true, photos_deleted: photos.length });
}));

// ---- Recordatorio (el del próximo control)
async function currentReminder(babyId) {
  const [[r]] = await db.query('SELECT id, title, due_date, days_before, recipients, enabled FROM reminders WHERE baby_id = ? AND sent_at IS NULL ORDER BY id DESC LIMIT 1', [babyId]);
  return r || null;
}
async function upsertReminder(babyId, { title, due_date, days_before, recipients, enabled }, defaultEmail) {
  const cur = await currentReminder(babyId);
  if (cur) {
    await db.query('UPDATE reminders SET title = ?, due_date = ?, days_before = ?, recipients = ?, enabled = ? WHERE id = ?', [
      title ?? cur.title, due_date ?? cur.due_date, days_before ?? cur.days_before, recipients ?? cur.recipients, enabled ?? cur.enabled, cur.id]);
  } else {
    await db.query('INSERT INTO reminders (baby_id, title, due_date, days_before, recipients, enabled) VALUES (?, ?, ?, ?, ?, ?)', [
      babyId, title ?? 'Próximo control', due_date, days_before ?? '7,1', recipients ?? defaultEmail, enabled ?? 1]);
  }
}

router.get('/:babyId/reminder', requireMembership(), wrap(async (req, res) => {
  res.json(await currentReminder(+req.params.babyId));
}));

router.put('/:babyId/reminder', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({
    enabled: z.boolean(), title: z.string().trim().min(1).max(200), due_date: date,
    days_before: z.array(z.number().int().min(0).max(90)).max(6),
    recipients: z.array(z.string().email().max(255)).min(1).max(10),
  }).safeParse(req.body);
  if (!p.success) return bad(res);
  const d = p.data;
  await upsertReminder(+req.params.babyId, { title: d.title, due_date: d.due_date, enabled: d.enabled ? 1 : 0,
    days_before: [...new Set(d.days_before)].sort((a, b) => b - a).join(',') || '1', recipients: [...new Set(d.recipients)].join(',') }, req.user.email);
  res.json(await currentReminder(+req.params.babyId));
}));

router.post('/:babyId/reminder/test', requireMembership(EDIT), wrap(async (req, res) => {
  const r = await currentReminder(+req.params.babyId);
  if (!r) return res.status(404).json({ error: 'Aún no hay un control programado' });
  const [[b]] = await db.query('SELECT name FROM babies WHERE id = ?', [+req.params.babyId]);
  const left = Math.round((new Date(r.due_date + 'T00:00:00') - new Date(new Date().toDateString())) / 864e5);
  try { await sendReminder(req.user.email, { babyName: b.name, title: r.title, dueDate: r.due_date, daysLeft: left, babyId: +req.params.babyId, test: true }); }
  catch (e) { console.error(e); return res.status(502).json({ error: 'No se pudo enviar: revisa la configuración SMTP' }); }
  res.json({ ok: true });
}));

// ---- Controles
router.get('/:babyId/checkups', requireMembership(), wrap(async (req, res) => {
  const [rows] = await db.query('SELECT id, date, weight_kg, height_cm, head_cm, notes, next_checkup_date FROM checkups WHERE baby_id = ? ORDER BY date DESC, id DESC', [+req.params.babyId]);
  res.json(rows.map(r => ({ ...r, weight_kg: r.weight_kg && +r.weight_kg, height_cm: r.height_cm && +r.height_cm, head_cm: r.head_cm && +r.head_cm })));
}));

router.post('/:babyId/checkups', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({ date, weight_kg: num(30), height_cm: num(150), head_cm: num(70), notes: z.string().max(5000).nullish(),
    next_checkup_date: date.nullish(), next_title: z.string().trim().max(200).nullish() }).safeParse(req.body);
  if (!p.success) return bad(res);
  const d = p.data, babyId = +req.params.babyId;
  const [r] = await db.query('INSERT INTO checkups (baby_id, date, weight_kg, height_cm, head_cm, notes, next_checkup_date) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [babyId, d.date, d.weight_kg ?? null, d.height_cm ?? null, d.head_cm ?? null, d.notes ?? null, d.next_checkup_date ?? null]);
  if (d.next_checkup_date) await upsertReminder(babyId, { title: d.next_title || 'Próximo control', due_date: d.next_checkup_date }, req.user.email);
  res.status(201).json({ id: r.insertId });
}));

router.patch('/:babyId/checkups/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({ date: date.optional(), weight_kg: num(30), height_cm: num(150), head_cm: num(70), notes: z.string().max(5000).nullish(),
    next_checkup_date: date.nullish(), next_title: z.string().trim().max(200).nullish() }).strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const d = p.data, babyId = +req.params.babyId, id = +req.params.id;
  const [[cur]] = await db.query('SELECT weight_kg, height_cm, head_cm FROM checkups WHERE id = ? AND baby_id = ?', [id, babyId]);
  if (!cur) return res.status(404).json({ error: 'No encontrado' });
  const has = (k) => d[k] !== undefined ? d[k] : cur[k];
  if (has('weight_kg') == null && has('height_cm') == null && has('head_cm') == null) return res.status(400).json({ error: 'Anota al menos una medida.' });
  const sets = [], vals = [];
  for (const k of ['date', 'weight_kg', 'height_cm', 'head_cm', 'notes', 'next_checkup_date']) if (d[k] !== undefined) { sets.push(`${k} = ?`); vals.push(d[k] === '' ? null : d[k]); }
  if (sets.length) await db.query(`UPDATE checkups SET ${sets.join(', ')} WHERE id = ? AND baby_id = ?`, [...vals, id, babyId]);
  if (d.next_checkup_date) await upsertReminder(babyId, { title: d.next_title || 'Próximo control', due_date: d.next_checkup_date }, req.user.email);
  res.json({ ok: true });
}));

router.delete('/:babyId/checkups/:id', requireMembership(EDIT), wrap(async (req, res) => {
  await db.query('DELETE FROM checkups WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]);
  await db.query('INSERT INTO audit_log (user_id, action, entity, ip) VALUES (?, ?, ?, ?)', [req.user.id, 'checkup_delete', `baby:${+req.params.babyId}/checkup:${+req.params.id}`, req.ip]);
  res.json({ ok: true });
}));

// ---- Familia
router.get('/:babyId/members', requireMembership(), wrap(async (req, res) => {
  const [rows] = await db.query('SELECT u.id, u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.baby_id = ? ORDER BY FIELD(m.role, "owner", "editor", "viewer"), u.email', [+req.params.babyId]);
  res.json(rows);
}));

router.post('/:babyId/members', requireMembership(['owner']), wrap(async (req, res) => {
  const p = z.object({ email: z.string().email().toLowerCase(), role: z.enum(['editor', 'viewer']) }).safeParse(req.body);
  if (!p.success) return bad(res);
  const [[u]] = await db.query('SELECT id FROM users WHERE email = ?', [p.data.email]);
  if (!u) return res.status(404).json({ error: 'Esa persona aún no tiene cuenta. Pídele que se registre primero.' });
  await db.query('INSERT INTO memberships (user_id, baby_id, role) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE role = IF(role = "owner", role, VALUES(role))', [u.id, +req.params.babyId, p.data.role]);
  res.status(201).json({ ok: true });
}));

router.delete('/:babyId/members/:userId', requireMembership(['owner']), wrap(async (req, res) => {
  await db.query('DELETE FROM memberships WHERE baby_id = ? AND user_id = ? AND role <> "owner"', [+req.params.babyId, +req.params.userId]);
  res.json({ ok: true });
}));

// ---- Página pública (configuración del dueño)
router.get('/:babyId/public', requireMembership(), wrap(async (req, res) => {
  const [[pg]] = await db.query('SELECT slug, sections, active FROM public_pages WHERE baby_id = ?', [+req.params.babyId]);
  res.json(pg ? { slug: pg.slug, active: !!pg.active, sections: typeof pg.sections === 'string' ? JSON.parse(pg.sections) : pg.sections || {} } : { slug: null, active: false, sections: { growth: true } });
}));

router.put('/:babyId/public', requireMembership(['owner']), wrap(async (req, res) => {
  const p = z.object({ active: z.boolean(), sections: z.object({ growth: z.boolean() }) }).safeParse(req.body);
  if (!p.success) return bad(res);
  const id = +req.params.babyId;
  const [[pg]] = await db.query('SELECT slug FROM public_pages WHERE baby_id = ?', [id]);
  const slug = pg ? pg.slug : crypto.randomBytes(18).toString('base64url');
  await db.query('INSERT INTO public_pages (baby_id, slug, sections, active) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE sections = VALUES(sections), active = VALUES(active)',
    [id, slug, JSON.stringify(p.data.sections), p.data.active ? 1 : 0]);
  await db.query('INSERT INTO audit_log (user_id, action, entity, ip) VALUES (?, ?, ?, ?)', [req.user.id, p.data.active ? 'public_on' : 'public_off', `baby:${id}`, req.ip]);
  res.json({ slug, active: p.data.active, sections: p.data.sections });
}));

module.exports = router;
