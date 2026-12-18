import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { ageMonthsFloat } from '../lib/dates.js';
import { addDays, dayOf, fmtDur, fmtHours, perDay, reference, stats, withEnd } from '../lib/sleep.js';
import { Card, Icon } from './ui.jsx';
import { TrendChart, TrendLegend } from './SleepCharts.jsx';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const lastOfMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const dec = (n) => n.toFixed(1).replace('.', ',');

const Mini = ({ label, value, sub }) => (
  <div className="rounded-[18px] bg-sand/60 p-3.5">
    <div className="text-[13px] font-semibold text-muted">{label}</div>
    <div className="mt-0.5 text-[24px] font-semibold leading-tight">{value}</div>
    <div className="mt-0.5 text-[12px] leading-snug text-muted">{sub}</div>
  </div>
);

export default function SleepMonth({ baby, now, version }) {
  const today = dayOf(now);
  const bornMonth = baby.birth_date.slice(0, 7);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [raw, setRaw] = useState(null);
  const first = month + '-01', last = lastOfMonth(month);
  const end = last > today ? today : last;

  useEffect(() => {
    let dead = false; setRaw(null);
    api(`/babies/${baby.id}/sleep?from=${addDays(first, -1)}&to=${last}`).then(r => !dead && setRaw(r)).catch(() => !dead && setRaw([]));
    return () => { dead = true; };
  }, [baby.id, month, version]);

  const days = useMemo(() => { const out = []; for (let d = first; d <= end; d = addDays(d, 1)) out.push(d); return out; }, [first, end]);
  const list = useMemo(() => raw ? withEnd(raw, now).filter(s => dayOf(s.to) >= first && dayOf(s.start) <= end) : [], [raw, now, first, end]);
  const rows = useMemo(() => perDay(list, days), [list, days]);
  const st = useMemo(() => stats(list, rows, month === today.slice(0, 7) ? today : '', now), [list, rows, today, now, month]);
  const ref = reference(ageMonthsFloat(baby.birth_date, end));
  const withData = rows.filter(r => r.total > 0 && r.day !== today);
  const trend = useMemo(() => {
    if (withData.length < 10) return null;
    const a = withData.slice(0, 5), b = withData.slice(-5);
    const m = (x) => x.reduce((s, r) => s + r.total, 0) / x.length;
    return m(b) - m(a);
  }, [withData]);

  return (
    <Card className="mb-5 px-4 pb-4 pt-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[15px] font-bold">Resumen del mes</div>
          <div className="text-[13px] text-muted">Cómo va evolucionando el sueño de {baby.name}</div>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Cambiar de mes">
          <button aria-label="Mes anterior" disabled={month <= bornMonth} onClick={() => setMonth(shiftMonth(month, -1))} className="flex size-10 items-center justify-center rounded-full border border-field bg-white text-ink hover:bg-sand disabled:opacity-40"><Icon name="back" size={20} /></button>
          <span className="min-w-[128px] text-center text-sm font-semibold capitalize" aria-live="polite">{MONTHS[+month.slice(5) - 1]} {month.slice(0, 4)}</span>
          <button aria-label="Mes siguiente" disabled={month >= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, 1))} className="flex size-10 items-center justify-center rounded-full border border-field bg-white text-ink hover:bg-sand disabled:opacity-40"><Icon name="back" size={20} className="rotate-180" /></button>
        </div>
      </div>

      {raw === null ? <div className="py-10 text-center text-sm text-muted">Cargando…</div> : st.days === 0 ? (
        <p className="py-8 text-center text-sm text-muted">No hay registros de sueño en este mes.</p>
      ) : <>
        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Mini label="Sueño diario" value={fmtHours(st.total)} sub="Promedio por día" />
          <Mini label="Sueño nocturno" value={fmtHours(st.night)} sub="Promedio por día" />
          <Mini label="Siestas" value={fmtHours(st.napTotal)} sub="Promedio por día" />
          <Mini label="Siestas por día" value={dec(st.napsPerDay)} sub={st.napAvg == null ? 'Sin siestas' : `Duran ${fmtDur(st.napAvg)} en promedio`} />
        </div>
        {trend != null && (
          <p className="mt-3 rounded-[14px] bg-lilac/40 px-3.5 py-2.5 text-[13px] leading-snug text-lilac-ink">
            {Math.abs(trend) < 15 ? 'El sueño total se ha mantenido estable durante el mes.' : `Comparando los primeros y los últimos días registrados, el sueño total ${trend > 0 ? 'subió' : 'bajó'} ${fmtDur(Math.abs(trend))} por día.`}
          </p>
        )}
        <div className="mt-4"><TrendLegend /></div>
        <div className="mt-2"><TrendChart rows={rows} refRange={ref} /></div>
        <p className="mt-2 text-[12px] leading-snug text-muted">Promedios de {st.days} {st.days === 1 ? 'día con registros' : 'días con registros'}{month === today.slice(0, 7) && st.days > 0 ? ' (hoy no cuenta hasta que termine)' : ''}. La zona sombreada es el rango de referencia general para la edad; no es un diagnóstico. Toca un día para ver su detalle.</p>
      </>}
    </Card>
  );
}
