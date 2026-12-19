const nodemailer = require('nodemailer');
const crypto = require('crypto');
const env = require('../config/env');

let transport;
const getTransport = () => transport ||= nodemailer.createTransport({
  host: env.SMTP_HOST, port: +env.SMTP_PORT || 587, secure: +env.SMTP_PORT === 465,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
});

const sign = (s) => crypto.createHmac('sha256', env.APP_SECRET || 'dev').update(s).digest('base64url');
const unsubToken = (babyId, email) => { const p = Buffer.from(`${babyId}:${email}`).toString('base64url'); return `${p}.${sign(p)}`; };
function readUnsubToken(t = '') {
  const [p, sig] = String(t).split('.');
  if (!p || !sig || sign(p) !== sig) return null;
  const [babyId, ...rest] = Buffer.from(p, 'base64url').toString().split(':');
  return { babyId: +babyId, email: rest.join(':') };
}
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function longDate(ymd) { const [y, m, d] = ymd.split('-').map(Number); const dt = new Date(y, m - 1, d); return `${DIAS[dt.getDay()]} ${d} de ${MESES[m - 1]} de ${y}`; }

function renderReminder({ babyName, title, dueDate, dueTime, daysLeft, babyId, email, test }) {
  const whenLong = dueTime ? `${longDate(dueDate)} · ${dueTime} h` : longDate(dueDate);
  const when = daysLeft <= 0 ? 'Es hoy' : daysLeft === 1 ? 'Es mañana' : `En ${daysLeft} días`;
  const subject = `${test ? '[Prueba] ' : ''}${when}: ${title} de ${babyName}`;
  const link = `${env.APP_URL}/`;
  const unsub = `${env.APP_URL}/api/unsubscribe?t=${unsubToken(babyId, email)}`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#FBF7F2;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#26323A">
<div style="max-width:480px;margin:0 auto;padding:24px 16px">
 <div style="font-size:13px;font-weight:600;color:#5B6670">Diario de un bebé</div>
 <div style="margin-top:12px;background:#F9DCC4;border-radius:16px;padding:18px">
  <div style="font-size:12px;font-weight:600;color:#7A3E1D">Próximo control · ${esc(babyName)}</div>
  <div style="font-size:20px;font-weight:700;color:#3B2616;margin-top:4px">${esc(when)}: ${esc(title)}</div>
  <div style="font-size:14px;color:#5C3A22;margin-top:6px">${esc(whenLong)}</div>
 </div>
 <p style="text-align:center;margin:20px 0"><a href="${link}" style="display:inline-block;background:#2F6F5E;color:#fff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:14px">Ver el historial</a></p>
 <p style="font-size:12px;color:#5B6670;text-align:center;line-height:1.5">Recibes este aviso porque estás en la lista de ${esc(babyName)}.<br><a href="${unsub}" style="color:#5B6670">Dejar de recibir estos avisos</a></p>
</div></body></html>`;
  const text = `${when}: ${title} de ${babyName}\n${whenLong}\n\nVer el historial: ${link}\n\nDejar de recibir estos avisos: ${unsub}\n`;
  return { subject, html, text, unsub };
}

async function sendReminder(to, data) {
  const m = renderReminder({ ...data, email: to });
  await getTransport().sendMail({
    from: env.MAIL_FROM, to, subject: m.subject, html: m.html, text: m.text,
    headers: { 'List-Unsubscribe': `<${m.unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
}
module.exports = { sendReminder, readUnsubToken, esc };
