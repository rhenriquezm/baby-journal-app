// Contenido de la página pública. Solo datos que el dueño activó, y nunca notas privadas ni el lugar del parto.
const db = require('../config/db');

const { excerpt, parseTags, tagLike } = require('./blogText');
const { loadFrames } = require('./frame');
const FLAGS = ['growth', 'birth', 'family', 'sleep', 'gallery', 'blog'];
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

// Entradas visibles en la página pública: publicadas y marcadas como públicas. Nunca devuelve el cuerpo completo ni is_featured.
const POST_PUBLIC = "p.baby_id = ? AND p.status = 'published' AND p.is_public = 1";
const HOME_POSTS = 6;
async function shapePosts(rows, excerptLen) {
  const frames = await loadFrames(db, rows.map(r => r.cover_ok || r.first_photo));
  return rows.map(r => { const cid = r.cover_ok || r.first_photo || null; return { id: r.id, title: r.title, post_date: String(r.post_date).slice(0, 10), tags: parseTags(r.tags), excerpt: excerpt(r.body, excerptLen), likes: +r.likes || 0, cover_id: cid, cover_frame: frames[cid] || null }; });
}
const POST_COLS = `p.id, p.title, LEFT(p.body, 2000) AS body, p.post_date, p.tags,
      (SELECT COUNT(*) FROM blog_post_likes l WHERE l.post_id = p.id) AS likes,
      (SELECT ph.id FROM photos ph WHERE ph.id = p.cover_photo_id AND ph.post_id = p.id) AS cover_ok,
      (SELECT ph.id FROM photos ph WHERE ph.post_id = p.id ORDER BY ph.id LIMIT 1) AS first_photo`;
