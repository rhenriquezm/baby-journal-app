import { useMemo, useState } from 'react';
import { api } from '../../lib/api.js';
import { fmtShort, today } from '../../lib/dates.js';
import { FULL, gestation } from '../../lib/pregnancy.js';
import { Button, Card, ConfirmModal, ErrorText, Field, H2, Icon, Modal, inputCls } from '../ui.jsx';
import { AXIS, BASE, GRID, useWidth } from '../SleepCharts.jsx';
import { daysBetween } from '../../lib/dates.js';

const num = (v) => v === '' || v == null ? null : +String(v).replace(',', '.');
const fmt = (n, u) => n == null ? '—' : `${String(n).replace('.', ',')} ${u}`;

function MeasureModal({ baby, m, onClose, onSaved }) {
  const [f, setF] = useState(m ? { date: m.date, w: m.weight_kg ?? '', b: m.belly_cm ?? '', bp: m.bp || '', notes: m.notes || '' } : { date: today(), w: '', b: '', bp: '', notes: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (num(f.w) == null && num(f.b) == null && !f.bp) return setErr('Anota al menos el peso, el vientre o la presión.');
    setBusy(true);
    try {
      await api(`/babies/${baby.id}/pregnancy/measures${m ? '/' + m.id : ''}`, m ? 'PATCH' : 'POST', { date: f.date, weight_kg: num(f.w), belly_cm: num(f.b), bp: f.bp, notes: f.notes });
      await onSaved(); onClose();
    } catch (e2) { setErr(e2.message.startsWith('Datos') ? 'Revisa los valores (peso en kg, vientre en cm, presión como 110/70).' : e2.message); setBusy(false); }
  };
  return (
    <Modal title={m ? 'Editar medición' : 'Nueva medición'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Fecha"><input className={inputCls} type="date" max={today()} value={f.date} onChange={e => setF({ ...f, date: e.target.value })} required /></Field>
        <div className="grid grid-cols-2 gap-3.5">
          <Field label="Peso (kg)"><input className={inputCls} inputMode="decimal" placeholder="68,5" value={f.w} onChange={e => setF({ ...f, w: e.target.value })} /></Field>
          <Field label="Vientre (cm)"><input className={inputCls} inputMode="decimal" placeholder="92" value={f.b} onChange={e => setF({ ...f, b: e.target.value })} /></Field>
        </div>
        <Field label="Presión arterial (opcional)"><input className={inputCls} inputMode="numeric" placeholder="110/70" value={f.bp} maxLength={7} onChange={e => setF({ ...f, bp: e.target.value })} /></Field>
        <Field label="Nota (opcional)"><input className={inputCls} value={f.notes} maxLength={500} onChange={e => setF({ ...f, notes: e.target.value })} /></Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>Guardar</Button>
      </form>
    </Modal>
  );
}

// Línea por semana de embarazo (0–40)
function Chart({ points, base, unit, color, due }) {
  const [boxRef, W] = useWidth();
  const [sel, setSel] = useState(null);
  const H = 230, L = 44, R = 12, T = 14, B = 30, pw = Math.max(0, W - L - R), ph = H - T - B;
  const vals = [...points.map(p => p.v), ...(base != null ? [base] : [])];
  const lo = Math.floor((Math.min(...vals) - 1) / 2) * 2, hi = Math.ceil((Math.max(...vals) + 1) / 2) * 2;
  const x = (w) => L + (w / 40) * pw, y = (v) => T + ph - ((v - lo) / Math.max(1, hi - lo)) * ph;
  const ticks = []; const step = hi - lo > 30 ? 10 : hi - lo > 12 ? 4 : 2; for (let t = lo; t <= hi; t += step) ticks.push(t);
  const line = [...(base != null ? [{ w: 0, v: base }] : []), ...points];
  return (
    <div ref={boxRef}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label="Evolución por semana de embarazo" className="block" onPointerLeave={() => setSel(null)}>
          {[13, 27].map(w => <line key={w} x1={x(w)} x2={x(w)} y1={T} y2={T + ph} stroke="#E6DDF3" strokeDasharray="4 4" />)}
          {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === lo ? BASE : GRID} /><text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={AXIS}>{t}</text></g>)}
          {[0, 10, 20, 30, 40].map(w => <text key={w} x={x(w)} y={H - 9} textAnchor="middle" fontSize="11" fill={AXIS}>{w}</text>)}
          {line.length > 1 && <polyline points={line.map(p => `${x(p.w)},${y(p.v)}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
          {base != null && <circle cx={x(0)} cy={y(base)} r="5" fill="#fff" stroke={color} strokeWidth="2.5" />}
          {points.map((p, i) => (
            <g key={i} tabIndex={0} role="button" aria-label={`Semana ${p.w.toFixed(0)}: ${p.v} ${unit}`} onClick={() => setSel(p)} onFocus={() => setSel(p)} className="cursor-pointer outline-none">
              <circle cx={x(p.w)} cy={y(p.v)} r="14" fill="transparent" />
              <circle cx={x(p.w)} cy={y(p.v)} r={sel === p ? 6.5 : 4.5} fill={color} stroke="#fff" strokeWidth="1.5" />
            </g>
          ))}
          {points.length === 0 && <text x={L + pw / 2} y={T + ph / 2} textAnchor="middle" fontSize="12" fill={AXIS}>Aún no hay mediciones</text>}
        </svg>
      )}
      <div className="mt-1 min-h-6 text-[13px] text-muted" role="status">{sel ? <><b className="text-ink">{fmt(sel.v, unit)}</b> · semana {Math.floor(sel.w)} · {fmtShort(sel.date)}</> : base != null ? 'El círculo es tu peso antes del embarazo. Toca un punto para ver el detalle. El eje de abajo son las semanas de embarazo.' : 'Toca un punto para ver el detalle. El eje de abajo son las semanas de embarazo.'}</div>
    </div>
  );
}

export default function PregWeight({ baby, d, canEdit, reload, onSetup }) {
  const [metric, setMetric] = useState('weight');
  const [modal, setModal] = useState(null);
  const [del, setDel] = useState(null);
  const due = d.pregnancy.due_date, base = d.pregnancy.pre_weight_kg;
  const wk = (day) => Math.max(0, (FULL - daysBetween(day, due)) / 7);
  const key = metric === 'weight' ? 'weight_kg' : 'belly_cm';
  const points = useMemo(() => d.measures.filter(m => m[key] != null).map(m => ({ w: wk(m.date), v: m[key], date: m.date })), [d.measures, key, due]);
  const last = points[points.length - 1];
  const gain = metric === 'weight' && last && (base ?? points[0]?.v) != null ? +(last.v - (base ?? points[0].v)).toFixed(1) : null;
  const sorted = [...d.measures].reverse();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3"><H2>Peso y vientre</H2>{canEdit && <Button className="min-h-11 px-5 text-sm" onClick={() => setModal('new')}>Agregar</Button>}</div>
      <div className="grid grid-cols-3 gap-2.5">
        <Card className="p-3.5"><div className="text-[12px] font-semibold text-muted">Peso actual</div><div className="mt-0.5 text-[19px] font-semibold leading-tight">{fmt([...d.measures].reverse().find(m => m.weight_kg != null)?.weight_kg, 'kg')}</div></Card>
        <Card className="p-3.5"><div className="text-[12px] font-semibold text-muted">Aumento</div><div className="mt-0.5 text-[19px] font-semibold leading-tight">{metric === 'weight' && gain != null ? `${gain > 0 ? '+' : ''}${String(gain).replace('.', ',')} kg` : (() => { const w = d.measures.filter(m => m.weight_kg != null); const b = base ?? w[0]?.weight_kg; return w.length && b != null ? `${w[w.length - 1].weight_kg - b > 0 ? '+' : ''}${String(+(w[w.length - 1].weight_kg - b).toFixed(1)).replace('.', ',')} kg` : '—'; })()}</div></Card>
        <Card className="p-3.5"><div className="text-[12px] font-semibold text-muted">Vientre</div><div className="mt-0.5 text-[19px] font-semibold leading-tight">{fmt([...d.measures].reverse().find(m => m.belly_cm != null)?.belly_cm, 'cm')}</div></Card>
      </div>
      <Card className="px-3 pb-4 pt-4 sm:px-5">
        <div className="mb-3 flex items-center justify-between gap-2 px-1">
          <div role="group" aria-label="Medida" className="inline-flex gap-1 rounded-full bg-sand/70 p-1">
            {[['weight', 'Peso'], ['belly', 'Vientre']].map(([k, l]) => <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)} className={`min-h-11 rounded-full px-4 text-sm font-bold ${metric === k ? 'bg-brand text-white' : 'text-muted'}`}>{l}</button>)}
          </div>
          {metric === 'weight' && base == null && canEdit && <button onClick={onSetup} className="text-[13px] font-bold text-brand">Indicar peso inicial</button>}
        </div>
        <Chart points={points} base={metric === 'weight' ? base : null} unit={metric === 'weight' ? 'kg' : 'cm'} color={metric === 'weight' ? '#5A67D8' : '#C25B8C'} due={due} />
        <p className="mt-1 px-1 text-[12px] leading-snug text-muted">El aumento de peso recomendado varía según cada persona; tu matrona o médico te dirá cuál es el tuyo.</p>
      </Card>
      <Card className="p-5">
        <H2 className="mb-1">Mediciones</H2>
        {sorted.length === 0 ? <p className="py-3 text-sm text-muted">Aún no hay mediciones. Anota tu peso o el contorno del vientre en cada control.</p> : (
          <ul className="divide-y divide-line">{sorted.map(m => (
            <li key={m.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">{fmtShort(m.date)} <span className="font-normal text-muted">· semana {Math.floor(wk(m.date))}</span></div>
                <div className="mt-0.5 text-[13px] leading-snug text-muted">{[m.weight_kg != null && fmt(m.weight_kg, 'kg'), m.belly_cm != null && `vientre ${fmt(m.belly_cm, 'cm')}`, m.bp && `presión ${m.bp}`, m.notes].filter(Boolean).join(' · ')}</div>
              </div>
              {canEdit && <div className="flex flex-none">
                <button aria-label="Editar medición" onClick={() => setModal(m)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="edit" size={20} /></button>
                <button aria-label="Eliminar medición" onClick={() => setDel(m)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="trash" size={20} /></button>
              </div>}
            </li>))}</ul>
        )}
      </Card>
      {modal && <MeasureModal baby={baby} m={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSaved={reload} />}
      {del && <ConfirmModal title="Eliminar medición" onConfirm={async () => { await api(`/babies/${baby.id}/pregnancy/measures/${del.id}`, 'DELETE', {}); await reload(); }} onClose={() => setDel(null)}>¿Eliminar la medición del {fmtShort(del.date)}? No se puede deshacer.</ConfirmModal>}
    </div>
  );
}
