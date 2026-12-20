import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { fmtWeekday } from '../../lib/dates.js';
import { BAG } from '../../lib/pregnancy.js';
import { nowStamp, stampOf } from '../../lib/sleep.js';
import { Button, Card, ConfirmModal, ErrorText, H2, Icon, inputCls } from '../ui.jsx';

const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const hhmm = (st) => st.slice(11, 16);
const useTick = (on) => { const [, set] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => set(x => x + 1), 1000); return () => clearInterval(t); }, [on]); };
const stored = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const NOTE = 'Esta herramienta no reemplaza la indicación de tu equipo médico. Si sangras, pierdes líquido o notas que se mueve menos de lo habitual, consulta de inmediato.';

/* ───────────── Pataditas ───────────── */
export function KickCounter({ baby, d, canEdit, reload }) {
  const key = `kick:${baby.id}`;
  const [run, setRun] = useState(() => stored(key));   // { start: ms, count }
  const [del, setDel] = useState(null);
  const [discard, setDiscard] = useState(false);
  const [err, setErr] = useState('');
  useTick(!!run);
  const save = (v) => { setRun(v); v ? localStorage.setItem(key, JSON.stringify(v)) : localStorage.removeItem(key); };
  const secs = run ? Math.floor((Date.now() - run.start) / 1000) : 0;
  const finish = async () => {
    setErr('');
    try { await api(`/babies/${baby.id}/pregnancy/kicks`, 'POST', { started: stampOf(new Date(run.start)), minutes: Math.max(1, Math.round(secs / 60)), count: run.count }); save(null); await reload(); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="space-y-4">
      <Card className="p-5 text-center">
        <H2>Contador de pataditas</H2>
        <p className="mx-auto mt-1 max-w-sm text-[13px] leading-snug text-muted">Elige un momento tranquilo, acuéstate de lado y toca el botón cada vez que sientas un movimiento.</p>
        {!run ? (
          <div className="mt-5">{canEdit ? <Button className="w-full max-w-xs" onClick={() => save({ start: Date.now(), count: 0 })}>Empezar a contar</Button> : <p className="text-sm text-muted">Solo quienes pueden editar registran pataditas.</p>}</div>
        ) : <>
          <div className="mt-4 text-sm font-semibold text-muted">Tiempo {mmss(secs)}</div>
          <button onClick={() => save({ ...run, count: run.count + 1 })} aria-label={`Sentí una patadita. Van ${run.count}`}
            className="mx-auto mt-3 flex size-44 flex-col items-center justify-center rounded-full bg-lilac text-lilac-ink shadow-[0_14px_30px_-14px_rgba(90,103,216,0.7)] active:scale-95">
            <span className="font-display text-6xl font-semibold leading-none">{run.count}</span><span className="mt-1 text-sm font-bold">Toca por cada una</span>
          </button>
          <div className="mt-5 flex justify-center gap-3">
            <Button variant="ghost" className="min-h-11 px-5 text-sm" onClick={() => save({ ...run, count: Math.max(0, run.count - 1) })}>Quitar una</Button>
            <Button className="min-h-11 px-5 text-sm" onClick={finish}>Terminar y guardar</Button>
          </div>
          <button onClick={() => setDiscard(true)} className="mt-3 min-h-11 text-sm font-semibold text-muted">Descartar</button>
        </>}
        <ErrorText>{err}</ErrorText>
      </Card>
      <Card className="p-5">
        <H2 className="mb-1">Sesiones anteriores</H2>
        {d.kicks.length === 0 ? <p className="py-3 text-sm text-muted">Todavía no hay sesiones guardadas.</p> : (
          <ul className="divide-y divide-line">{d.kicks.map(k => (
            <li key={k.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1"><div className="text-[15px] font-semibold">{k.count} {k.count === 1 ? 'movimiento' : 'movimientos'} en {k.minutes} min</div><div className="text-[13px] text-muted">{fmtWeekday(k.started.slice(0, 10))} · {hhmm(k.started)}</div></div>
              {canEdit && <button aria-label="Eliminar sesión" onClick={() => setDel(k)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="trash" size={20} /></button>}
            </li>))}</ul>
        )}
      </Card>
      <p className="px-1 text-[12px] leading-snug text-muted">{NOTE}</p>
      {discard && <ConfirmModal title="Descartar la sesión" confirmLabel="Descartar" busyLabel="Descartando…" onConfirm={() => save(null)} onClose={() => setDiscard(false)}>¿Descartar esta sesión sin guardarla? Se perderán las {run?.count} pataditas contadas.</ConfirmModal>}
      {del && <ConfirmModal title="Eliminar sesión" onConfirm={async () => { await api(`/babies/${baby.id}/pregnancy/kicks/${del.id}`, 'DELETE', {}); await reload(); }} onClose={() => setDel(null)}>¿Eliminar esta sesión de pataditas? No se puede deshacer.</ConfirmModal>}
    </div>
  );
}

/* ───────────── Contracciones ───────────── */
export function ContractionTimer({ baby, d, canEdit, reload }) {
  const key = `ctr:${baby.id}`;
  const [start, setStart] = useState(() => stored(key));  // ms
  const [clear, setClear] = useState(false);
  const [err, setErr] = useState('');
  useTick(!!start);
  const secs = start ? Math.floor((Date.now() - start) / 1000) : 0;
  const toggle = async () => {
    setErr('');
    if (!start) { const v = Date.now(); localStorage.setItem(key, JSON.stringify(v)); setStart(v); return; }
    const s = Math.floor((Date.now() - start) / 1000);
    localStorage.removeItem(key); setStart(null);
    if (s < 5) return setErr('Fue muy corta (menos de 5 segundos); no se guardó.');
    try { await api(`/babies/${baby.id}/pregnancy/contractions`, 'POST', { start: stampOf(new Date(start)), seconds: Math.min(900, s) }); await reload(); } catch (e) { setErr(e.message); }
  };
  // intervalo = minutos entre el inicio de una contracción y el de la anterior
  const list = d.contractions;                 // de la más reciente a la más antigua
  const rows = list.map((c, i) => ({ ...c, gap: list[i + 1] ? Math.round((Date.parse(c.start + ':00Z') - Date.parse(list[i + 1].start + ':00Z')) / 60000) : null }));
  const hourAgo = stampOf(new Date(Date.now() - 3600e3));
  const last = rows.filter(r => r.start >= hourAgo);
  const gaps = last.filter(r => r.gap != null && r.gap <= 60).map(r => r.gap);
  const avgGap = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
  const avgDur = last.length ? last.reduce((a, r) => a + r.seconds, 0) / last.length : null;
  const regular = last.length >= 6 && avgGap != null && avgGap <= 5.5 && avgDur >= 45;
  return (
    <div className="space-y-4">
      <Card className="p-5 text-center">
        <H2>Cronómetro de contracciones</H2>
        <p className="mx-auto mt-1 max-w-sm text-[13px] leading-snug text-muted">Toca cuando empiece una contracción y de nuevo cuando termine. Calculamos cada cuánto vienen y cuánto duran.</p>
        <div className="mt-4 font-display text-5xl font-semibold tabular-nums">{start ? mmss(secs) : '00:00'}</div>
        {canEdit ? <button onClick={toggle} className={`mx-auto mt-4 flex size-40 items-center justify-center rounded-full text-lg font-bold shadow-[0_14px_30px_-14px_rgba(90,103,216,0.7)] active:scale-95 ${start ? 'bg-peach text-peach-deep' : 'bg-brand text-white'}`}>{start ? 'Terminó' : 'Empezó'}</button> : <p className="mt-4 text-sm text-muted">Solo quienes pueden editar usan el cronómetro.</p>}
        <ErrorText>{err}</ErrorText>
      </Card>
      {last.length > 0 && (
        <Card className={`p-5 ${regular ? 'bg-peach/60' : ''}`}>
          <div className="text-[13px] font-semibold text-muted">Última hora</div>
          <div className="mt-1 grid grid-cols-3 gap-3 text-center">
            <div><div className="text-[24px] font-semibold leading-tight">{last.length}</div><div className="text-[12px] text-muted">contracciones</div></div>
            <div><div className="text-[24px] font-semibold leading-tight">{avgGap == null ? '—' : `${Math.round(avgGap)} min`}</div><div className="text-[12px] text-muted">entre una y otra</div></div>
            <div><div className="text-[24px] font-semibold leading-tight">{Math.round(avgDur)} s</div><div className="text-[12px] text-muted">duran</div></div>
          </div>
          {regular && <p role="status" className="mt-3 text-[14px] font-semibold leading-snug text-peach-deep">Son regulares: cada ~5 minutos y de ~1 minuto durante una hora. Suele ser momento de avisar a tu equipo médico o ir a la clínica.</p>}
        </Card>
      )}
      <Card className="p-5">
        <div className="flex items-center justify-between gap-3"><H2>Registro</H2>{canEdit && rows.length > 0 && <button onClick={() => setClear(true)} className="min-h-11 text-sm font-bold text-brand">Borrar todo</button>}</div>
        {rows.length === 0 ? <p className="py-3 text-sm text-muted">Aún no hay contracciones registradas.</p> : (
          <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[300px] text-left text-sm">
            <thead><tr className="border-b border-line text-[13px] text-muted"><th className="py-2 pr-3 font-semibold">Inicio</th><th className="py-2 pr-3 font-semibold">Duración</th><th className="py-2 font-semibold">Desde la anterior</th></tr></thead>
            <tbody>{rows.slice(0, 30).map(r => <tr key={r.id} className="border-b border-line/70 last:border-0"><td className="py-2 pr-3 tabular-nums">{r.start.slice(5, 10).split('-').reverse().join('/')} {hhmm(r.start)}</td><td className="py-2 pr-3 tabular-nums">{r.seconds >= 60 ? `${Math.floor(r.seconds / 60)} min ${r.seconds % 60 ? `${r.seconds % 60} s` : ''}` : `${r.seconds} s`}</td><td className="py-2 tabular-nums">{r.gap == null ? '—' : `${r.gap} min`}</td></tr>)}</tbody>
          </table></div>
        )}
      </Card>
      <p className="px-1 text-[12px] leading-snug text-muted">Regla general “5-1-1”: contracciones cada 5 minutos, de 1 minuto, durante 1 hora. Tu matrona o médico puede darte otra indicación. {NOTE}</p>
      {clear && <ConfirmModal title="Borrar el registro" confirmLabel="Borrar todo" onConfirm={async () => { await api(`/babies/${baby.id}/pregnancy/contractions`, 'DELETE', {}); await reload(); }} onClose={() => setClear(false)}>¿Borrar todas las contracciones registradas? No se puede deshacer.</ConfirmModal>}
    </div>
  );
}

/* ───────────── Bolso para la clínica ───────────── */
export function BagList({ baby, d, canEdit, reload }) {
  const [text, setText] = useState({});
  const [rm, setRm] = useState(null);
  const [err, setErr] = useState('');
  const url = `/babies/${baby.id}/pregnancy/bag`;
  const run = async (fn) => { setErr(''); try { await fn(); await reload(); } catch (e) { setErr(e.message); } };
  const seed = () => run(() => api(`${url}/bulk`, 'POST', { items: Object.entries(BAG).flatMap(([grp, g]) => g.items.map(item => ({ grp, item }))) }));
  const done = d.bag.filter(i => i.done).length;
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-center justify-between gap-3"><H2>Bolso para la clínica</H2>{d.bag.length > 0 && <span className="text-sm font-bold text-brand">{done} de {d.bag.length}</span>}</div>
        {d.bag.length > 0 && <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#DDE0F8]" role="img" aria-label={`${done} de ${d.bag.length} listos`}><div className="h-full rounded-full bg-brand" style={{ width: `${(done / d.bag.length) * 100}%` }} /></div>}
        {d.bag.length === 0 && <div className="mt-3"><p className="text-sm text-muted">Arma tu lista con lo esencial para mamá, el bebé y los documentos. Después puedes quitar o agregar lo que quieras.</p>{canEdit && <Button className="mt-4 w-full sm:w-auto" onClick={seed}>Usar lista sugerida</Button>}</div>}
        <ErrorText>{err}</ErrorText>
      </Card>
      {Object.entries(BAG).map(([grp, g]) => {
        const items = d.bag.filter(i => i.grp === grp);
        if (!items.length && d.bag.length === 0) return null;
        return (
          <Card key={grp} className="p-5">
            <div className="text-[13px] font-bold uppercase tracking-wide text-muted">{g.label}</div>
            <ul className="mt-1">{items.map(i => (
              <li key={i.id} className="flex items-center gap-1">
                <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={i.done} disabled={!canEdit} onChange={e => run(() => api(`${url}/${i.id}`, 'PATCH', { done: e.target.checked }))} className="size-5 flex-none accent-[#5A67D8]" />
                  <span className={`text-[15px] leading-snug ${i.done ? 'text-muted line-through' : ''}`}>{i.item}</span>
                </label>
                {canEdit && <button aria-label={`Quitar ${i.item}`} onClick={() => setRm(i)} className="flex size-10 flex-none items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="close" size={18} /></button>}
              </li>))}</ul>
            {canEdit && <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); const t = (text[grp] || '').trim(); if (t) run(async () => { await api(url, 'POST', { grp, item: t }); setText({ ...text, [grp]: '' }); }); }}>
              <input className={`${inputCls} !min-h-11`} placeholder="Agregar a la lista" maxLength={160} value={text[grp] || ''} onChange={e => setText({ ...text, [grp]: e.target.value })} aria-label={`Agregar a ${g.label}`} />
              <Button className="min-h-11 px-4 text-sm">Agregar</Button>
            </form>}
          </Card>
        );
      })}
      {rm && <ConfirmModal title="Quitar de la lista" confirmLabel="Quitar" busyLabel="Quitando…" onConfirm={() => run(() => api(`${url}/${rm.id}`, 'DELETE', {}))} onClose={() => setRm(null)}>¿Quitar «{rm.item}» de la lista del bolso?</ConfirmModal>}
    </div>
  );
}
