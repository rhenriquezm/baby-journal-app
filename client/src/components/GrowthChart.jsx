import { ageMonthsFloat } from '../lib/dates.js';
import { METRICS, curve } from '../lib/growth.js';

// Gráfico SVG responsivo: banda P3–P97, mediana punteada y línea del bebé.
export default function GrowthChart({ metric, baby, checkups }) {
  const m = METRICS[metric];
  const pts = checkups.filter(c => c[m.key] != null).map(c => ({ x: ageMonthsFloat(baby.birth_date, c.date), y: c[m.key] })).sort((a, b) => a.x - b.x);
  const xmax = Math.max(pts.at(-1)?.x ?? 0, 0) > 6 ? 12 : 6;
  const p3 = curve(metric, baby.sex, 'p3').slice(0, xmax + 1), p50 = curve(metric, baby.sex, 'p50').slice(0, xmax + 1), p97 = curve(metric, baby.sex, 'p97').slice(0, xmax + 1);
  const all = [...p3, ...p97, ...pts.map(p => p.y)];
  let step = metric === 'weight' ? 2 : 5;
  const lo0 = Math.min(...all), hi0 = Math.max(...all);
  if ((hi0 - lo0) / step > 4) step *= 2;
  const lo = Math.floor(lo0 / step) * step, hi = Math.ceil(hi0 / step) * step;
  const X0 = 36, X1 = 340, Y0 = 20, Y1 = 150;
  const sx = (x) => X0 + (Math.min(x, xmax) / xmax) * (X1 - X0);
  const sy = (y) => Y1 - ((y - lo) / (hi - lo)) * (Y1 - Y0);
  const band = [...p3.map((v, i) => `${sx(i)},${sy(v)}`), ...p97.map((v, i) => [i, v]).reverse().map(([i, v]) => `${sx(i)},${sy(v)}`)].join(' ');
  const ticksY = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + step * i);
  const ticksX = xmax === 6 ? [0, 2, 4, 6] : [0, 3, 6, 9, 12];
  const f = (v) => (Number.isInteger(v) ? v : v.toFixed(1)).toString().replace('.', ',');
  const last = pts.at(-1);

  return (
    <svg role="img" aria-label={`Gráfico de ${m.label.toLowerCase()} del bebé entre 0 y ${xmax} meses frente a la zona normal de la OMS`} viewBox="0 0 350 184" width="100%" className="mt-1.5 block">
      <g stroke="#EDE4DA" strokeWidth="1">{ticksY.map((v) => <line key={v} x1={X0} x2={X1} y1={sy(v)} y2={sy(v)} />)}</g>
      <polygon points={band} fill="#E3EFF0" />
      <polyline points={p50.map((v, i) => `${sx(i)},${sy(v)}`).join(' ')} fill="none" stroke="#7FA9AE" strokeWidth="1.5" strokeDasharray="4 4" />
      {pts.length > 1 && <polyline points={pts.map(p => `${sx(p.x)},${sy(p.y)}`).join(' ')} fill="none" stroke="#2F6F5E" strokeWidth="2.5" strokeLinejoin="round" />}
      {pts.map((p, i) => i === pts.length - 1
        ? <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r="7" fill="#fff" stroke="#2F6F5E" strokeWidth="3" />
        : <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r="5" fill="#2F6F5E" />)}
      <g fontSize="11" fill="#5B6670" textAnchor="end">{ticksY.map((v) => <text key={v} x="30" y={sy(v) + 4}>{f(v)}</text>)}</g>
      <g fontSize="11" fill="#5B6670" textAnchor="middle">{ticksX.map((v, i) => i === ticksX.length - 1
        ? <text key={v} x={sx(v) + 8} y="170" textAnchor="end">{v} meses</text>
        : <text key={v} x={sx(v)} y="170">{v}</text>)}</g>
      {!last && <text x="188" y="92" textAnchor="middle" fontSize="12" fill="#5B6670">Aún no hay mediciones</text>}
    </svg>
  );
}
