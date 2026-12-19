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

function renderReminder({ babyName, title, dueDate, dueTime, notes, daysLeft, babyId, email, test }) {
  const lines = String(notes || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 30);
  const whenLong = dueTime ? `${longDate(dueDate)} · ${dueTime} h` : longDate(dueDate);
  const when = daysLeft <= 0 ? 'Es hoy' : daysLeft === 1 ? 'Es mañana' : `En ${daysLeft} días`;
  const subject = `${test ? '[Prueba] ' : ''}${when}: ${title} de ${babyName}`;
  const link = `${env.APP_URL}/`;
  const unsub = `${env.APP_URL}/api/unsubscribe?t=${unsubToken(babyId, email)}`;
  const F = "'Google Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#FFFAF5;font-family:${F};color:#2E3445">
<div style="background:#FFFAF5;padding:28px 14px">
 <div style="max-width:480px;margin:0 auto">
  <div style="padding:0 6px 14px">
   <span style="display:inline-block;background:#E9E1FB;color:#4B3F94;font-size:13px;font-weight:700;padding:7px 14px;border-radius:999px">Diario de un bebé</span>
   <span style="display:inline-block;vertical-align:middle;margin-left:10px;white-space:nowrap"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#F6B8CC"></span> <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#F5D77A"></span> <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#9FD9BD"></span></span>
  </div>
  <div style="background:#FFFFFF;border:1px solid #F0E4EC;border-radius:24px;padding:22px">
   <div style="background:#FFE3D3;border-radius:18px;padding:20px">
    <div style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#8A4220">Próximo control · ${esc(babyName)}</div>
    <div style="font-size:22px;line-height:1.25;font-weight:700;color:#4A2412;margin-top:8px">${esc(when)}: ${esc(title)}</div>
    <div style="margin-top:12px"><span style="display:inline-block;background:#FFFFFF;color:#8A4220;font-size:14px;font-weight:600;padding:7px 14px;border-radius:999px">${esc(whenLong)}</span></div>
   </div>
   ${lines.length ? `<div style="margin-top:16px;background:#F6F0FB;border-radius:18px;padding:16px 18px"><div style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#4B3F94">Para consultar con el doctor</div>${lines.map(l => `<div style="font-size:15px;line-height:1.45;color:#2E3445;margin-top:8px">• ${esc(l)}</div>`).join('')}</div>` : ''}
   <p style="text-align:center;margin:24px 0 6px"><a href="${link}" style="display:inline-block;background:#5A67D8;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:700;padding:15px 30px;border-radius:999px">Ver el historial</a></p>
  </div>
  <p style="font-size:12px;color:#5E6578;text-align:center;line-height:1.6;margin:18px 8px 0">Recibes este aviso porque estás en la lista de ${esc(babyName)}.<br><a href="${unsub}" style="color:#5E6578">Dejar de recibir estos avisos</a></p>
 </div>
</div></body></html>`;
  const text = `${when}: ${title} de ${babyName}\n${whenLong}\n${lines.length ? `\nPara consultar con el doctor:\n${lines.map(l => '- ' + l).join('\n')}\n` : ''}\nVer el historial: ${link}\n\nDejar de recibir estos avisos: ${unsub}\n`;
  return { subject, html, text, unsub };
}

async function sendReminder(to, data) {
  const m = renderReminder({ ...data, email: to });
  await getTransport().sendMail({
    from: env.MAIL_FROM, to, subject: m.subject, html: m.html, text: m.text,
    headers: { 'List-Unsubscribe': `<${m.unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
}

// ---- Invitaciones a eventos (cumpleaños): personalizables y con enlace propio de confirmación
const THEME = { pink: ['#FFDCE7', '#94304F'], mint: ['#D7F2E6', '#1F6049'], butter: ['#FFF1C2', '#7A5A00'], mist: ['#DDEFFC', '#245B80'], lilac: ['#E9E1FB', '#4B3F94'], peach: ['#FFE3D3', '#8A4220'] };
function renderInvitation({ babyName, event, guestName, token }) {
  const [bg, ink] = THEME[event.theme] || THEME.pink;
  const whenLong = event.time ? `${longDate(event.date)} · ${event.time} h` : longDate(event.date);
  const link = `${env.APP_URL}/rsvp/${token}`;
  const F = "'Google Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const msg = String(event.message || '').trim();
  const msgHtml = esc(msg).replace(/\r?\n/g, '<br>');
  const where = [event.place, event.address].filter(Boolean).join(' · ');
  const deadline = event.rsvp_deadline ? `Confirma antes del ${longDate(event.rsvp_deadline)}.` : '';
  const subject = `Invitación: ${event.title}`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#FFFAF5;font-family:${F};color:#2E3445">
<div style="background:#FFFAF5;padding:28px 14px">
 <div style="max-width:480px;margin:0 auto">
  <div style="padding:0 6px 14px"><span style="display:inline-block;background:#E9E1FB;color:#4B3F94;font-size:13px;font-weight:700;padding:7px 14px;border-radius:999px">Diario de un bebé</span></div>
  <div style="background:#FFFFFF;border:1px solid #F0E4EC;border-radius:24px;padding:22px">
   <div style="background:${bg};border-radius:18px;padding:24px 20px;text-align:center">
    <div style="font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${ink}">Estás invitado${guestName ? `, ${esc(guestName)}` : ''}</div>
    <div style="font-size:26px;line-height:1.2;font-weight:700;color:${ink};margin-top:10px">${esc(event.title)}</div>
    <div style="margin-top:16px"><span style="display:inline-block;background:#FFFFFF;color:${ink};font-size:14px;font-weight:700;padding:8px 16px;border-radius:999px">${esc(whenLong)}</span></div>
    ${where ? `<div style="margin-top:10px;font-size:15px;color:${ink}">${esc(where)}</div>` : ''}
   </div>
   ${msg ? `<p style="font-size:16px;line-height:1.55;color:#2E3445;margin:20px 4px 0">${msgHtml}</p>` : ''}
   <p style="text-align:center;margin:26px 0 6px"><a href="${link}" style="display:inline-block;background:#5A67D8;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:700;padding:15px 30px;border-radius:999px">Confirmar asistencia</a></p>
   ${deadline ? `<p style="text-align:center;font-size:13px;color:#5E6578;margin:10px 0 0">${esc(deadline)}</p>` : ''}
  </div>
  <p style="font-size:12px;color:#5E6578;text-align:center;line-height:1.6;margin:18px 8px 0">Recibes esta invitación porque la familia de ${esc(babyName)} quiere compartir este momento contigo.<br>Si no puedes abrir el botón, copia este enlace: ${esc(link)}</p>
 </div>
</div></body></html>`;
  const text = `${event.title}\n${whenLong}${where ? `\n${where}` : ''}\n\n${msg ? msg + '\n\n' : ''}Confirma tu asistencia: ${link}\n${deadline}\n`;
  return { subject, html, text };
}
async function sendInvitation(to, { replyTo, ...data }) {
  const m = renderInvitation(data);
  await getTransport().sendMail({ from: env.MAIL_FROM, to, replyTo: replyTo || undefined, subject: m.subject, html: m.html, text: m.text });
}

// Aviso para quien administra el diario: un invitado respondió a la invitación.
const VERB = { yes: ['confirmó que va', '#D7F2E6', '#1F6049'], maybe: ['respondió «quizás»', '#FFF1C2', '#7A5A00'], no: ['no podrá ir', '#FFDCE7', '#94304F'] };
function renderRsvpNotice({ babyName, event, eventId, guestName, status, partySize, note, totals }) {
  const [verb, bg, ink] = VERB[status] || VERB.maybe;
  const F = "'Google Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const link = `${env.APP_URL}/cumpleanos/${eventId}`;
  const whenLong = event.time ? `${longDate(event.date)} · ${event.time} h` : longDate(event.date);
  const people = status === 'yes' && partySize > 1 ? ` (${partySize} personas)` : '';
  const sum = `${totals.yes} ${totals.yes === 1 ? 'persona confirmada' : 'personas confirmadas'} · ${totals.maybe} quizás · ${totals.no} no pueden · ${totals.pending} sin responder`;
  const subject = `${guestName} ${verb}${people ? ' ' + people.trim() : ''}: ${event.title}`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#FFFAF5;font-family:${F};color:#2E3445">
<div style="background:#FFFAF5;padding:28px 14px">
 <div style="max-width:480px;margin:0 auto">
  <div style="padding:0 6px 14px"><span style="display:inline-block;background:#E9E1FB;color:#4B3F94;font-size:13px;font-weight:700;padding:7px 14px;border-radius:999px">Diario de un bebé</span></div>
  <div style="background:#FFFFFF;border:1px solid #F0E4EC;border-radius:24px;padding:22px">
   <div style="background:${bg};border-radius:18px;padding:22px 20px;text-align:center">
    <div style="font-size:22px;line-height:1.25;font-weight:700;color:${ink}">${esc(guestName)} ${verb}${esc(people)}</div>
    <div style="font-size:15px;color:${ink};margin-top:8px">${esc(event.title)}</div>
    <div style="font-size:13px;color:${ink};margin-top:4px;opacity:.85">${esc(whenLong)}</div>
   </div>
   ${note ? `<p style="font-size:15px;line-height:1.55;margin:18px 4px 0;background:#F6F0FB;border-radius:14px;padding:12px 14px">“${esc(note).replace(/\r?\n/g, '<br>')}”</p>` : ''}
   <p style="font-size:14px;color:#5E6578;margin:18px 4px 0;text-align:center">${esc(sum)}</p>
   <p style="text-align:center;margin:22px 0 4px"><a href="${link}" style="display:inline-block;background:#5A67D8;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:700;padding:14px 28px;border-radius:999px">Ver los invitados</a></p>
  </div>
  <p style="font-size:12px;color:#5E6578;text-align:center;line-height:1.6;margin:18px 8px 0">Recibes este aviso porque administras el diario de ${esc(babyName)}.</p>
 </div>
</div></body></html>`;
  const text = `${guestName} ${verb}${people}\n${event.title} · ${whenLong}\n${note ? `\n“${note}”\n` : ''}\n${sum}\n\nVer los invitados: ${link}\n`;
  return { subject, html, text };
}
async function sendRsvpNotice(to, data) {
  const m = renderRsvpNotice(data);
  await getTransport().sendMail({ from: env.MAIL_FROM, to, subject: m.subject, html: m.html, text: m.text });
}
module.exports = { sendReminder, sendInvitation, sendRsvpNotice, renderInvitation, renderRsvpNotice, readUnsubToken, esc };
