import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { KIND, NAP, NIGHT, clock, dayOf, dayPieces, durMin, fmtDur, hhmm } from '../lib/sleep.js';

export const AWAKE = '#E4E0EC';       // gris claro: despierto
const NAP_INK = '#3A2300';            // texto sobre el ámbar de las siestas
export const AXIS = '#5E6578', GRID = '#F0E4EC', BASE = '#DCCFE3', BAND = '#E9E1FB', TOTAL = '#2F3552';
const WD = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const WDL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const wd = (day) => WD[new Date(day + 'T12:00:00Z').getUTCDay()];
export const wdLong = (day) => WDL[new Date(day + 'T12:00:00Z').getUTCDay()];
export const dnum = (day) => +day.slice(8, 10);
export const monthShort = (day) => MS[+day.slice(5, 7) - 1];
const KINDS = { ...KIND, awake: 'Despierto' };
const COLOR = { night: NIGHT, nap: NAP, awake: AWAKE };
const clk = (m) => (m >= 1440 ? '24:00' : clock(m));

export function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current); setW(Math.floor(ref.current.clientWidth));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export const Swatch = ({ color, round, children }) => (
  <span className="inline-flex items-center gap-2 text-[13px] text-muted"><span className={round ? 'size-3 rounded-full' : 'h-3 w-4 rounded-[4px]'} style={{ background: color }} />{children}</span>
);
export const Legend = ({ awake }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1"><Swatch color={NIGHT}>Noche</Swatch><Swatch color={NAP}>Siestas</Swatch>{awake && <Swatch color={AWAKE}>Despierto</Swatch>}</div>
);

// Texto de un horario de sueño con su día cuando cruza la medianoche, p. ej. "21:30 (ayer)"
const dayTag = (stamp, day) => {
  const d = dayOf(stamp);
  if (d === day) return hhmm(stamp);
  return `${hhmm(stamp)} (${d < day ? 'día anterior' : 'día siguiente'})`;
};
export const sessionSpan = (s, day) => `${dayTag(s.start, day)} → ${s.open ? 'ahora' : dayTag(s.end, day)}`;

/* ───────────── Relojes de 24 horas ───────────── */

const C = 100, RING = 62, SW = 17, LBL = 87;
const pt = (r, m) => { const a = (m / 1440) * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
function arc(r, from, to) {
  if (to - from >= 1439) { const [x1, y1] = pt(r, 0), [x2, y2] = pt(r, 720); return `M${x1},${y1} A${r},${r} 0 1 1 ${x2},${y2} A${r},${r} 0 1 1 ${x1},${y1}`; }
  const [x1, y1] = pt(r, from), [x2, y2] = pt(r, to);
  return `M${x1},${y1} A${r},${r} 0 ${to - from > 720 ? 1 : 0} 1 ${x2},${y2}`;
}
export const pieceKey = (p) => `${p.kind}-${p.from}`;

function Clock({ day, row, pieces, selected, selPiece, onDay, onPiece, isToday, nowMin }) {
  const hasData = pieces.length > 0;
  const pad = (p) => (p.to - p.from > 12 ? 2 : 0);
  return (
    <div onClick={() => onDay(day)} className={`flex cursor-pointer flex-col items-center rounded-[22px] px-1 pb-2 pt-1 transition-colors ${selected ? 'bg-lilac/45 ring-1 ring-lilac-ink/20' : 'hover:bg-sand/70'}`}>
      <svg viewBox="0 0 200 200" className="block w-full max-w-[200px] select-none" role="group" aria-label={`${wdLong(day)} ${dnum(day)}: ${row.total ? `${fmtDur(row.total)} de sueño` : 'sin registros'}`}>
        <circle cx={C} cy={C} r={RING} fill="none" stroke="#F4F0F8" strokeWidth={SW} />
        {isToday && nowMin != null && nowMin < 1440 && <path d={arc(RING, nowMin, 1440)} fill="none" stroke="#FAF7FC" strokeWidth={SW} />}
        {pieces.map(p => {
          const sel = selected && selPiece === pieceKey(p);
          const dim = selected && selPiece && !sel;
          const label = p.kind === 'awake' ? `Despierto de ${clk(p.from)} a ${clk(p.to)}` : `${KINDS[p.kind]} de ${hhmm(p.session.start)} a ${p.session.open ? 'ahora' : hhmm(p.session.end)}`;
          const d = arc(RING, p.from + pad(p), p.to - pad(p));
          return (
            <g key={pieceKey(p)} className="outline-none">
              <path d={d} fill="none" stroke={COLOR[p.kind]} strokeWidth={sel ? SW + 5 : SW} opacity={dim ? 0.35 : 1} strokeLinecap="butt" />
              <path d={d} fill="none" stroke="transparent" strokeWidth={SW + 12} tabIndex={0} role="button" aria-label={label} className="cursor-pointer outline-none focus-visible:stroke-brand/30"
                onClick={(e) => { e.stopPropagation(); onPiece(day, pieceKey(p)); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPiece(day, pieceKey(p)); } }} />
            </g>
          );
        })}
        {Array.from({ length: 24 }, (_, h) => {
          const [x, y] = pt(LBL, h * 60), major = h % 6 === 0;
          return <text key={h} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={major ? 11.5 : 10} fontWeight={major ? 700 : 500} fill={major ? '#2F3552' : AXIS}>{h}</text>;
        })}
        <text x={C} y={C - 3} textAnchor="middle" fontSize="23" fontWeight="700" fill="#1F2437">{hasData && row.total ? (row.total / 60).toFixed(1).replace('.', ',') : '—'}</text>
        <text x={C} y={C + 15} textAnchor="middle" fontSize="11" fill={AXIS}>{hasData && row.total ? 'h dormidas' : 'sin datos'}</text>
      </svg>
      <button type="button" onClick={(e) => { e.stopPropagation(); onDay(day); }} aria-pressed={selected} className={`mt-0.5 min-h-8 rounded-full px-2 text-[13px] ${selected ? 'font-bold text-lilac-ink' : 'font-semibold text-ink'}`}>
        {wd(day)} {dnum(day)}{isToday && <span className="font-normal text-muted"> · hoy</span>}
      </button>
    </div>
  );
}

