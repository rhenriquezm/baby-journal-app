const router = require('express').Router();
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../config/db');
const { sendReminder } = require('../services/mailer');
const storage = require('../services/storage');
const { build: buildPublic, normSections, availability } = require('../services/publicPayload');
const { requireAuth, requireMembership } = require('../middleware/auth');

router.use(requireAuth);

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal(''));
const num = (max) => z.number().positive().max(max).nullish();
const EDIT = ['owner', 'editor'];
const bad = (res) => res.status(400).json({ error: 'Datos inválidos' });
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

// ---- Bebés
router.get('/', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT b.id, b.name, b.birth_date, b.born, b.sex, m.role, EXISTS(SELECT 1 FROM pregnancies p WHERE p.baby_id = b.id) AS has_pregnancy FROM babies b JOIN memberships m ON m.baby_id = b.id WHERE m.user_id = ? ORDER BY b.id', [req.user.id]);
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  const p = z.object({ name: z.string().trim().min(1).max(120), birth_date: date.nullish(), sex: z.enum(['f', 'm']).nullish(), pregnant: z.boolean().optional(), due_date: date.nullish(), lmp_date: date.nullish() }).safeParse(req.body);
  if (!p.success) return bad(res);
  // Bebé que aún no nace: se guarda la fecha probable de parto y la de nacimiento queda provisoria hasta que nazca
  const addDays = (day, k) => new Date(Date.parse(day + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  const due = p.data.pregnant ? (p.data.due_date || (p.data.lmp_date && addDays(p.data.lmp_date, 280))) : null;
  if (p.data.pregnant && !due) return res.status(400).json({ error: 'Indica la fecha probable de parto o la de la última regla.' });
  if (!p.data.pregnant && !p.data.birth_date) return bad(res);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query('INSERT INTO babies (name, birth_date, born, sex) VALUES (?, ?, ?, ?)', [p.data.name, due || p.data.birth_date, p.data.pregnant ? 0 : 1, p.data.sex ?? null]);
    if (p.data.pregnant) await conn.query('INSERT INTO pregnancies (baby_id, due_date, lmp_date) VALUES (?, ?, ?)', [r.insertId, due, p.data.due_date ? null : p.data.lmp_date]);
    await conn.query("INSERT INTO memberships (user_id, baby_id, role) VALUES (?, ?, 'owner')", [req.user.id, r.insertId]);
    await conn.commit();
    res.status(201).json({ id: r.insertId, name: p.data.name, birth_date: due || p.data.birth_date, born: p.data.pregnant ? 0 : 1, role: 'owner' });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

// Eliminar un bebé y todo su diario (solo el dueño). Se pide el nombre exacto para evitar borrados por error.
router.delete('/:babyId', requireMembership(['owner']), wrap(async (req, res) => {
  const id = +req.params.babyId;
  const [[b]] = await db.query('SELECT name FROM babies WHERE id = ?', [id]);
  if (!b) return res.status(404).json({ error: 'No encontrado' });
  if (typeof req.body?.confirm !== 'string' || req.body.confirm.trim() !== b.name) return res.status(400).json({ error: 'Escribe el nombre exacto del bebé para confirmar.' });
  const [photos] = await db.query('SELECT file FROM photos WHERE baby_id = ?', [id]);
  const [rels] = await db.query('SELECT photo_file FROM relatives WHERE baby_id = ? AND photo_file IS NOT NULL', [id]);
  await db.query('DELETE FROM babies WHERE id = ?', [id]);   // el resto (hitos, sueño, blog, embarazo…) se borra en cascada
  for (const f of [...photos.map(p => p.file), ...rels.map(r => r.photo_file)]) await storage.remove(f).catch(() => {});
  res.json({ ok: true });
}));

// ---- Hitos
router.get('/:babyId/milestones', requireMembership(), wrap(async (req, res) => {
  const [rows] = await db.query('SELECT id, date, title, note, category, is_public, is_favorite FROM milestones WHERE baby_id = ? ORDER BY date DESC, id DESC', [+req.params.babyId]);
  res.json(rows);
}));

router.post('/:babyId/milestones', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({ date, title: z.string().trim().min(1).max(200), note: z.string().max(5000).nullish(), category: z.string().max(60).nullish() }).safeParse(req.body);
  if (!p.success) return bad(res);
  const d = p.data;
  const [r] = await db.query('INSERT INTO milestones (baby_id, date, title, note, category) VALUES (?, ?, ?, ?, ?)', [+req.params.babyId, d.date, d.title, d.note ?? null, d.category ?? null]);
  res.status(201).json({ id: r.insertId, ...d, is_public: 0, is_favorite: 0 });
}));

// Editar un hito. Título, fecha, nota y categoría: dueño y editores. Visibilidad pública: solo el dueño.
router.patch('/:babyId/milestones/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({
    date: date.optional(), title: z.string().trim().min(1).max(200).optional(),
    note: z.string().max(5000).nullish(), category: z.string().max(60).nullish(), is_public: z.boolean().optional(), is_favorite: z.boolean().optional(),
  }).strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const d = p.data;
  if (d.is_public !== undefined && req.role !== 'owner') return res.status(403).json({ error: 'Solo el dueño puede cambiar lo que es público' });
  if (d.is_favorite !== undefined && req.role !== 'owner') return res.status(403).json({ error: 'Solo el dueño puede elegir los favoritos' });
  const sets = [], vals = [];
  for (const k of ['date', 'title', 'note', 'category']) if (d[k] !== undefined) { sets.push(`${k} = ?`); vals.push(d[k] === '' ? null : d[k]); }
  if (d.is_public !== undefined) { sets.push('is_public = ?'); vals.push(d.is_public ? 1 : 0); }
  if (d.is_favorite !== undefined) { sets.push('is_favorite = ?'); vals.push(d.is_favorite ? 1 : 0); }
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

