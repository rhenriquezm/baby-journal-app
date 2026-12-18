// Cálculos de la rutina de sueño. Las horas son "de pared": "YYYY-MM-DDTHH:mm", sin zona horaria.
const pad = (n) => String(n).padStart(2, '0');
export const NIGHT = '#5A67D8';   // índigo
export const NAP = '#D07A00';     // ámbar (validado junto al índigo: contraste ≥ 3:1 y separación para daltonismo)
export const KIND = { night: 'Noche', nap: 'Siesta' };

export const ms = (s) => Date.parse(s + ':00Z');
export const stampOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const nowStamp = () => stampOf(new Date());
export const dayOf = (s) => s.slice(0, 10);
export const hhmm = (s) => s.slice(11, 16);
export const minOfDay = (s) => +s.slice(11, 13) * 60 + +s.slice(14, 16);
export const addDays = (day, n) => { const d = new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5); return d.toISOString().slice(0, 10); };
export const dayNum = (day) => Date.parse(day + 'T00:00:00Z') / 864e5;

export function fmtDur(min) {
  min = Math.round(min);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
export const fmtHours = (min) => (min / 60).toFixed(1).replace('.', ',') + ' h';

// Sesiones con duración; las abiertas llegan hasta "ahora"
export function withEnd(list, now) { return list.map(s => ({ ...s, open: !s.end, to: s.end || now })); }
export const durMin = (s) => Math.max(0, (ms(s.to) - ms(s.start)) / 60000);

// Parte cada sesión por día natural: [{day, from, to, kind, session}] con from/to en minutos del día
export function segments(list) {
  const out = [];
  for (const s of list) {
    let d = dayOf(s.start), from = minOfDay(s.start);
    const lastDay = dayOf(s.to), toMin = minOfDay(s.to);
    for (let guard = 0; guard < 4; guard++) {
      const to = d === lastDay ? toMin : 1440;
      if (to > from) out.push({ day: d, from, to, kind: s.kind, session: s });
      if (d === lastDay) break;
      d = addDays(d, 1); from = 0;
    }
  }
  return out;
}

// Total por día natural, noche vs siestas
export function perDay(list, days) {
  const map = Object.fromEntries(days.map(d => [d, { day: d, night: 0, nap: 0 }]));
  for (const g of segments(list)) if (map[g.day]) map[g.day][g.kind] += g.to - g.from;
  return days.map(d => ({ ...map[d], total: map[d].night + map[d].nap }));
}

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
export const clock = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };

export function stats(list, daysRows, today) {
  // El día de hoy está incompleto: se excluye de los promedios si hay otros días
  const full = daysRows.filter(d => d.total > 0 && d.day !== today);
  const base = full.length ? full : daysRows.filter(d => d.total > 0);
  const done = list.filter(s => !s.open);
  const naps = done.filter(s => s.kind === 'nap'), nights = done.filter(s => s.kind === 'night');
  const napDays = new Set(naps.map(s => dayOf(s.start)));
  const wak = nights.filter(s => s.wakings != null).map(s => s.wakings);
  // Hora de acostarse: se desplaza 12 h para que 23:50 y 00:10 queden juntas
  const bed = nights.map(s => (minOfDay(s.start) + 720) % 1440);
  return {
    days: base.length,
    total: avg(base.map(d => d.total)),
    night: avg(nights.map(durMin)),
    napsPerDay: base.length ? naps.filter(s => base.some(d => d.day === dayOf(s.start))).length / base.length : null,
    napAvg: avg(naps.map(durMin)),
    wakings: avg(wak),
    bedtime: bed.length ? (median(bed) + 720) % 1440 : null,
    wake: nights.length ? median(nights.map(s => minOfDay(s.to))) : null,
    napDays: napDays.size,
  };
}

// Horas de sueño totales orientativas por edad en meses (rango general, no es consejo médico)
export function reference(months) {
  if (months < 4) return { min: 14, max: 17, label: '0–3 meses' };
  if (months < 12) return { min: 12, max: 15, label: '4–11 meses' };
  if (months < 36) return { min: 11, max: 14, label: '1–2 años' };
  return { min: 10, max: 13, label: '3–5 años' };
}