export function WeekClocks({ days, rows, segs, today, nowMin, sel, onSel }) {
  const byDay = useMemo(() => Object.fromEntries(days.map(d => [d, dayPieces(d, segs, d === today ? nowMin : null)])), [days, segs, today, nowMin]);
  const rowOf = useMemo(() => Object.fromEntries(rows.map(r => [r.day, r])), [rows]);
  return (
    <div className="flex flex-wrap justify-center gap-x-1 gap-y-2">
      {days.map(d => (
        <div key={d} className="w-[calc(50%-4px)] sm:w-[calc(25%-4px)] 2xl:w-[calc(14.28%-4px)]">
          <Clock day={d} row={rowOf[d] || { total: 0 }} pieces={byDay[d]} selected={sel.day === d} selPiece={sel.day === d ? sel.piece : null}
            isToday={d === today} nowMin={nowMin} onDay={(day) => onSel({ day, piece: null })} onPiece={(day, piece) => onSel({ day, piece })} />
        </div>
      ))}
    </div>
  );
}

// Detalle del día elegido: cada tramo con su inicio, fin y duración
export function DayDetail({ day, row, segs, today, nowMin, piece, onPiece }) {
  const pieces = useMemo(() => day ? dayPieces(day, segs, day === today ? nowMin : null) : [], [day, segs, today, nowMin]);
  const [open, setOpen] = useState(false);
  if (!day) return null;
  const LIMIT = 4, folded = pieces.length > LIMIT && !open;
  const visible = folded ? pieces.slice(-LIMIT) : pieces;
  return (
    <div className="mt-3 rounded-[18px] bg-sand/60 p-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <div className="text-[15px] font-bold">{wdLong(day).replace(/^./, c => c.toUpperCase())} {dnum(day)} de {monthShort(day)}</div>
        {row.total > 0 && <div className="text-[13px] text-muted">Noche {fmtDur(row.night)} · Siestas {fmtDur(row.nap)}</div>}
      </div>
      {pieces.length === 0 ? <p className="mt-2 text-[13px] text-muted">Sin registros este día.</p> : (
        <ul className="mt-2 divide-y divide-line/70">
          {visible.map(p => {
            const on = piece === pieceKey(p), s = p.session, cross = s && (dayOf(s.start) !== day || dayOf(s.to) !== day);
            return (
              <li key={pieceKey(p)}>
                <button type="button" onClick={() => onPiece(pieceKey(p))} aria-pressed={on} className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-2 text-left ${on ? 'bg-white shadow-[0_0_0_1px_var(--color-line)]' : ''}`}>
                  <span className="size-3 flex-none rounded-full" style={{ background: COLOR[p.kind] }} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold leading-tight">{KINDS[p.kind]}{s?.open ? ' · en curso' : ''}</span>
                    <span className="block text-[13px] leading-snug text-muted">{s ? sessionSpan(s, day) : `${clk(p.from)} → ${clk(p.to)}`}</span>
                  </span>
                  <span className="flex-none text-right">
                    <span className="block text-[14px] font-bold tabular-nums">{fmtDur(s ? durMin(s) : p.to - p.from)}</span>
                    {cross && <span className="block text-[12px] text-muted">{fmtDur(p.to - p.from)} este día</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {pieces.length > LIMIT && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mx-auto mt-1 flex min-h-11 items-center gap-1 rounded-full px-3 text-[13px] font-bold text-brand hover:bg-white/70">{open ? 'Ver menos' : `Ver los ${pieces.length} tramos del día`}</button>}
    </div>
  );
}

/* ───────────── Horarios en 24 horas ───────────── */

const compact = (m) => { m = Math.round(m); if (m < 60) return `${m} min`; const h = Math.floor(m / 60), r = m % 60; return r ? `${h} h ${r}` : `${h} h`; };

export function Timeline({ rows, segs, sel, onSel, today, nowMin }) {
  const [boxRef, W] = useWidth();
  const L = 46, R = 6, T = 22;
  const rh = rows.length <= 7 ? 40 : rows.length <= 14 ? 30 : 19, bh = rows.length <= 7 ? 30 : rows.length <= 14 ? 22 : 14;
  const H = T + rows.length * rh + 4, pw = Math.max(0, W - L - R);
  const x = (m) => L + (m / 1440) * pw;
  const idx = Object.fromEntries(rows.map((r, i) => [r.day, i]));
  const hours = Array.from({ length: 13 }, (_, i) => i * 2);
  const wide = W >= 640;
  const key = (g) => `${g.day}-${g.kind}-${g.from}`;
  // Tramos despierto: los huecos entre sueños de cada día (hoy solo hasta ahora)
  const awake = useMemo(() => rows.flatMap(r => dayPieces(r.day, segs, r.day === today ? nowMin : null).filter(p => p.kind === 'awake').map(p => ({ ...p, day: r.day }))), [rows, segs, today, nowMin]);
  return (
    <div ref={boxRef}>
      {W > 0 && (
        <svg width={W} height={H} role="group" aria-label="Línea de 24 horas con los horarios de sueño de cada día. Hay una vista en tabla disponible." className="block">
          <rect x={x(0)} y={T - 4} width={x(360) - x(0)} height={H - T + 2} rx="8" fill="#F1ECFB" />
          <rect x={x(1140)} y={T - 4} width={x(1440) - x(1140)} height={H - T + 2} rx="8" fill="#F1ECFB" />
          {rows.map((r, i) => i % 2 === 0 && <rect key={r.day} x={L} y={T + i * rh} width={pw} height={rh} fill="#FFFFFF" opacity="0.6" />)}
          {hours.map(h => <g key={h}><line x1={x(h * 60)} x2={x(h * 60)} y1={T - 4} y2={H - 2} stroke={h === 0 || h === 24 ? BASE : GRID} />
            <text x={x(h * 60)} y={13} textAnchor={wide ? (h === 0 ? 'start' : h === 24 ? 'end' : 'middle') : 'middle'} fontSize={wide ? 11 : 10} fill={AXIS}>{wide ? `${String(h).padStart(2, '0')}:00` : String(h).padStart(2, '0')}</text></g>)}
          {rows.map((r, i) => <text key={r.day} x={L - 7} y={T + i * rh + rh / 2 + 4} textAnchor="end" fontSize="11" fill={AXIS}>{wd(r.day)} {dnum(r.day)}</text>)}
          {awake.filter(a => a.day in idx).map(a => {
            const top = T + idx[a.day] * rh + (rh - bh) / 2, w = Math.max(4, x(a.to) - x(a.from) - 1);
            return (
              <g key={`aw-${a.day}-${a.from}`} aria-hidden="true">
                <rect x={x(a.from)} y={top} width={w} height={bh} rx={Math.max(1, Math.min(6, w / 4))} fill={AWAKE} />
                {w >= 44 && bh >= 22 && <text x={x(a.from) + w / 2} y={top + bh / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill={AXIS}>{compact(a.to - a.from)}</text>}
              </g>
            );
          })}
          {segs.filter(g => g.day in idx).map(g => {
            const top = T + idx[g.day] * rh + (rh - bh) / 2, w = Math.max(6, x(g.to) - x(g.from) - 1);
            const on = sel === key(g), s = g.session;
            const night = g.kind === 'night';
            return (
              <g key={key(g)} tabIndex={0} role="button" aria-pressed={on} aria-label={`${KIND[g.kind]} ${hhmm(s.start)} a ${s.open ? 'ahora' : hhmm(s.end)}`}
                onClick={() => onSel(on ? null : key(g))} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSel(on ? null : key(g)); } }} className="cursor-pointer outline-none">
                <rect x={x(g.from) - 1} y={T + idx[g.day] * rh} width={w + 2} height={rh} fill="transparent" />
                <rect x={x(g.from)} y={top} width={w} height={bh} rx={Math.max(1, Math.min(6, w / 4))} fill={night ? NIGHT : NAP} stroke={on ? '#1F2437' : 'none'} strokeWidth="2" opacity={sel && !on ? 0.5 : 1} />
                {w >= 40 && bh >= 22 && <text x={x(g.from) + w / 2} y={top + bh / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={night ? '#fff' : NAP_INK} pointerEvents="none">{compact(g.to - g.from)}</text>}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

export const segKey = (g) => `${g.day}-${g.kind}-${g.from}`;

// Franja con el horario del bloque elegido
export function BlockInfo({ g }) {
  if (!g) return <p className="mt-3 rounded-[14px] bg-sand/60 px-3.5 py-2.5 text-[13px] text-muted">Toca un bloque para ver a qué hora empezó y terminó.</p>;
  const s = g.session;
  return (
    <div role="status" className="mt-3 flex items-center gap-3 rounded-[14px] bg-sand/60 px-3.5 py-2.5">
      <span className="size-3 flex-none rounded-full" style={{ background: g.kind === 'night' ? NIGHT : NAP }} />
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold leading-tight">{KIND[g.kind]}{s.open ? ' · en curso' : ''} · {wd(dayOf(s.start))} {dnum(dayOf(s.start))}</div>
        <div className="text-[13px] leading-snug text-muted">{hhmm(s.start)}{dayOf(s.start) !== dayOf(s.to) ? ` (${wd(dayOf(s.start))})` : ''} → {s.open ? 'ahora' : hhmm(s.end)}{dayOf(s.start) !== dayOf(s.to) ? ` (${wd(dayOf(s.to))})` : ''}</div>
      </div>
      <div className="flex-none text-[14px] font-bold tabular-nums">{fmtDur(durMin(s))}</div>
    </div>
  );
}

/* ───────────── Tendencia: total, noche y siestas por día ───────────── */

const SERIES = [
  { key: 'total', label: 'Total', color: TOTAL, w: 2.5 },
  { key: 'night', label: 'Noche', color: NIGHT, w: 2 },
  { key: 'nap', label: 'Siestas', color: NAP, w: 2 },
];
export const TrendLegend = () => (
  <div className="flex flex-wrap gap-x-4 gap-y-1">{SERIES.map(s => <span key={s.key} className="inline-flex items-center gap-2 text-[13px] text-muted"><span className="h-[3px] w-4 rounded" style={{ background: s.color }} />{s.label}</span>)}<Swatch color={BAND}>Referencia</Swatch></div>
);

// Curva suave que pasa por todos los puntos sin pasarse de los valores (spline monótono)
function smoothPath(pts) {
  const n = pts.length;
  if (n < 3) return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ');
  const dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], h = Math.hypot(a, b);
    if (h > 3) { t[i] = 3 * a / h * m[i]; t[i + 1] = 3 * b / h * m[i]; }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) d += ` C${pts[i][0] + dx[i] / 3},${pts[i][1] + t[i] * dx[i] / 3} ${pts[i + 1][0] - dx[i] / 3},${pts[i + 1][1] - t[i + 1] * dx[i] / 3} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  return d;
}

export function TrendChart({ rows, refRange, onlyTotal }) {
  const [boxRef, W] = useWidth();
  const [tip, setTip] = useState(null);
  const H = 230, L = 38, R = 10, T = 14, B = 28, ph = H - T - B;
  const top = Math.max(...rows.map(r => r.total), 0) / 60;
  const maxH = Math.max(16, Math.ceil(Math.max(top, refRange.max) / 2) * 2);
  const pw = Math.max(0, W - L - R), slot = rows.length ? pw / rows.length : 0;
  const y = (h) => T + ph - (h / maxH) * ph;
  const ticks = []; for (let t = 0; t <= maxH; t += 2) ticks.push(t);
  const every = slot >= 40 ? 1 : slot >= 18 ? 2 : slot >= 11 ? 3 : 5;
  const series = onlyTotal ? SERIES.slice(0, 1) : SERIES;
  const withData = rows.map((r, i) => ({ r, i, x: L + slot * i + slot / 2 })).filter(p => p.r.total > 0);
  const runs = [];
  for (const p of withData) { const run = runs[runs.length - 1]; if (run && run[run.length - 1].i === p.i - 1) run.push(p); else runs.push([p]); }
  const show = (r, i) => () => setTip({ x: L + slot * i + slot / 2, y: Math.max(0, y(r.total / 60) - 112), title: `${wd(r.day)} ${dnum(r.day)} ${monthShort(r.day)}`, rows: [{ label: 'Total', value: r.total ? fmtDur(r.total) : '—', color: TOTAL }, { label: 'Noche', value: fmtDur(r.night), color: NIGHT }, { label: 'Siestas', value: fmtDur(r.nap), color: NAP }] });
  const left = tip ? Math.min(Math.max(tip.x, 90), Math.max(90, W - 90)) : 0;
  return (
    <div ref={boxRef} className="relative" onPointerLeave={() => setTip(null)}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label="Evolución de las horas de sueño por día: total, noche y siestas, frente a la zona de referencia. Hay una vista en tabla disponible." className="block">
          <rect x={L} y={y(refRange.max)} width={pw} height={y(refRange.min) - y(refRange.max)} rx="6" fill={BAND} />
          {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? BASE : GRID} /><text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={AXIS}>{t} h</text></g>)}
          {W >= 420 && <text x={W - R - 8} y={y(refRange.max) + 15} textAnchor="end" fontSize="11" fontWeight="600" fill="#4B3F94">Referencia {refRange.min}–{refRange.max} h</text>}
          {[...series].reverse().map(s => runs.map((run, k) => {
            const pts = run.map(p => [p.x, y(p.r[s.key] / 60)]);
            return run.length > 1 && <path key={`${s.key}${k}`} d={smoothPath(pts)} fill="none" stroke={s.color} strokeWidth={s.w} strokeLinejoin="round" strokeLinecap="round" />;
          }))}
          {[...series].reverse().map(s => withData.map(p => (s.key === 'total' || slot >= 14 || run1(runs, p)) && <circle key={`${s.key}${p.i}`} cx={p.x} cy={y(p.r[s.key] / 60)} r={s.key === 'total' ? (slot < 14 ? 3 : 4.5) : (slot < 14 ? 2 : 3)} fill={s.color} stroke="#fff" strokeWidth={slot < 14 ? 0 : 1.5} />))}
          {rows.map((r, i) => (
            <g key={r.day} tabIndex={0} aria-label={`${wd(r.day)} ${dnum(r.day)}: noche ${fmtDur(r.night)}, siestas ${fmtDur(r.nap)}`} onFocus={show(r, i)} onBlur={() => setTip(null)} onPointerDown={show(r, i)} onPointerMove={show(r, i)} className="outline-none">
              <rect x={L + slot * i} y={T} width={slot} height={ph + B} fill="transparent" />
              {i % every === 0 && <text x={L + slot * i + slot / 2} y={H - 8} textAnchor="middle" fontSize="11" fill={AXIS}>{every === 1 && slot >= 40 ? `${wd(r.day)} ${dnum(r.day)}` : dnum(r.day)}</text>}
            </g>
          ))}
          {withData.length === 0 && <text x={L + pw / 2} y={T + ph / 2} textAnchor="middle" fontSize="12" fill={AXIS}>Sin registros en este periodo</text>}
        </svg>
      )}
      {tip && (
        <div role="status" className="pointer-events-none absolute z-10 w-[176px] -translate-x-1/2 rounded-xl border border-line bg-white px-3 py-2 text-[13px] shadow-lg" style={{ left, top: tip.y }}>
          <div className="mb-1 font-semibold text-ink">{tip.title}</div>
          {tip.rows.map(r => (
            <div key={r.label} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-muted"><span className="w-3 rounded" style={{ background: r.color, height: 3 }} />{r.label}</span>
              <span className="font-semibold text-ink">{r.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
const run1 = (runs, p) => runs.some(r => r.length === 1 && r[0] === p);