// ---- Próximos controles (cada uno con su aviso por correo)
const MAX_REMINDERS = 20;
const toReminder = (r) => ({
  id: r.id, checkup_id: r.checkup_id, title: r.title, due_date: r.due_date, due_time: r.due_time ? String(r.due_time).slice(0, 5) : null, notes: r.notes || '', enabled: !!r.enabled,
  days_before: r.days_before.split(',').map(Number).filter(n => !Number.isNaN(n)),
  recipients: r.recipients.split(',').filter(Boolean),
});
const listReminders = async (babyId) => {
  const [rows] = await db.query('SELECT id, checkup_id, title, due_date, due_time, notes, days_before, recipients, enabled FROM reminders WHERE baby_id = ? AND sent_at IS NULL ORDER BY due_date, due_time, id', [babyId]);
  return rows.map(toReminder);
};
const getReminder = async (babyId, id) => {
  const [[r]] = await db.query('SELECT id, checkup_id, title, due_date, due_time, notes, days_before, recipients, enabled FROM reminders WHERE id = ? AND baby_id = ?', [id, babyId]);
  return r ? toReminder(r) : null;
};
const reminderBody = z.object({
  enabled: z.boolean(), title: z.string().trim().min(1).max(200), due_date: date, due_time: hour.nullish(), notes: z.string().trim().max(3000).nullish(),
  days_before: z.array(z.number().int().min(0).max(90)).max(6),
  recipients: z.array(z.string().email().max(255)).min(1).max(10),
});
const reminderCols = (d) => ({
  title: d.title, due_date: d.due_date, due_time: d.due_time || null, notes: d.notes || null, enabled: d.enabled ? 1 : 0,
  days_before: [...new Set(d.days_before)].sort((a, b) => b - a).join(',') || '1', recipients: [...new Set(d.recipients)].join(','),
});
// Un aviso ligado a un control (se crea o se mueve junto con él)
async function syncCheckupReminder(babyId, checkupId, nextDate, title, defaultEmail) {
  const [[cur]] = await db.query('SELECT id FROM reminders WHERE baby_id = ? AND checkup_id = ? AND sent_at IS NULL ORDER BY id DESC LIMIT 1', [babyId, checkupId]);
  if (!nextDate) { if (cur) await db.query('DELETE FROM reminders WHERE id = ?', [cur.id]); return; }
  if (cur) await db.query('UPDATE reminders SET due_date = ?, title = COALESCE(?, title) WHERE id = ?', [nextDate, title || null, cur.id]);
  else await db.query('INSERT INTO reminders (baby_id, checkup_id, title, due_date, days_before, recipients, enabled) VALUES (?, ?, ?, ?, ?, ?, 1)',
    [babyId, checkupId, title || 'Próximo control', nextDate, '7,1', defaultEmail]);
}

