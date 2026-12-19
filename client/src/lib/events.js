export const THEMES = {
  pink: { label: 'Rosa', bg: '#FFDCE7', ink: '#94304F' },
  peach: { label: 'Durazno', bg: '#FFE3D3', ink: '#8A4220' },
  butter: { label: 'Mantequilla', bg: '#FFF1C2', ink: '#7A5A00' },
  mint: { label: 'Menta', bg: '#D7F2E6', ink: '#1F6049' },
  mist: { label: 'Cielo', bg: '#DDEFFC', ink: '#245B80' },
  lilac: { label: 'Lila', bg: '#E9E1FB', ink: '#4B3F94' },
};
export const STATUS = { yes: 'Asiste', no: 'No puede', maybe: 'Quizás', pending: 'Sin respuesta' };
export const STATUS_TONE = { yes: 'mint', no: 'pink', maybe: 'butter', pending: 'sand' };

// "Ana, ana@mail.com" · "Ana <ana@mail.com>" · "ana@mail.com" → [{name, email}]
export function parseGuests(text) {
  const out = [], seen = new Set();
  for (const raw of String(text).split(/\n|;/)) {
    const line = raw.trim(); if (!line) continue;
    const m = line.match(/[^\s<>,;]+@[^\s<>,;]+\.[^\s<>,;]+/);
    if (!m) continue;
    const email = m[0].toLowerCase();
    if (seen.has(email)) continue; seen.add(email);
    const name = line.replace(m[0], '').replace(/[<>,"]/g, ' ').replace(/\s+/g, ' ').trim() || email.split('@')[0];
    out.push({ name: name.slice(0, 120), email });
  }
  return out;
}