// Lista con límite/desplazamiento y etiqueta opcional (los valores ya vienen validados)
async function publicPosts(babyId, { limit, offset = 0, tag = '' }) {
  const where = [POST_PUBLIC], args = [babyId];
  if (tag) { where.push('p.tags LIKE ?'); args.push(tagLike(tag)); }
  const [rows] = await db.query(`SELECT ${POST_COLS} FROM blog_posts p WHERE ${where.join(' AND ')} ORDER BY p.post_date DESC, p.id DESC LIMIT ? OFFSET ?`, [...args, limit, offset]);
  const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM blog_posts p WHERE ${where.join(' AND ')}`, args);
  return { items: await shapePosts(rows, 170), total };
}
// Portada: las destacadas primero y se completa con las más recientes; se muestran por fecha
async function homePosts(babyId) {
  const [rows] = await db.query(`SELECT ${POST_COLS} FROM blog_posts p WHERE ${POST_PUBLIC} ORDER BY p.is_featured DESC, p.post_date DESC, p.id DESC LIMIT ?`, [babyId, HOME_POSTS]);
  rows.sort((a, b) => (String(b.post_date) > String(a.post_date) ? 1 : String(b.post_date) < String(a.post_date) ? -1 : b.id - a.id));
  return shapePosts(rows, 120);
}
// Etiquetas de las entradas públicas con su cantidad
async function publicTags(babyId) {
  const [tr] = await db.query(`SELECT p.tags FROM blog_posts p WHERE ${POST_PUBLIC} AND p.tags IS NOT NULL LIMIT 1000`, [babyId]);
  const counts = new Map();
  for (const r of tr) for (const x of parseTags(r.tags)) counts.set(x, (counts.get(x) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 30).map(([name, n]) => ({ name, n }));
}

// Portada propia del blog con su encuadre (null si no hay)
async function blogCover(babyId) {
  const [[b]] = await db.query('SELECT blog_cover_photo_id AS id FROM babies WHERE id = ?', [babyId]);
  if (!b || !b.id) return null;
  const fr = await loadFrames(db, [b.id]);
  return fr[b.id] ? { id: b.id, frame: fr[b.id] } : null;
}

// Hitos que el dueño marcó como públicos, con todas sus fotos (la destacada primero). Nunca incluye campos privados.
const HOME_MILESTONES = 6;
async function publicMilestones(babyId) {
  const [rows] = await db.query(`SELECT m.id, m.date, m.title, m.note, m.category, m.is_favorite,
    (SELECT p.id FROM photos p WHERE p.milestone_id = m.id ORDER BY p.featured DESC, p.id LIMIT 1) AS photo_id
    FROM milestones m WHERE m.baby_id = ? AND m.is_public = 1 ORDER BY m.date DESC, m.id DESC`, [babyId]);
  if (rows.length) {
    const [mp] = await db.query('SELECT id, milestone_id FROM photos WHERE milestone_id IN (?) ORDER BY featured DESC, id', [rows.map(m => m.id)]);
    for (const m of rows) { m.is_favorite = !!m.is_favorite; m.date = String(m.date).slice(0, 10); m.photos = mp.filter(x => x.milestone_id === m.id).map(x => x.id); }
  }
  return rows;
}

async function build(babyId, rawSections) {
  const sections = normSections(rawSections);
  const [[baby]] = await db.query('SELECT name, birth_date, sex, cover_photo_id, birth_time, birth_weight_g, birth_length_cm, birth_head_cm, birth_gestation_weeks FROM babies WHERE id = ?', [babyId]);
  const all = await publicMilestones(babyId);
  // Portada: favoritos marcados primero (hasta HOME_MILESTONES) y se completa con los más recientes; se muestran por fecha
  const favs = all.filter(m => m.is_favorite).slice(0, HOME_MILESTONES);
  const chosen = new Set(favs.map(m => m.id));
  const picked = [...favs, ...all.filter(m => !chosen.has(m.id)).slice(0, HOME_MILESTONES - favs.length)];
  const milestones = all.filter(m => picked.includes(m)).map(({ is_favorite, ...m }) => m);
  const milestonesTotal = all.length;
  let growth = null;
  if (sections.growth) {
    const [[c]] = await db.query('SELECT date, weight_kg, height_cm, head_cm FROM checkups WHERE baby_id = ? ORDER BY date DESC, id DESC LIMIT 1', [babyId]);
    growth = c || {};
  }
  const extras = { message: sections.message || null, birth: null, family: null, gallery: null, sleep: null, blog: null };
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
  if (sections.blog) {
    const [[{ total }]] = await db.query("SELECT COUNT(*) AS total FROM blog_posts WHERE baby_id = ? AND status = 'published' AND is_public = 1", [babyId]);
    extras.blog = { total, items: await homePosts(babyId), cover: await blogCover(babyId) };
  }
  if (sections.sleep) extras.sleep = await sleepSummary(babyId) || {};
  const { birth_time, birth_weight_g, birth_length_cm, birth_head_cm, birth_gestation_weeks, ...pub } = baby;
  pub.cover_frame = pub.cover_photo_id ? (await loadFrames(db, [pub.cover_photo_id]))[pub.cover_photo_id] || null : null;
  return { baby: pub, milestones, milestones_total: milestonesTotal, growth, extras };
}

// Qué hay disponible para cada sección (solo para el dueño, en la pantalla de ajustes)
async function availability(babyId) {
  const one = async (sql, args = [babyId]) => (await db.query(sql, args))[0][0];
  const [c, r, b, g, bp, ms, sl] = await Promise.all([
    one('SELECT COUNT(*) AS n FROM checkups WHERE baby_id = ?'),
    one('SELECT COUNT(*) AS n FROM relatives WHERE baby_id = ?'),
    one('SELECT birth_time, birth_weight_g, birth_length_cm, birth_head_cm, birth_gestation_weeks FROM babies WHERE id = ?'),
    one('SELECT COUNT(*) AS n FROM photos p JOIN milestones m ON m.id = p.milestone_id WHERE p.baby_id = ? AND m.is_public = 1'),
    one("SELECT SUM(status = 'published' AND is_public = 1) AS pub, SUM(status = 'published' AND is_public = 0) AS priv, SUM(status = 'draft') AS draft FROM blog_posts WHERE baby_id = ?"),
    one('SELECT COUNT(*) AS total, SUM(is_public = 1) AS pub FROM milestones WHERE baby_id = ?'),
    sleepSummary(babyId),
  ]);
  return {
    checkups: c.n, relatives: r.n, gallery_photos: g.n,
    birth_fields: Object.values(b).filter(v => v != null && v !== '').length,
    blog_public: +bp.pub || 0, blog_published_private: +bp.priv || 0, blog_drafts: +bp.draft || 0,
    milestones_total: ms.total, milestones_public: +ms.pub || 0,
    sleep_days: sl ? sl.days : 0,
  };
}

module.exports = { build, publicMilestones, normSections, publicPosts, publicTags, availability, blogCover };
