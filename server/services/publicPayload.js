// Contenido de la página pública. Solo datos que el dueño activó, y nunca notas privadas ni el lugar del parto.
const db = require('../config/db');

const FLAGS = ['growth', 'birth', 'family', 'sleep', 'gallery'];
function normSections(raw) {
  const s = typeof raw === 'string' ? JSON.parse(raw) : raw || {};
  const out = Object.fromEntries(FLAGS.map(k => [k, !!s[k]]));
  out.message = typeof s.message === 'string' ? s.message.slice(0, 500) : '';
  return out;
}

const pad = (n) => String(n).padStart(2, '0');
const ms = (s) => Date.parse(s.replace(' ', 'T').slice(0, 16) + ':00Z');
const dayStr = (t) => new Date(t).toISOString().slice(0, 10);

// Promedios de los últimos 14 días completos (sin hoy), sin horarios ni notas
async function sleepSummary(babyId) {
  const now = new Date(), today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const first = dayStr(Date.parse(today + 'T00:00:00Z') - 14 * 864e5);
  const [rows] = await db.query('SELECT kind, start_at, end_at FROM sleep_sessions WHERE baby_id = ? AND end_at IS NOT NULL AND end_at >= ? ORDER BY start_at', [babyId, first + ' 00:00:00']);
  const per = {}; const nights = []; const naps = [];
  for (const r of rows) {
    const a = ms(r.start_at), b = ms(r.end_at);
    if (!(b > a)) continue;
    (r.kind === 'night' ? nights : naps).push({ a, b });
    for (let t = a; t < b;) {
      const d = dayStr(t), end = Math.min(b, Date.parse(d + 'T00:00:00Z') + 864e5);
      per[d] = per[d] || { night: 0, nap: 0 };
      per[d][r.kind] += (end - t) / 60000;
      t = end;
    }
  }
  const days = Object.keys(per).filter(d => d >= first && d < today);
  if (!days.length) return null;
  const sum = (f) => days.reduce((x, d) => x + f(per[d]), 0);
  const inWin = (x) => dayStr(x.a) >= first && dayStr(x.a) < today;
  const w = naps.filter(inWin);
  return {
    days: days.length,
    total_min: Math.round(sum(p => p.night + p.nap) / days.length),
    night_min: Math.round(sum(p => p.night) / days.length),
    naps_per_day: Math.round((w.length / days.length) * 10) / 10,
    nap_avg_min: w.length ? Math.round(w.reduce((x, n) => x + (n.b - n.a) / 60000, 0) / w.length) : null,
  };
}

async function build(babyId, rawSections) {
  const sections = normSections(rawSections);
  const [[baby]] = await db.query('SELECT name, birth_date, sex, cover_photo_id, birth_time, birth_weight_g, birth_length_cm, birth_head_cm, birth_gestation_weeks FROM babies WHERE id = ?', [babyId]);
  const [milestones] = await db.query(`SELECT m.id, m.date, m.title,
    (SELECT p.id FROM photos p WHERE p.milestone_id = m.id ORDER BY p.featured DESC, p.id LIMIT 1) AS photo_id
    FROM milestones m WHERE m.baby_id = ? AND m.is_public = 1 ORDER BY m.date DESC`, [babyId]);
  let growth = null;
  if (sections.growth) {
    const [[c]] = await db.query('SELECT date, weight_kg, height_cm, head_cm FROM checkups WHERE baby_id = ? ORDER BY date DESC, id DESC LIMIT 1', [babyId]);
    growth = c || {};
  }
  const extras = { message: sections.message || null, birth: null, family: null, gallery: null, sleep: null };
  if (sections.birth) {
    const has = baby.birth_time || baby.birth_weight_g || baby.birth_length_cm || baby.birth_head_cm || baby.birth_gestation_weeks;
    extras.birth = has ? {
      time: baby.birth_time ? String(baby.birth_time).slice(0, 5) : null, weight_g: baby.birth_weight_g,
      length_cm: baby.birth_length_cm == null ? null : +baby.birth_length_cm, head_cm: baby.birth_head_cm == null ? null : +baby.birth_head_cm, gestation_weeks: baby.birth_gestation_weeks,
    } : {};
  }
  if (sections.family) {
    const [rel] = await db.query('SELECT id, relation, name, sex, photo_file IS NOT NULL AS has_photo FROM relatives WHERE baby_id = ? ORDER BY id', [babyId]);
    extras.family = rel.map(r => ({ id: r.id, relation: r.relation, name: r.name, sex: r.sex, has_photo: !!r.has_photo }));
  }
  if (sections.gallery) {
    const [ph] = await db.query(`SELECT p.id, m.title FROM photos p JOIN milestones m ON m.id = p.milestone_id
      WHERE p.baby_id = ? AND m.is_public = 1 ORDER BY m.date DESC, p.featured DESC, p.id LIMIT 120`, [babyId]);
    extras.gallery = ph.map(p => ({ id: p.id, title: p.title }));
  }
  if (sections.sleep) extras.sleep = await sleepSummary(babyId) || {};
  const { birth_time, birth_weight_g, birth_length_cm, birth_head_cm, birth_gestation_weeks, ...pub } = baby;
  return { baby: pub, milestones, growth, extras };
}

module.exports = { build, normSections };
