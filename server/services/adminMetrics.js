// Métricas agregadas de uso del sitio para el administrador. Solo conteos y fechas: nunca contenido ni datos personales.
const TTL_MS = 60 * 1000;
const cache = new Map();
const PERIODS = [7, 30, 90];

const n = (v) => Number(v) || 0;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayKey = (v) => String(v).slice(0, 10);
const trend = (cur, prev) => ({ current: cur, previous: prev });

// Rellena con ceros los días sin datos, de más antiguo a más reciente (termina en hoy)
function fillDays(rows, days, today = new Date()) {
  const by = new Map(rows.map(r => [dayKey(r.d), n(r.c)]));
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const k = ymd(d);
    out.push({ date: k, count: by.get(k) || 0 });
  }
  return out;
}

async function compute(db, days) {
  const q = async (sql, args = []) => (await db.query(sql, args))[0];
  const [
    [totals], [content], [period], eventsByKind, notifByKind, rolesRows, signups, activity,
  ] = await Promise.all([
    q(`SELECT COUNT(*) AS total,
        COALESCE(SUM(created_at >= CURDATE()), 0) AS today,
        COALESCE(SUM(created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)), 0) AS d7,
        COALESCE(SUM(created_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)), 0) AS d30,
        COALESCE(SUM(google_sub IS NOT NULL), 0) AS google,
        COALESCE(SUM(password_hash IS NOT NULL), 0) AS email,
        COALESCE(SUM(is_admin), 0) AS admins,
        COALESCE(SUM(last_seen_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)), 0) AS active1,
        COALESCE(SUM(last_seen_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)), 0) AS active7,
        COALESCE(SUM(last_seen_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)), 0) AS active30,
        COALESCE(SUM(last_seen_at IS NOT NULL), 0) AS ever_seen
       FROM users`),
    q(`SELECT
        (SELECT COUNT(*) FROM babies WHERE born = 1) AS babies_born,
        (SELECT COUNT(*) FROM babies WHERE born = 0) AS babies_pregnancy,
        (SELECT COUNT(*) FROM milestones) AS milestones,
        (SELECT COUNT(*) FROM photos) AS photos,
        (SELECT COUNT(*) FROM checkups) AS checkups,
        (SELECT COUNT(*) FROM sleep_sessions) AS sleep_sessions,
        (SELECT COUNT(*) FROM blog_posts WHERE status = 'published') AS posts_published,
        (SELECT COUNT(*) FROM blog_posts WHERE status = 'draft') AS posts_draft,
        (SELECT COUNT(*) FROM blog_posts WHERE status = 'published' AND is_public = 1) AS posts_public,
        (SELECT COUNT(*) FROM blog_post_likes) AS likes,
        (SELECT COUNT(*) FROM public_pages WHERE active = 1) AS public_pages,
        (SELECT COUNT(*) FROM event_guests) AS guests,
        (SELECT COUNT(*) FROM event_guests WHERE status <> 'pending') AS guests_replied,
        (SELECT COUNT(*) FROM notifications) AS notifications,
        (SELECT COUNT(*) FROM reminders) AS reminders,
        (SELECT COUNT(*) FROM reminders WHERE sent_at IS NOT NULL) AS reminders_sent`),
    // Tendencias: periodo actual frente al anterior de la misma duración (solo tablas con fecha de creación)
    q(`SELECT
        (SELECT COUNT(*) FROM users WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS users_cur,
        (SELECT COUNT(*) FROM users WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND created_at < DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS users_prev,
        (SELECT COUNT(*) FROM blog_posts WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS posts_cur,
        (SELECT COUNT(*) FROM blog_posts WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND created_at < DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS posts_prev,
        (SELECT COUNT(*) FROM events WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS events_cur,
        (SELECT COUNT(*) FROM events WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND created_at < DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS events_prev,
        (SELECT COUNT(*) FROM notifications WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS notif_cur,
        (SELECT COUNT(*) FROM notifications WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND created_at < DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS notif_prev,
        (SELECT COUNT(*) FROM users WHERE last_seen_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS active_cur,
        (SELECT COUNT(*) FROM users WHERE last_seen_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND last_seen_at < DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS active_prev`,
      [days - 1, 2 * days - 1, days - 1, days - 1, 2 * days - 1, days - 1, days - 1, 2 * days - 1, days - 1, days - 1, 2 * days - 1, days - 1, days - 1, 2 * days - 1, days - 1]),
    q('SELECT kind, COUNT(*) AS c FROM events GROUP BY kind'),
    q('SELECT kind, COUNT(*) AS c FROM notifications WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) GROUP BY kind', [days - 1]),
    q(`SELECT role, COUNT(DISTINCT user_id) AS c FROM memberships GROUP BY role`),
    q('SELECT DATE(created_at) AS d, COUNT(*) AS c FROM users WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) GROUP BY DATE(created_at)', [days - 1]),
    Promise.all([
      q('SELECT DATE(last_seen_at) AS d, COUNT(*) AS c FROM users WHERE last_seen_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) GROUP BY DATE(last_seen_at)'),
      q('SELECT DATE(created_at) AS d, COUNT(*) AS c FROM blog_posts WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) GROUP BY DATE(created_at)'),
      q('SELECT DATE(created_at) AS d, COUNT(*) AS c FROM events WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) GROUP BY DATE(created_at)'),
      q('SELECT DATE(created_at) AS d, COUNT(*) AS c FROM notifications WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) GROUP BY DATE(created_at)'),
    ]),
  ]);

  const role = (r) => n((rolesRows.find(x => x.role === r) || {}).c);
  const [seen, posts, evs, notifs] = activity.map(r => fillDays(r, 7));
  const signupSeries = fillDays(signups, days);
  const recent = signupSeries.slice(-7).map((s, i) => ({ date: s.date, signups: s.count, active_users: seen[i].count, blog_posts: posts[i].count, events: evs[i].count, notifications: notifs[i].count })).reverse();

  return {
    days,
    generated_at: new Date().toISOString(),
    users: {
      total: n(totals.total), new_today: n(totals.today), new_7d: n(totals.d7), new_30d: n(totals.d30),
      new_period: trend(n(period.users_cur), n(period.users_prev)),
      by_method: { with_google: n(totals.google), with_email_login: n(totals.email) },
      admins: n(totals.admins),
      signups_series: signupSeries,
    },
    activity: {
      active_1d: n(totals.active1), active_7d: n(totals.active7), active_30d: n(totals.active30),
      active_period: trend(n(period.active_cur), n(period.active_prev)),
      tracked_users: n(totals.ever_seen),
      recent_days: recent,
    },
    roles: { owners: role('owner'), editors: role('editor'), viewers: role('viewer') },
    content: {
      babies: n(content.babies_born) + n(content.babies_pregnancy), babies_born: n(content.babies_born), babies_pregnancy: n(content.babies_pregnancy),
      milestones: n(content.milestones), photos: n(content.photos), checkups: n(content.checkups), sleep_sessions: n(content.sleep_sessions),
      posts_published: n(content.posts_published), posts_draft: n(content.posts_draft), posts_public: n(content.posts_public),
      posts_period: trend(n(period.posts_cur), n(period.posts_prev)),
      likes: n(content.likes), public_pages: n(content.public_pages),
    },
    events: {
      total: eventsByKind.reduce((a, r) => a + n(r.c), 0),
      by_kind: Object.fromEntries(eventsByKind.map(r => [String(r.kind), n(r.c)])),
      guests: n(content.guests), guests_replied: n(content.guests_replied),
      period: trend(n(period.events_cur), n(period.events_prev)),
    },
    notifications: {
      total: n(content.notifications), period: trend(n(period.notif_cur), n(period.notif_prev)),
      by_kind_period: Object.fromEntries(notifByKind.map(r => [String(r.kind), n(r.c)])),
      reminders: n(content.reminders), reminders_sent: n(content.reminders_sent),
    },
  };
}

async function getMetrics(db, days) {
  const d = PERIODS.includes(days) ? days : 30;
  const hit = cache.get(d);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  const data = await compute(db, d);
  cache.set(d, { at: Date.now(), data });
  return data;
}
const clearCache = () => cache.clear();
module.exports = { getMetrics, clearCache, fillDays, PERIODS };
