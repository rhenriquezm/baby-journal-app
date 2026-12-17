const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DIAS_LARGO = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export const parse = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const mes = (s) => MESES[parse(s).getMonth()];
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export const fmtDay = (s) => { const d = parse(s); return `${d.getDate()} de ${MESES[d.getMonth()]}`; };
// "10 sep 2026" (compacta, para tablas)
export const fmtShort = (s) => { const d = parse(s); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`; };
export const fmtDayYear = (s) => `${fmtDay(s)} de ${parse(s).getFullYear()}`;
export const fmtWeekday = (s) => { const d = parse(s); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; };
export const fmtLong = (s) => { const d = parse(s); return `${DIAS_LARGO[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };

// Meses completos y días restantes entre nacimiento y una fecha
export function ageParts(birth, at = today()) {
  const b = parse(birth), t = parse(at);
  let months = (t.getFullYear() - b.getFullYear()) * 12 + t.getMonth() - b.getMonth();
  if (t.getDate() < b.getDate()) months--;
  months = Math.max(months, 0);
  const anchor = new Date(b.getFullYear(), b.getMonth() + months, b.getDate());
  const days = Math.max(Math.round((t - anchor) / 864e5), 0);
  return { months, days };
}
// Meses fraccionarios, para ubicar puntos en las curvas
export const ageMonthsFloat = (birth, at) => { const { months, days } = ageParts(birth, at); return months + days / 30.4375; };

// "4 m 2 sem" · "3 sem" · "5 d"
export function ageShort(birth, at) {
  const { months, days } = ageParts(birth, at);
  const w = Math.floor(days / 7);
  if (months === 0) return days === 0 ? 'Recién nacido' : w ? `${w} sem` : `${days} d`;
  return w ? `${months} m ${w} sem` : `${months} m`;
}
export const ageLong = (birth) => { const { months } = ageParts(birth); return months === 1 ? '1 mes' : `${months} meses`; };
export const ageLongAt = (birth, at) => { const { months } = ageParts(birth, at); return months === 1 ? '1 mes' : `${months} meses`; };
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const kg = (n) => n == null ? '—' : `${String(n).replace('.', ',')} kg`;
export const cm = (n) => n == null ? '—' : `${String(n).replace('.', ',')} cm`;