router.get('/:babyId/reminders', requireMembership(), wrap(async (req, res) => {
  res.json(await listReminders(+req.params.babyId));
}));

router.post('/:babyId/reminders', requireMembership(EDIT), wrap(async (req, res) => {
  const p = reminderBody.strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const babyId = +req.params.babyId;
  if ((await listReminders(babyId)).length >= MAX_REMINDERS) return res.status(400).json({ error: `Puedes tener hasta ${MAX_REMINDERS} controles programados.` });
  const c = reminderCols(p.data);
  const [r] = await db.query('INSERT INTO reminders (baby_id, title, due_date, due_time, notes, days_before, recipients, enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [babyId, c.title, c.due_date, c.due_time, c.notes, c.days_before, c.recipients, c.enabled]);
  res.status(201).json(await getReminder(babyId, r.insertId));
}));

router.put('/:babyId/reminders/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const p = reminderBody.strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const babyId = +req.params.babyId, id = +req.params.id;
  const c = reminderCols(p.data);
  // Si se cambia la fecha, los avisos ya enviados dejan de valer para la nueva fecha
  const prev = await getReminder(babyId, id);
  if (!prev) return res.status(404).json({ error: 'No encontrado' });
  await db.query('UPDATE reminders SET title = ?, due_date = ?, due_time = ?, notes = ?, days_before = ?, recipients = ?, enabled = ?, sent_at = NULL WHERE id = ? AND baby_id = ?',
    [c.title, c.due_date, c.due_time, c.notes, c.days_before, c.recipients, c.enabled, id, babyId]);
  if (prev.due_date !== c.due_date) await db.query('DELETE FROM reminder_sends WHERE reminder_id = ?', [id]);
  res.json(await getReminder(babyId, id));
}));

router.delete('/:babyId/reminders/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const [r] = await db.query('DELETE FROM reminders WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]);
  if (!r.affectedRows) return res.status(404).json({ error: 'No encontrado' });
  res.json({ ok: true });
}));

router.post('/:babyId/reminders/:id/test', requireMembership(EDIT), wrap(async (req, res) => {
  const r = await getReminder(+req.params.babyId, +req.params.id);
  if (!r) return res.status(404).json({ error: 'No encontrado' });
  const [[b]] = await db.query('SELECT name FROM babies WHERE id = ?', [+req.params.babyId]);
  const left = Math.round((new Date(r.due_date + 'T00:00:00') - new Date(new Date().toDateString())) / 864e5);
  try { await sendReminder(req.user.email, { babyName: b.name, title: r.title, dueDate: r.due_date, dueTime: r.due_time, notes: r.notes, daysLeft: left, babyId: +req.params.babyId, test: true }); }
  catch (e) { console.error(e); return res.status(502).json({ error: 'No se pudo enviar: revisa la configuración SMTP' }); }
  res.json({ ok: true });
}));

// ---- Controles
router.get('/:babyId/checkups', requireMembership(), wrap(async (req, res) => {
  const [rows] = await db.query('SELECT id, date, time, weight_kg, height_cm, head_cm, notes, next_checkup_date FROM checkups WHERE baby_id = ? ORDER BY date DESC, time DESC, id DESC', [+req.params.babyId]);
  res.json(rows.map(r => ({ ...r, time: r.time ? String(r.time).slice(0, 5) : null, weight_kg: r.weight_kg && +r.weight_kg, height_cm: r.height_cm && +r.height_cm, head_cm: r.head_cm && +r.head_cm })));
}));

