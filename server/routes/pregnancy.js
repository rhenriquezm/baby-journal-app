const router = require('express').Router({ mergeParams: true });
const { z } = require('zod');
const db = require('../config/db');
const { requireAuth, requireMembership } = require('../middleware/auth');

router.use(requireAuth);
const EDIT = ['owner', 'editor'];
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const bad = (res, msg = 'Datos inválidos') => res.status(400).json({ error: msg });

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(Date.parse(v + 'T00:00:00Z')));
const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).nullish();
const stamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/);
const text = (max) => z.string().trim().max(max).nullish();
const dec = (max) => z.number().positive().max(max).nullish();
const nul = (v) => (v === undefined || v === '' ? null : v);
const dt = (s) => s.replace('T', ' ') + ':00';
const stampOut = (v) => String(v).replace(' ', 'T').slice(0, 16);
const n = (v) => (v == null ? null : +v);

// Fecha probable de parto = 40 semanas desde la última regla
const addDays = (day, k) => new Date(Date.parse(day + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);

const VISIT_KINDS = ['control', 'ecografia', 'examen', 'otro'];
const MOODS = ['feliz', 'tranquila', 'cansada', 'ansiosa', 'sensible', 'con_nauseas'];
const GROUPS = ['mama', 'bebe', 'documentos'];

const schemas = {
  visits: z.object({ date, time: hour, kind: z.enum(VISIT_KINDS), title: text(160), place: text(160), notes: text(2000) }).strict(),
  measures: z.object({ date, weight_kg: dec(250), belly_cm: dec(200), bp: z.string().regex(/^\d{2,3}\/\d{2,3}$/).or(z.literal('')).nullish(), notes: text(500) }).strict()
    .refine(d => d.weight_kg || d.belly_cm || d.bp),
  entries: z.object({ date, mood: z.enum(MOODS).or(z.literal('')).nullish(), symptoms: text(300), note: text(5000) }).strict()
    .refine(d => d.mood || d.symptoms || d.note),
  kicks: z.object({ started: stamp, minutes: z.number().int().min(1).max(600), count: z.number().int().min(0).max(500) }).strict(),
  contractions: z.object({ start: stamp, seconds: z.number().int().min(5).max(900) }).strict(),
  bag: z.object({ grp: z.enum(GROUPS), item: z.string().trim().min(1).max(160), done: z.boolean().optional() }).strict(),
};

// tabla, columnas (cliente → columna), conversión al guardar y al leer
const T = {
  visits: { table: 'pregnancy_visits', cols: ['date', 'time', 'kind', 'title', 'place', 'notes'], order: 'date, time, id',
    inn: (d) => ({ ...d, time: d.time || null, title: nul(d.title), place: nul(d.place), notes: nul(d.notes) }),
    out: (r) => ({ id: r.id, date: r.date, time: r.time ? String(r.time).slice(0, 5) : null, kind: r.kind, title: r.title, place: r.place, notes: r.notes }) },
  measures: { table: 'pregnancy_measures', cols: ['date', 'weight_kg', 'belly_cm', 'bp', 'notes'], order: 'date, id',
    inn: (d) => ({ ...d, weight_kg: nul(d.weight_kg), belly_cm: nul(d.belly_cm), bp: nul(d.bp), notes: nul(d.notes) }),
    out: (r) => ({ id: r.id, date: r.date, weight_kg: n(r.weight_kg), belly_cm: n(r.belly_cm), bp: r.bp, notes: r.notes }) },
  entries: { table: 'pregnancy_entries', cols: ['date', 'mood', 'symptoms', 'note'], order: 'date DESC, id DESC', limit: 300,
    inn: (d) => ({ ...d, mood: nul(d.mood), symptoms: nul(d.symptoms), note: nul(d.note) }),
    out: (r) => ({ id: r.id, date: r.date, mood: r.mood, symptoms: r.symptoms, note: r.note }) },
  kicks: { table: 'pregnancy_kicks', cols: ['started_at', 'minutes', 'count'], order: 'started_at DESC', limit: 60,
    inn: (d) => ({ started_at: dt(d.started), minutes: d.minutes, count: d.count }),
    out: (r) => ({ id: r.id, started: stampOut(r.started_at), minutes: r.minutes, count: r.count }) },
  contractions: { table: 'pregnancy_contractions', cols: ['start_at', 'seconds'], order: 'start_at DESC', limit: 200,
    inn: (d) => ({ start_at: dt(d.start), seconds: d.seconds }),
    out: (r) => ({ id: r.id, start: stampOut(r.start_at), seconds: r.seconds }) },
  bag: { table: 'pregnancy_bag', cols: ['grp', 'item', 'done'], order: 'FIELD(grp, "mama", "bebe", "documentos"), id',
    inn: (d) => ({ grp: d.grp, item: d.item, done: d.done ? 1 : 0 }),
    out: (r) => ({ id: r.id, grp: r.grp, item: r.item, done: !!r.done }) },
};
const list = async (k, babyId) => {
  const t = T[k];
  const [rows] = await db.query(`SELECT id, ${t.cols.join(', ')} FROM ${t.table} WHERE baby_id = ? ORDER BY ${t.order}${t.limit ? ` LIMIT ${t.limit}` : ''}`, [babyId]);
  return rows.map(t.out);
};

router.get('/', requireMembership(), wrap(async (req, res) => {
  const id = +req.params.babyId;
  const [[p]] = await db.query('SELECT due_date, lmp_date, pre_weight_kg FROM pregnancies WHERE baby_id = ?', [id]);
  const [[b]] = await db.query('SELECT born, birth_date FROM babies WHERE id = ?', [id]);
  const [belly] = await db.query('SELECT id, belly_date FROM photos WHERE baby_id = ? AND belly_date IS NOT NULL ORDER BY belly_date, id', [id]);
  const out = { born: !!b.born, birth_date: b.birth_date, pregnancy: p ? { ...p, pre_weight_kg: n(p.pre_weight_kg) } : null, belly };
  if (p) for (const k of Object.keys(T)) out[k] = await list(k, id);
  res.json(out);
}));

// Crear o actualizar los datos del embarazo
router.put('/', requireMembership(EDIT), wrap(async (req, res) => {
  const s = z.object({ due_date: date.nullish(), lmp_date: date.nullish(), pre_weight_kg: dec(250) }).strict().safeParse(req.body);
  if (!s.success || (!s.data.due_date && !s.data.lmp_date)) return bad(res, 'Indica la fecha probable de parto o la fecha de la última regla.');
  const due = s.data.due_date || addDays(s.data.lmp_date, 280);
  await db.query('INSERT INTO pregnancies (baby_id, due_date, lmp_date, pre_weight_kg) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE due_date = VALUES(due_date), lmp_date = VALUES(lmp_date), pre_weight_kg = VALUES(pre_weight_kg)',
    [+req.params.babyId, due, s.data.due_date ? null : s.data.lmp_date, nul(s.data.pre_weight_kg)]);
  res.json({ ok: true, due_date: due });
}));

// ¡Nació! El bebé pasa a llevar su diario normal con la fecha real
router.post('/born', requireMembership(EDIT), wrap(async (req, res) => {
  const s = z.object({ birth_date: date }).strict().safeParse(req.body);
  if (!s.success) return bad(res);
  if (s.data.birth_date > addDays(new Date().toISOString().slice(0, 10), 1)) return bad(res, 'La fecha de nacimiento no puede estar en el futuro.');
  const [r] = await db.query('UPDATE babies SET born = 1, birth_date = ? WHERE id = ?', [s.data.birth_date, +req.params.babyId]);
  res.json({ ok: !!r.affectedRows });
}));

router.delete('/contractions', requireMembership(EDIT), wrap(async (req, res) => {
  await db.query('DELETE FROM pregnancy_contractions WHERE baby_id = ?', [+req.params.babyId]);
  res.json({ ok: true });
}));

// Lista del bolso: varios ítems de una vez
router.post('/bag/bulk', requireMembership(EDIT), wrap(async (req, res) => {
  const s = z.object({ items: z.array(z.object({ grp: z.enum(GROUPS), item: z.string().trim().min(1).max(160) }).strict()).min(1).max(80) }).strict().safeParse(req.body);
  if (!s.success) return bad(res);
  const id = +req.params.babyId;
  const [[{ c }]] = await db.query('SELECT COUNT(*) AS c FROM pregnancy_bag WHERE baby_id = ?', [id]);
  if (c + s.data.items.length > 200) return bad(res, 'La lista admite hasta 200 elementos.');
  await db.query('INSERT INTO pregnancy_bag (baby_id, grp, item) VALUES ?', [s.data.items.map(i => [id, i.grp, i.item])]);
  res.status(201).json({ ok: true });
}));

for (const k of Object.keys(T)) {
  const t = T[k];
  const parse = (body) => { const p = schemas[k].safeParse(body); return p.success ? t.inn(p.data) : null; };
  router.post(`/${k}`, requireMembership(EDIT), wrap(async (req, res) => {
    const d = parse(req.body); if (!d) return bad(res);
    const id = +req.params.babyId;
    const [[p]] = await db.query('SELECT 1 AS x FROM pregnancies WHERE baby_id = ?', [id]);
    if (!p) return bad(res, 'Primero configura el embarazo.');
    const [[{ c }]] = await db.query(`SELECT COUNT(*) AS c FROM ${t.table} WHERE baby_id = ?`, [id]);
    if (c >= 2000) return bad(res, 'Se alcanzó el máximo de registros.');
    const [r] = await db.query(`INSERT INTO ${t.table} (baby_id, ${t.cols.join(', ')}) VALUES (?, ${t.cols.map(() => '?').join(', ')})`, [id, ...t.cols.map(c2 => d[c2])]);
    res.status(201).json({ id: r.insertId });
  }));
  router.patch(`/${k}/:id`, requireMembership(EDIT), wrap(async (req, res) => {
    const body = k === 'bag' && Object.keys(req.body || {}).length === 1 && 'done' in req.body ? z.object({ done: z.boolean() }).safeParse(req.body) : null;
    if (body) {
      if (!body.success) return bad(res);
      const [r] = await db.query('UPDATE pregnancy_bag SET done = ? WHERE id = ? AND baby_id = ?', [body.data.done ? 1 : 0, +req.params.id, +req.params.babyId]);
      return r.affectedRows ? res.json({ ok: true }) : res.status(404).json({ error: 'No encontrado' });
    }
    const d = parse(req.body); if (!d) return bad(res);
    const [r] = await db.query(`UPDATE ${t.table} SET ${t.cols.map(c2 => `${c2} = ?`).join(', ')} WHERE id = ? AND baby_id = ?`, [...t.cols.map(c2 => d[c2]), +req.params.id, +req.params.babyId]);
    r.affectedRows ? res.json({ ok: true }) : res.status(404).json({ error: 'No encontrado' });
  }));
  router.delete(`/${k}/:id`, requireMembership(EDIT), wrap(async (req, res) => {
    const [r] = await db.query(`DELETE FROM ${t.table} WHERE id = ? AND baby_id = ?`, [+req.params.id, +req.params.babyId]);
    r.affectedRows ? res.json({ ok: true }) : res.status(404).json({ error: 'No encontrado' });
  }));
}

module.exports = router;
