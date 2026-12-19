import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { ageMonthsFloat, fmtWeekday } from '../lib/dates.js';
import { KIND, addDays, clock, dayOf, durMin, fmtDur, fmtHours, hhmm, minOfDay, nowStamp, perDay, reference, segments, stats, withEnd, ms } from '../lib/sleep.js';
import SleepModal from '../components/SleepModal.jsx';
import SleepMonth from '../components/SleepMonth.jsx';
import { BlockInfo, DayDetail, Legend, Timeline, TrendLegend, WeekClocks, dnum, monthShort, segKey, wd } from '../components/SleepCharts.jsx';
import { Button, Card, ConfirmModal, ErrorText, H2, Icon, PageHeader, Pill } from '../components/ui.jsx';

const RANGES = [7, 14, 30];

function DataTable({ rows, today }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[320px] text-left text-sm">
        <caption className="sr-only">Horas de sueño por día</caption>
        <thead><tr className="border-b border-line text-[13px] text-muted"><th scope="col" className="py-2 pr-3 font-semibold">Día</th><th scope="col" className="py-2 pr-3 font-semibold">Noche</th><th scope="col" className="py-2 pr-3 font-semibold">Siestas</th><th scope="col" className="py-2 pr-3 font-semibold">Total</th><th scope="col" className="py-2 font-semibold">Despierto</th></tr></thead>
        <tbody>{[...rows].reverse().map(r => <tr key={r.day} className="border-b border-line/70 last:border-0"><th scope="row" className="py-2 pr-3 font-medium">{wd(r.day)} {dnum(r.day)}</th><td className="py-2 pr-3 tabular-nums">{r.night ? fmtDur(r.night) : '—'}</td><td className="py-2 pr-3 tabular-nums">{r.nap ? fmtDur(r.nap) : '—'}</td><td className="py-2 pr-3 font-semibold tabular-nums">{r.total ? fmtDur(r.total) : '—'}</td><td className="py-2 tabular-nums">{r.total && r.day !== today ? fmtDur(1440 - r.total) : '—'}</td></tr>)}</tbody>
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
  const [sel, setSel] = useState({ day: null, piece: null });
  const [blk, setBlk] = useState(null);
  const [allDays, setAllDays] = useState(false);   // relojes: últimos 4 días o los 7
  const [version, setVersion] = useState(0);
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
  const reload = async () => { await load(); await loadWin(); setVersion(v => v + 1); };

  const list = useMemo(() => raw ? withEnd(raw, now) : [], [raw, now]);
  const days = useMemo(() => Array.from({ length: range }, (_, i) => addDays(endDay, i - range + 1)), [range, endDay]);
  const source = useMemo(() => offset === 0 ? list : win ? withEnd(win, now) : [], [offset, list, win, now]);
  const inRange = useMemo(() => source.filter(s => dayOf(s.to) >= days[0] && dayOf(s.start) <= endDay), [source, days, endDay]);
  const rows = useMemo(() => perDay(inRange, days), [inRange, days]);
  const segs = useMemo(() => segments(inRange), [inRange]);
  const st = useMemo(() => stats(inRange, rows, offset === 0 ? today : '', now), [inRange, rows, today, offset, now]);
  // Siestas del periodo: cuántas hubo (por día en que empezaron) y cuánto sumaron
  const napCount = useMemo(() => inRange.filter(s => s.kind === 'nap' && days.includes(dayOf(s.start))).length, [inRange, days]);
  const napMinutes = useMemo(() => rows.reduce((a, r) => a + r.nap, 0), [rows]);
  // Siestas del último día del periodo (hoy, si se mira el periodo actual)
  const dayNaps = useMemo(() => inRange.filter(s => s.kind === 'nap' && dayOf(s.start) === endDay).length, [inRange, endDay]);
  const dayNapMin = rows.find(r => r.day === endDay)?.nap || 0;
  const weekDays = useMemo(() => days.slice(-(allDays ? 7 : 4)), [days, allDays]);
  const weekRows = useMemo(() => rows.filter(r => weekDays.includes(r.day)), [rows, weekDays]);
  const nowMin = minOfDay(now);
  // Día elegido en los relojes: por defecto el último con registros de la semana
  const selDay = sel.day && weekDays.includes(sel.day) ? sel.day : ([...weekRows].reverse().find(r => r.total > 0)?.day || weekDays[weekDays.length - 1]);
  const selPiece = sel.day === selDay ? sel.piece : null;
  const blockSeg = useMemo(() => blk ? segs.find(g => segKey(g) === blk) : null, [blk, segs]);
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
  const shown = showAll || inRange.length <= 6 ? inRange : inRange.slice(0, 5);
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
            <Tile label="Sueño total" value={st.total == null ? dash : fmtHours(st.total)} sub={`Ref. ${ref.min}–${ref.max} h (${ref.label})`}>
              {st.total != null && <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#DDE0F8]" role="img" aria-label={`${fmtHours(st.total)} de ${ref.max} h`}><div className="h-full rounded-full" style={{ width: `${Math.min(100, (st.total / 60 / ref.max) * 100)}%`, background: '#5A67D8' }} /></div>}
            </Tile>
            <Tile label="Tiempo despierto" value={st.awake == null ? dash : fmtHours(st.awake)} sub="Promedio por día" />
            <Tile label="Siestas por día" value={st.napsPerDay == null ? dash : st.napsPerDay.toFixed(1).replace('.', ',')} sub={st.napAvg == null ? 'Sin siestas' : `Duran ${fmtDur(st.napAvg)} en promedio`} />
            <Tile label="Total de siestas" value={String(napCount)} sub={<>
              <span className="block">{napCount ? `${napCount === 1 ? 'siesta' : 'siestas'} en ${range} días · ${fmtHours(napMinutes)}` : `Sin siestas en ${range} días`}</span>
              <span className="mt-0.5 block font-semibold text-ink/80">{offset === 0 ? 'Hoy' : `${wd(endDay)} ${dnum(endDay)}`}: {dayNaps} {dayNaps === 1 ? 'siesta' : 'siestas'}{dayNaps ? ` · ${fmtDur(dayNapMin)}` : ''}</span>
            </>} />
            <Tile label="Sueño nocturno" value={st.night == null ? dash : fmtHours(st.night)} sub={st.wakings == null ? 'Promedio por día' : `${st.wakings.toFixed(1).replace('.', ',')} despertares por noche`} />
            <Tile label="Hora de dormir" value={st.bedtime == null ? dash : clock(st.bedtime)} sub="Hora habitual de la noche" />
          </div>

          {table ? (
            <Card className="mb-5 p-5"><H2 className="mb-3">Horas de sueño por día</H2><DataTable rows={rows} today={today} /></Card>
          ) : <>
            <Card className="mb-5 px-3 pb-4 pt-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1"><div className="text-[15px] font-bold">Relojes de 24 horas</div><Legend awake /></div>
              <p className="mb-3 mt-1 px-1 text-[12px] leading-snug text-muted">{weekDays.length === 7 ? 'Siete días' : `Últimos ${weekDays.length} días`}, del {dnum(weekDays[0])} {monthShort(weekDays[0])} al {dnum(weekDays[weekDays.length - 1])} {monthShort(weekDays[weekDays.length - 1])}. Cada reloj parte a las 0 h arriba y avanza hacia la derecha. Toca un día o un tramo de color para ver sus horarios.</p>
              <WeekClocks days={weekDays} rows={weekRows} segs={segs} today={today} nowMin={nowMin} sel={{ day: selDay, piece: selPiece }} onSel={setSel} />
              {days.length > 4 && <button type="button" aria-expanded={allDays} onClick={() => setAllDays(!allDays)} className="mx-auto mt-2 flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold text-brand hover:bg-sand">{allDays ? 'Ver solo los últimos 4 días' : 'Ver los 7 días'}<Icon name="back" size={16} className={allDays ? 'rotate-90' : '-rotate-90'} /></button>}
              <DayDetail day={selDay} row={weekRows.find(r => r.day === selDay) || { total: 0 }} segs={segs} today={today} nowMin={nowMin} piece={selPiece} onPiece={(piece) => setSel({ day: selDay, piece: selPiece === piece ? null : piece })} />
            </Card>
            <Card className="mb-5 px-3 pb-4 pt-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1"><div className="text-[15px] font-bold">Horarios en 24 horas</div><Legend awake /></div>
              <div className="mt-3"><Timeline rows={rows} segs={segs} sel={blk} onSel={setBlk} today={today} nowMin={nowMin} /></div>
              <BlockInfo g={blockSeg} />
              <p className="mt-2 px-1 text-[12px] leading-snug text-muted">En gris, el tiempo despierto. El fondo más oscuro marca la noche (00:00–06:00 y 19:00–24:00).</p>
            </Card>
          </>}

          <SleepMonth baby={baby} now={now} version={version} />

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
            {inRange.length > 6 && <button onClick={() => setShowAll(!showAll)} className="mt-2 min-h-11 text-sm font-bold text-brand">{showAll ? 'Ver menos' : `Ver los ${inRange.length} registros`}</button>}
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
