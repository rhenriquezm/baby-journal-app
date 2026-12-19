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