router.post('/:babyId/checkups', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({ date, time: hour.nullish(), weight_kg: num(30), height_cm: num(150), head_cm: num(70), notes: z.string().max(5000).nullish(),
    next_checkup_date: date.nullish(), next_title: z.string().trim().max(200).nullish() }).safeParse(req.body);
  if (!p.success) return bad(res);
  const d = p.data, babyId = +req.params.babyId;
  const [r] = await db.query('INSERT INTO checkups (baby_id, date, time, weight_kg, height_cm, head_cm, notes, next_checkup_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [babyId, d.date, d.time || null, d.weight_kg ?? null, d.height_cm ?? null, d.head_cm ?? null, d.notes ?? null, d.next_checkup_date ?? null]);
  if (d.next_checkup_date) await syncCheckupReminder(babyId, r.insertId, d.next_checkup_date, d.next_title, req.user.email);
  res.status(201).json({ id: r.insertId });
}));

router.patch('/:babyId/checkups/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({ date: date.optional(), time: hour.nullish(), weight_kg: num(30), height_cm: num(150), head_cm: num(70), notes: z.string().max(5000).nullish(),
    next_checkup_date: date.nullish(), next_title: z.string().trim().max(200).nullish() }).strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const d = p.data, babyId = +req.params.babyId, id = +req.params.id;
  const [[cur]] = await db.query('SELECT weight_kg, height_cm, head_cm FROM checkups WHERE id = ? AND baby_id = ?', [id, babyId]);
  if (!cur) return res.status(404).json({ error: 'No encontrado' });
  const has = (k) => d[k] !== undefined ? d[k] : cur[k];
  if (has('weight_kg') == null && has('height_cm') == null && has('head_cm') == null) return res.status(400).json({ error: 'Anota al menos una medida.' });
  const sets = [], vals = [];
  for (const k of ['date', 'time', 'weight_kg', 'height_cm', 'head_cm', 'notes', 'next_checkup_date']) if (d[k] !== undefined) { sets.push(`${k} = ?`); vals.push(d[k] === '' ? null : d[k]); }
  if (sets.length) await db.query(`UPDATE checkups SET ${sets.join(', ')} WHERE id = ? AND baby_id = ?`, [...vals, id, babyId]);
  if (d.next_checkup_date !== undefined) await syncCheckupReminder(babyId, id, d.next_checkup_date || null, d.next_title, req.user.email);
  res.json({ ok: true });
}));

