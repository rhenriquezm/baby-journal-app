const test = require('node:test');
const assert = require('node:assert');
process.env.APP_URL = 'https://ejemplo.test';
const { renderInvitation } = require('../services/mailer');

const event = { title: 'Primer <añito>', date: '2099-03-10', time: '16:00', place: 'Casa', address: '', message: 'Vengan!\nHabrá torta', theme: 'mint', rsvp_deadline: '2099-03-01' };

test('la invitación escapa el HTML y enlaza con el token del invitado', () => {
  const r = renderInvitation({ babyName: 'Almendra', event, guestName: '<b>Ana</b>', token: 'a'.repeat(32) });
  assert.ok(!r.html.includes('<b>Ana</b>'));
  assert.ok(r.html.includes('Primer &lt;añito&gt;'));
  assert.ok(r.html.includes('/rsvp/' + 'a'.repeat(32)));
  assert.ok(r.text.includes('/rsvp/' + 'a'.repeat(32)));
});

const { renderRsvpNotice } = require('../services/mailer');
test('el aviso de respuesta escapa el HTML, resume y enlaza a la fiesta', () => {
  const r = renderRsvpNotice({ babyName: 'Almendra', event, eventId: 7, guestName: '<i>Ana</i>', status: 'yes', partySize: 3, note: 'Llevo <b>postre</b>', totals: { yes: 5, maybe: 1, no: 0, pending: 2 } });
  assert.ok(!r.html.includes('<i>Ana</i>') && !r.html.includes('<b>postre</b>'));
  assert.ok(r.html.includes('confirmó que va') && r.html.includes('(3 personas)'));
  assert.ok(r.html.includes('5 personas confirmadas'));
  assert.ok(r.html.includes('/cumpleanos/7') && r.text.includes('/cumpleanos/7'));
  assert.match(r.subject, /confirmó que va/);
});
