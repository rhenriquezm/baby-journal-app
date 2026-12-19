// Lo ejecuta el cron cada 15 minutos:  */15 * * * *  node /ruta/server/jobs/sendReminders.js
// Para cada recordatorio activo envía UN correo cuando se alcanza (o se pasa) una anticipación configurada,
// registra lo enviado en reminder_sends (sin duplicados) y cierra el recordatorio al pasar la fecha.
const db = require('../config/db');
const { sendReminder } = require('../services/mailer');
const { notify } = require('../services/notify');

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);

async function run(now = new Date()) {
  const today = ymd(now);
  const [rows] = await db.query(`SELECT r.id, r.baby_id, r.title, r.due_date, r.due_time, r.notes, r.days_before, r.recipients, b.name AS baby_name
    FROM reminders r JOIN babies b ON b.id = r.baby_id WHERE r.enabled = 1 AND r.sent_at IS NULL`);
  let sent = 0;
  for (const r of rows) {
    const left = dayDiff(today, r.due_date);
    if (left < 0) { await db.query('UPDATE reminders SET sent_at = NOW() WHERE id = ?', [r.id]); continue; }
    const offsets = r.days_before.split(',').map(Number).filter(n => !Number.isNaN(n));
    const [done] = await db.query('SELECT days_before FROM reminder_sends WHERE reminder_id = ?', [r.id]);
    const doneSet = new Set(done.map(d => d.days_before));
    const reached = offsets.filter(d => left <= d);          // anticipaciones ya alcanzadas
    if (!reached.some(d => !doneSet.has(d))) continue;        // nada nuevo que avisar
    const [unsub] = await db.query('SELECT email FROM unsubscribes WHERE baby_id = ?', [r.baby_id]);
    const blocked = new Set(unsub.map(u => u.email));
    const to = r.recipients.split(',').filter(e => e && !blocked.has(e));
    let ok = true;
    for (const email of to) {
      try { await sendReminder(email, { babyName: r.baby_name, title: r.title, dueDate: r.due_date, dueTime: r.due_time ? String(r.due_time).slice(0, 5) : null, notes: r.notes, daysLeft: left, babyId: r.baby_id }); sent++; }
      catch (e) { ok = false; console.error(`[alertas] fallo enviando a ${email}:`, e.message); }
    }
    if (ok && to.length) await notify(r.baby_id, 'reminder', `Aviso enviado: ${r.title}`, `${to.length} ${to.length === 1 ? 'destinatario' : 'destinatarios'} · faltan ${left} ${left === 1 ? 'día' : 'días'}`, '/alerta');
    if (ok) for (const d of reached) await db.query('INSERT IGNORE INTO reminder_sends (reminder_id, days_before) VALUES (?, ?)', [r.id, d]);
  }
  return sent;
}
module.exports = { run };
if (require.main === module) run().then(n => { console.log(`[alertas] ${new Date().toISOString()} enviados: ${n}`); return db.end(); }).catch(e => { console.error(e); process.exit(1); });