router.delete('/:babyId/checkups/:id', requireMembership(EDIT), wrap(async (req, res) => {
  await db.query('DELETE FROM checkups WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]);
  await db.query('INSERT INTO audit_log (user_id, action, entity, ip) VALUES (?, ?, ?, ?)', [req.user.id, 'checkup_delete', `baby:${+req.params.babyId}/checkup:${+req.params.id}`, req.ip]);
  res.json({ ok: true });
}));

// ---- Sobre el bebé: datos del nacimiento y familiares
const BIRTH_COLS = ['birth_place', 'birth_time', 'birth_weight_g', 'birth_length_cm', 'birth_head_cm', 'birth_gestation_weeks', 'birth_notes'];
const RELATIONS = ['madre', 'padre', 'abuela_materna', 'abuelo_materno', 'abuela_paterna', 'abuelo_paterno', 'hermano', 'tio', 'padrino', 'madrina', 'otro'];
const relOrder = (r) => RELATIONS.indexOf(r);

router.get('/:babyId/story', requireMembership(), wrap(async (req, res) => {
  const id = +req.params.babyId;
  const [[b]] = await db.query(`SELECT ${BIRTH_COLS.join(', ')} FROM babies WHERE id = ?`, [id]);
  const [rel0] = await db.query('SELECT id, relation, name, note, sex, photo_file FROM relatives WHERE baby_id = ? ORDER BY id', [id]);
  const rel = rel0.map(({ photo_file, ...r }) => ({ ...r, photo_v: photo_file ? photo_file.slice(0, 8) : null }));
  rel.sort((a, c) => relOrder(a.relation) - relOrder(c.relation) || a.id - c.id);
  res.json({
    birth: { ...b, birth_time: b.birth_time ? String(b.birth_time).slice(0, 5) : null, birth_length_cm: b.birth_length_cm && +b.birth_length_cm, birth_head_cm: b.birth_head_cm && +b.birth_head_cm },
    relatives: rel,
  });
}));

router.put('/:babyId/birth', requireMembership(EDIT), wrap(async (req, res) => {
  const p = z.object({
    birth_place: z.string().trim().max(200).nullish(),
    birth_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullish(),
    birth_weight_g: z.number().int().min(300).max(7000).nullish(),
    birth_length_cm: z.number().min(20).max(70).nullish(),
    birth_head_cm: z.number().min(20).max(50).nullish(),
    birth_gestation_weeks: z.number().int().min(22).max(45).nullish(),
    birth_notes: z.string().trim().max(5000).nullish(),
  }).strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const vals = BIRTH_COLS.map(k => p.data[k] === undefined || p.data[k] === '' ? null : p.data[k]);
  await db.query(`UPDATE babies SET ${BIRTH_COLS.map(k => `${k} = ?`).join(', ')} WHERE id = ?`, [...vals, +req.params.babyId]);
  res.json({ ok: true });
}));

const relative = z.object({ relation: z.enum(RELATIONS), name: z.string().trim().min(1).max(160), note: z.string().trim().max(1000).nullish(), sex: z.enum(['f', 'm']).nullish() });

router.post('/:babyId/relatives', requireMembership(EDIT), wrap(async (req, res) => {
  const p = relative.strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const [r] = await db.query('INSERT INTO relatives (baby_id, relation, name, note, sex) VALUES (?, ?, ?, ?, ?)', [+req.params.babyId, p.data.relation, p.data.name, p.data.note || null, p.data.sex || null]);
  res.status(201).json({ id: r.insertId });
}));

router.patch('/:babyId/relatives/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const p = relative.strict().safeParse(req.body);
  if (!p.success) return bad(res);
  const [r] = await db.query('UPDATE relatives SET relation = ?, name = ?, note = ?, sex = ? WHERE id = ? AND baby_id = ?', [p.data.relation, p.data.name, p.data.note || null, p.data.sex || null, +req.params.id, +req.params.babyId]);
  if (!r.affectedRows) return res.status(404).json({ error: 'No encontrado' });
  res.json({ ok: true });
}));

router.delete('/:babyId/relatives/:id', requireMembership(EDIT), wrap(async (req, res) => {
  const [[r]] = await db.query('SELECT photo_file FROM relatives WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]);
  await db.query('DELETE FROM relatives WHERE id = ? AND baby_id = ?', [+req.params.id, +req.params.babyId]);
  if (r?.photo_file) await storage.remove(r.photo_file).catch(() => {});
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
  res.json(pg ? { slug: pg.slug, active: !!pg.active, sections: normSections(pg.sections) } : { slug: null, active: false, sections: { ...normSections({}), growth: true } });
}));

// Vista previa para el dueño: el mismo contenido que verá el público, aunque la página esté pausada
router.get('/:babyId/public/preview', requireMembership(), wrap(async (req, res) => {
  const [[pg]] = await db.query('SELECT sections FROM public_pages WHERE baby_id = ?', [+req.params.babyId]);
  res.json({ ...(await buildPublic(+req.params.babyId, pg ? pg.sections : { growth: true })), stats: await availability(+req.params.babyId) });
}));

const sectionsSchema = z.object({ growth: z.boolean(), blog: z.boolean().default(false), birth: z.boolean().default(false), family: z.boolean().default(false), sleep: z.boolean().default(false), gallery: z.boolean().default(false), message: z.string().trim().max(500).default('') }).strict();
router.put('/:babyId/public', requireMembership(['owner']), wrap(async (req, res) => {
  const p = z.object({ active: z.boolean(), sections: sectionsSchema }).safeParse(req.body);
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
