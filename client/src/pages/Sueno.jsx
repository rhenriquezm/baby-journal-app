import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { ageMonthsFloat, fmtWeekday } from '../lib/dates.js';
import { KIND, NAP, NIGHT, addDays, clock, dayOf, durMin, fmtDur, fmtHours, hhmm, nowStamp, perDay, reference, segments, stats, withEnd, ms } from '../lib/sleep.js';
import SleepModal from '../components/SleepModal.jsx';
import { Button, Card, ConfirmModal, ErrorText, H2, Icon, PageHeader, Pill } from '../components/ui.jsx';

const WD = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const wd = (day) => WD[new Date(day + 'T12:00:00Z').getUTCDay()];
const dnum = (day) => +day.slice(8, 10);
const MS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const monthShort = (day) => MS[+day.slice(5, 7) - 1];
const RANGES = [7, 14, 30];
const AXIS = '#5E6578', GRID = '#F0E4EC', BASE = '#DCCFE3';

function useWidth() {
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

const Swatch = ({ color, children }) => <span className="inline-flex items-center gap-2 text-[13px] text-muted"><span className="h-2.5 w-4 rounded-[3px]" style={{ background: color }} />{children}</span>;
const Legend = () => <div className="flex flex-wrap gap-x-5 gap-y-1"><Swatch color={NIGHT}>Noche</Swatch><Swatch color={NAP}>Siestas</Swatch></div>;
const LegendDaily = () => <div className="flex flex-wrap gap-x-5 gap-y-1"><span className="inline-flex items-center gap-2 text-[13px] text-muted"><span className="size-2.5 rounded-full" style={{ background: '#5A67D8' }} />Total por día</span><Swatch color="#E9E1FB">Zona de referencia</Swatch></div>;

function Tip({ tip, width }) {
  if (!tip) return null;
  const left = Math.min(Math.max(tip.x, 90), Math.max(90, width - 90));
  return (
    <div role="status" className="pointer-events-none absolute z-10 w-[176px] -translate-x-1/2 rounded-xl border border-line bg-white px-3 py-2 text-[13px] shadow-lg" style={{ left, top: tip.y }}>
      <div className="mb-1 font-semibold text-ink">{tip.title}</div>
      {tip.rows.map(r => (
        <div key={r.label} className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-muted">{r.color && <span className="h-0.5 w-3 rounded" style={{ background: r.color, height: 3 }} />}{r.label}</span>
          <span className="font-semibold text-ink">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

const BAND = '#E9E1FB';

// Línea de horas totales por día, como el gráfico de crecimiento: zona de referencia sombreada y puntos sobre la línea
function DailyChart({ rows, refRange }) {
  const [boxRef, W] = useWidth();
  const [tip, setTip] = useState(null);
  const H = 220, L = 38, R = 10, T = 14, B = 28, ph = H - T - B;
  const top = Math.max(...rows.map(r => r.total), 0) / 60;
  const maxH = Math.max(16, Math.ceil(Math.max(top, refRange.max) / 2) * 2);
  const pw = Math.max(0, W - L - R), slot = rows.length ? pw / rows.length : 0;
  const y = (h) => T + ph - (h / maxH) * ph;
  const ticks = []; for (let t = 0; t <= maxH; t += 2) ticks.push(t);
  const every = slot >= 40 ? 1 : slot >= 18 ? 2 : 5;
  const pts = rows.map((r, i) => ({ r, i, x: L + slot * i + slot / 2, y: y(r.total / 60) })).filter(p => p.r.total > 0);
  const runs = []; // tramos de días seguidos con datos
  for (const p of pts) { const run = runs[runs.length - 1]; if (run && run[run.length - 1].i === p.i - 1) run.push(p); else runs.push([p]); }
  const dot = slot < 14 ? 3 : 5;
  const show = (r, i) => () => setTip({ x: L + slot * i + slot / 2, y: Math.max(0, y(r.total / 60) - 104), title: `${wd(r.day)} ${dnum(r.day)}`, rows: [{ label: 'Noche', value: fmtDur(r.night), color: NIGHT }, { label: 'Siestas', value: fmtDur(r.nap), color: NAP }, { label: 'Total', value: r.total ? fmtDur(r.total) : '—' }] });
  const lastPt = pts[pts.length - 1];
  return (
    <div ref={boxRef} className="relative" onPointerLeave={() => setTip(null)}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label="Horas de sueño totales por día frente a la zona de referencia. Hay una vista en tabla disponible." className="block">
          <rect x={L} y={y(refRange.max)} width={pw} height={y(refRange.min) - y(refRange.max)} rx="6" fill={BAND} />
          {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? BASE : GRID} strokeWidth="1" /><text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={AXIS}>{t} h</text></g>)}
          {W >= 420 && <text x={W - R - 8} y={y(refRange.max) + 15} textAnchor="end" fontSize="11" fontWeight="600" fill="#4B3F94">Referencia {refRange.min}–{refRange.max} h</text>}
          {runs.map((run, k) => run.length > 1 && <polygon key={`a${k}`} points={`${run[0].x},${y(0)} ${run.map(p => `${p.x},${p.y}`).join(' ')} ${run[run.length - 1].x},${y(0)}`} fill="#5A67D8" opacity="0.08" />)}
          {runs.map((run, k) => run.length > 1 && <polyline key={`l${k}`} points={run.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#5A67D8" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />)}
          {pts.map(p => p === lastPt
            ? <circle key={p.i} cx={p.x} cy={p.y} r={dot + 2} fill="#fff" stroke="#5A67D8" strokeWidth="3" />
            : <circle key={p.i} cx={p.x} cy={p.y} r={dot} fill="#5A67D8" />)}
          {rows.map((r, i) => (
            <g key={r.day} tabIndex={0} aria-label={`${wd(r.day)} ${dnum(r.day)}: noche ${fmtDur(r.night)}, siestas ${fmtDur(r.nap)}`} onFocus={show(r, i)} onBlur={() => setTip(null)} onPointerMove={show(r, i)} className="outline-none">
              <rect x={L + slot * i} y={T} width={slot} height={ph + B} fill="transparent" />
              {i % every === 0 && <text x={L + slot * i + slot / 2} y={H - 8} textAnchor="middle" fontSize="11" fill={AXIS}>{every === 1 && slot >= 40 ? `${wd(r.day)} ${dnum(r.day)}` : dnum(r.day)}</text>}
            </g>
          ))}
          {pts.length === 0 && <text x={L + pw / 2} y={T + ph / 2} textAnchor="middle" fontSize="12" fill={AXIS}>Sin registros en este periodo</text>}
        </svg>
      )}
      <Tip tip={tip} width={W} />
    </div>
  );
}

// Una fila por día con las noches y siestas sobre las 24 h; las horas nocturnas van sombreadas
function Timeline({ rows, segs }) {
  const [boxRef, W] = useWidth();
  const [tip, setTip] = useState(null);
  const L = 52, R = 10, T = 24;
  const rh = rows.length <= 7 ? 30 : rows.length <= 14 ? 22 : 13, bh = Math.min(16, rh - 6);
  const H = T + rows.length * rh + 6, pw = Math.max(0, W - L - R);
  const x = (m) => L + (m / 1440) * pw;
  const idx = Object.fromEntries(rows.map((r, i) => [r.day, i]));
  const hours = Array.from({ length: 13 }, (_, i) => i * 2);
  const wide = W >= 640;
  const show = (g) => () => { const s = g.session; setTip({ x: x((g.from + g.to) / 2), y: T + idx[g.day] * rh + rh, title: `${KIND[s.kind]}${s.open ? ' · en curso' : ''}`, rows: [{ label: 'Horario', value: `${hhmm(s.start)} – ${s.open ? 'ahora' : hhmm(s.end)}` }, { label: 'Duración', value: fmtDur(durMin(s)) }] }); };
  return (
    <div ref={boxRef} className="relative" onPointerLeave={() => setTip(null)}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label="Línea de 24 horas con los horarios de sueño de cada día. Hay una vista en tabla disponible." className="block">
          <rect x={x(0)} y={T - 4} width={x(360) - x(0)} height={H - T} rx="8" fill="#F1ECFB" />
          <rect x={x(1140)} y={T - 4} width={x(1440) - x(1140)} height={H - T} rx="8" fill="#F1ECFB" />
          {rows.map((r, i) => i % 2 === 0 && <rect key={r.day} x={L} y={T + i * rh} width={pw} height={rh} fill="#FFFFFF" opacity="0.55" />)}
          {hours.map(h => <g key={h}><line x1={x(h * 60)} x2={x(h * 60)} y1={T - 4} y2={H - 2} stroke={h === 0 || h === 24 ? BASE : GRID} />
            <text x={x(h * 60)} y={13} textAnchor={wide ? (h === 0 ? 'start' : h === 24 ? 'end' : 'middle') : 'middle'} fontSize={wide ? 11 : 10} fill={AXIS}>{wide ? `${String(h).padStart(2, '0')}:00` : String(h).padStart(2, '0')}</text></g>)}
          {rows.map((r, i) => <text key={r.day} x={L - 8} y={T + i * rh + rh / 2 + 4} textAnchor="end" fontSize="11" fill={AXIS}>{wd(r.day)} {dnum(r.day)}</text>)}
          {segs.filter(g => g.day in idx).map((g, k) => {
            const top = T + idx[g.day] * rh + (rh - bh) / 2;
            return (
              <g key={k} tabIndex={0} aria-label={`${KIND[g.session.kind]} ${hhmm(g.session.start)} a ${g.session.open ? 'ahora' : hhmm(g.session.end)}`} onFocus={show(g)} onBlur={() => setTip(null)} onPointerMove={show(g)} className="outline-none">
                <rect x={x(g.from) - 1} y={T + idx[g.day] * rh} width={Math.max(8, x(g.to) - x(g.from) + 2)} height={rh} fill="transparent" />
                <rect x={x(g.from)} y={top} width={Math.max(4, x(g.to) - x(g.from) - 1)} height={bh} rx={bh / 2} fill={g.kind === 'night' ? NIGHT : NAP} />
              </g>
            );
          })}
        </svg>
      )}
      <Tip tip={tip} width={W} />
    </div>
  );
}

function DataTable({ rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[320px] text-left text-sm">
        <caption className="sr-only">Horas de sueño por día</caption>
        <thead><tr className="border-b border-line text-[13px] text-muted"><th scope="col" className="py-2 pr-3 font-semibold">Día</th><th scope="col" className="py-2 pr-3 font-semibold">Noche</th><th scope="col" className="py-2 pr-3 font-semibold">Siestas</th><th scope="col" className="py-2 font-semibold">Total</th></tr></thead>
        <tbody>{[...rows].reverse().map(r => <tr key={r.day} className="border-b border-line/70 last:border-0"><th scope="row" className="py-2 pr-3 font-medium">{wd(r.day)} {dnum(r.day)}</th><td className="py-2 pr-3 tabular-nums">{r.night ? fmtDur(r.night) : '—'}</td><td className="py-2 pr-3 tabular-nums">{r.nap ? fmtDur(r.nap) : '—'}</td><td className="py-2 font-semibold tabular-nums">{r.total ? fmtDur(r.total) : '—'}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

const Tile = ({ label, value, sub, children }) => (
  <Card className="flex h-full flex-col p-4">
    <div className="truncate text-[13px] font-semibold text-muted">{label}</div>
    <div className="mt-1 text-[28px] font-semibold leading-tight">{value}</div>
    <div className="mt-1 min-h-[2.5em] text-[13px] leading-snug text-muted">{sub}</div>
    {children && <div className="mt-auto">{children}</div>}
  </Card>
);

function Hero({ list, now, canEdit, onStart, onWake, busy }) {
  const open = list.find(s => s.open);
  const last = list.find(s => !s.open);
  const sleeping = !!open;
  const mins = open ? durMin(open) : last ? (ms(now) - ms(last.end)) / 60000 : null;
  return (
    <Card className={`mb-5 overflow-hidden p-5 sm:p-6 ${sleeping ? 'bg-lilac/60' : ''}`}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className={`hidden size-14 flex-none items-center justify-center rounded-2xl sm:flex ${sleeping ? 'bg-white text-lilac-ink' : 'bg-butter text-butter-ink'}`}><Icon name={sleeping ? 'moon' : 'sun'} size={30} /></div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-muted">{sleeping ? `${KIND[open.kind] === 'Noche' ? 'Durmiendo' : 'En siesta'} desde las ${hhmm(open.start)}` : last ? 'Despierto desde hace' : 'Todavía sin registros'}</div>
            <div className="whitespace-nowrap text-[44px] font-semibold leading-tight sm:text-5xl">{mins == null ? '—' : fmtDur(mins)}</div>
            {!sleeping && last && <div className="text-[13px] text-muted">Despertó a las {hhmm(last.end)}{dayOf(last.end) !== dayOf(now) ? ` del ${fmtWeekday(dayOf(last.end))}` : ''}</div>}
          </div>
        </div>
        {canEdit && (sleeping
          ? <Button onClick={onWake} disabled={busy} className="sm:min-w-[170px]">Se despertó</Button>
          : <div className="flex flex-col gap-3 sm:flex-row"><Button variant="ghost" onClick={() => onStart('nap')} disabled={busy}>Empezar siesta</Button><Button onClick={() => onStart('night')} disabled={busy}>A dormir (noche)</Button></div>)}
      </div>
    </Card>
  );
}

export default function Sueno() {
  const { baby, canEdit } = useApp();
  const [raw, setRaw] = useState(null);
  const [range, setRange] = useState(7);
  const [table, setTable] = useState(false);
  const [modal, setModal] = useState(null); // 'new' | sesión
  const [deleting, setDeleting] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [now, setNow] = useState(nowStamp());
  const [offset, setOffset] = useState(0); // días hacia atrás del final del periodo
  const [win, setWin] = useState(null);     // registros del periodo cuando se mira el pasado
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const today = dayOf(now);
  const endDay = addDays(today, -offset);

  useEffect(() => { const t = setInterval(() => setNow(nowStamp()), 30000); return () => clearInterval(t); }, []);
  const load = useCallback(async () => {
    if (!baby) return;
    try { setRaw(await api(`/babies/${baby.id}/sleep?from=${addDays(dayOf(nowStamp()), -31)}`)); } catch (e) { setErr(e.message); setRaw([]); }
  }, [baby?.id]);
  useEffect(() => { setRaw(null); setOffset(0); load(); }, [load]);
  // Periodos anteriores: se piden al servidor solo esos días (más un día antes por las noches que cruzan la medianoche)
  const loadWin = useCallback(async () => {
    if (!baby || offset === 0) { setWin(null); return; }
    try { setWin(await api(`/babies/${baby.id}/sleep?from=${addDays(endDay, -range)}&to=${endDay}`)); } catch (e) { setErr(e.message); setWin([]); }
  }, [baby?.id, offset, range, endDay]);
  useEffect(() => { loadWin(); }, [loadWin]);
  const reload = async () => { await load(); await loadWin(); };

  const list = useMemo(() => raw ? withEnd(raw, now) : [], [raw, now]);
  const days = useMemo(() => Array.from({ length: range }, (_, i) => addDays(endDay, i - range + 1)), [range, endDay]);
  const source = useMemo(() => offset === 0 ? list : win ? withEnd(win, now) : [], [offset, list, win, now]);
  const inRange = useMemo(() => source.filter(s => dayOf(s.to) >= days[0] && dayOf(s.start) <= endDay), [source, days, endDay]);
  const rows = useMemo(() => perDay(inRange, days), [inRange, days]);
  const segs = useMemo(() => segments(inRange), [inRange]);
  const st = useMemo(() => stats(inRange, rows, offset === 0 ? today : ''), [inRange, rows, today, offset]);
  if (!baby) return null;
  const ref = reference(ageMonthsFloat(baby.birth_date, endDay));
  const label = `${dnum(days[0])} ${monthShort(days[0])} – ${dnum(endDay)} ${monthShort(endDay)}`;
  const bornDay = baby.birth_date.slice(0, 10);

  const start = async (kind) => {
    setBusy(true); setErr('');
    try { await api(`/babies/${baby.id}/sleep`, 'POST', { kind, start: nowStamp() }); await reload(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const wake = async () => {
    const o = raw.find(s => !s.end); if (!o) return;
    setBusy(true); setErr('');
    try { await api(`/babies/${baby.id}/sleep/${o.id}`, 'PATCH', { kind: o.kind, start: o.start, end: nowStamp(), wakings: o.wakings, note: o.note }); await reload(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const shown = showAll ? inRange : inRange.slice(0, 8);
  const none = raw && raw.length === 0;
  const dash = '—';

  return (
    <div>
      <PageHeader title="Rutina de sueño" subtitle={`Noches y siestas de ${baby.name}`}>
        {canEdit && <Button className="hidden sm:block" onClick={() => setModal('new')}>Registrar sueño</Button>}
      </PageHeader>
      <ErrorText>{err}</ErrorText>
      {raw === null ? <div className="py-16 text-center text-muted">Cargando…</div> : <>
        <Hero list={list} now={now} canEdit={canEdit} onStart={start} onWake={wake} busy={busy} />
        {canEdit && <Button variant="ghost" className="mb-5 w-full sm:hidden" onClick={() => setModal('new')}>Registrar un sueño pasado</Button>}

        {none ? (
          <Card className="p-8 text-center"><div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-lilac text-lilac-ink"><Icon name="moon" size={30} /></div>
            <H2>Aún no hay registros</H2><p className="mx-auto mt-2 max-w-sm text-muted">Usa los botones de arriba cuando se duerma o registra un sueño pasado. Con unos días de datos verás aquí el resumen y los gráficos.</p></Card>
        ) : <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Periodo" className="inline-flex gap-1 rounded-full bg-white p-1 shadow-[0_0_0_1px_var(--color-line)]">
              {RANGES.map(n => <button key={n} aria-pressed={range === n} onClick={() => { setRange(n); setShowAll(false); }} className={`min-h-10 rounded-full px-4 text-sm font-bold ${range === n ? 'bg-brand text-white' : 'text-muted hover:bg-sand'}`}>{n} días</button>)}
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Cambiar de periodo">
              <button aria-label="Periodo anterior" disabled={addDays(endDay, -range) < bornDay} onClick={() => { setOffset(offset + range); setShowAll(false); }} className="flex size-10 items-center justify-center rounded-full border border-field bg-white text-ink hover:bg-sand disabled:opacity-40"><Icon name="back" size={20} /></button>
              <span className="min-w-[132px] text-center text-sm font-semibold" aria-live="polite">{offset === 0 ? 'Hasta hoy' : label}</span>
              <button aria-label="Periodo siguiente" disabled={offset === 0} onClick={() => { setOffset(Math.max(0, offset - range)); setShowAll(false); }} className="flex size-10 items-center justify-center rounded-full border border-field bg-white text-ink hover:bg-sand disabled:opacity-40"><Icon name="back" size={20} className="rotate-180" /></button>
              {offset > 0 && <button onClick={() => setOffset(0)} className="min-h-10 rounded-full px-3 text-sm font-bold text-brand">Hoy</button>}
            </div>
            <button aria-pressed={table} onClick={() => setTable(!table)} className="min-h-10 rounded-full border border-field bg-white px-4 text-sm font-bold text-ink hover:bg-sand">{table ? 'Ver gráficos' : 'Ver como tabla'}</button>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Tile label="Sueño por día" value={st.total == null ? dash : fmtHours(st.total)} sub={`Ref. ${ref.min}–${ref.max} h (${ref.label})`}>
              {st.total != null && <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#DDE0F8]" role="img" aria-label={`${fmtHours(st.total)} de ${ref.max} h`}><div className="h-full rounded-full" style={{ width: `${Math.min(100, (st.total / 60 / ref.max) * 100)}%`, background: NIGHT }} /></div>}
            </Tile>
            <Tile label="Noche" value={st.night == null ? dash : fmtHours(st.night)} sub={st.wakings == null ? 'Promedio por noche' : `${st.wakings.toFixed(1).replace('.', ',')} despertares por noche`} />
            <Tile label="Siestas por día" value={st.napsPerDay == null ? dash : st.napsPerDay.toFixed(1).replace('.', ',')} sub={st.napAvg == null ? 'Sin siestas' : `Duran ${fmtDur(st.napAvg)} en promedio`} />
            <Tile label="Se duerme" value={st.bedtime == null ? dash : clock(st.bedtime)} sub="Hora habitual de la noche" />
            <Tile label="Despierta" value={st.wake == null ? dash : clock(st.wake)} sub="Hora habitual de la mañana" />
            <Tile label="Días con datos" value={`${rows.filter(r => r.total > 0).length} de ${range}`} sub="Los promedios no cuentan hoy" />
          </div>

          {table ? (
            <Card className="mb-5 p-5"><H2 className="mb-3">Horas de sueño por día</H2><DataTable rows={rows} /></Card>
          ) : <>
            <Card className="mb-5 px-4 pb-4 pt-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><div className="text-[15px] font-bold">Horas de sueño por día</div><LegendDaily /></div>
              <div className="mt-3"><DailyChart rows={rows} refRange={ref} /></div>
              <p className="mt-2 text-[12px] leading-snug text-muted">Cada día natural, de 00:00 a 24:00. La zona sombreada es el rango de referencia general para la edad ({ref.min}–{ref.max} h); no es un diagnóstico. Toca un punto para ver noche y siestas.</p>
            </Card>
            <Card className="mb-5 px-4 pb-4 pt-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><div className="text-[15px] font-bold">Horarios en 24 horas</div><Legend /></div>
              <div className="mt-3"><Timeline rows={rows} segs={segs} /></div>
              <p className="mt-2 text-[12px] leading-snug text-muted">El fondo más oscuro marca la noche (00:00–06:00 y 19:00–24:00).</p>
            </Card>
          </>}

          <Card className="p-5">
            <H2 className="mb-3">{offset === 0 ? 'Registros recientes' : `Registros · ${label}`}</H2>
            <ul className="divide-y divide-line">
              {shown.map(s => (
                <li key={s.id} className="flex items-center gap-3 py-3">
                                    <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold"><Pill tone={s.kind === 'night' ? 'lilac' : 'butter'}>{KIND[s.kind]}</Pill><span>{hhmm(s.start)} → {s.open ? 'sigue durmiendo' : <>{hhmm(s.end)}{dayOf(s.end) !== dayOf(s.start) && <span className="font-normal text-muted"> (+1)</span>}</>}</span></div>
                    <div className="mt-0.5 text-[13px] leading-snug text-muted">{fmtDur(durMin(s))} · {fmtWeekday(dayOf(s.start))}{s.wakings != null ? ` · ${s.wakings} ${s.wakings === 1 ? 'despertar' : 'despertares'}` : ''}{s.note ? ` · ${s.note}` : ''}</div>
                  </div>
                  {canEdit && <div className="flex flex-none">
                    <button aria-label="Editar registro" onClick={() => setModal(raw.find(r => r.id === s.id))} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="edit" size={20} /></button>
                    <button aria-label="Eliminar registro" onClick={() => setDeleting(s)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="trash" size={20} /></button>
                  </div>}
                </li>
              ))}
            </ul>
            {inRange.length > 8 && <button onClick={() => setShowAll(!showAll)} className="mt-2 min-h-11 text-sm font-bold text-brand">{showAll ? 'Ver menos' : `Ver los ${inRange.length} registros`}</button>}
            {inRange.length === 0 && <p className="py-4 text-sm text-muted">No hay registros en este periodo.</p>}
          </Card>
        </>}
      </>}

      {modal && <SleepModal session={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSaved={reload} />}
      {deleting && <ConfirmModal title="Eliminar registro" onConfirm={async () => { await api(`/babies/${baby.id}/sleep/${deleting.id}`, 'DELETE', {}); await reload(); }} onClose={() => setDeleting(null)}>
        ¿Eliminar {deleting.kind === 'night' ? 'la noche' : 'la siesta'} del {fmtWeekday(dayOf(deleting.start))} a las {hhmm(deleting.start)}? No se puede deshacer.</ConfirmModal>}
    </div>
  );
}
