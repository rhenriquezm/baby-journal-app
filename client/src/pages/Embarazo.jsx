import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { daysBetween, fmtDay, fmtLong, fmtShort, today } from '../lib/dates.js';
import { FULL, TRIMESTER, fmtCm, fmtG, gestation, sizeOf } from '../lib/pregnancy.js';
import { useApp } from '../lib/store.jsx';
import { Button, Card, ErrorText, Field, H2, Icon, Modal, PageHeader, Pill, inputCls } from '../components/ui.jsx';
import { NextCheckup } from './Home.jsx';
import PregVisits from '../components/pregnancy/PregVisits.jsx';
import PregWeight from '../components/pregnancy/PregWeight.jsx';
import PregDiary from '../components/pregnancy/PregDiary.jsx';
import PregShowers from '../components/pregnancy/PregShowers.jsx';
import { BagList, ContractionTimer, KickCounter } from '../components/pregnancy/PregTools.jsx';

const TABS = [['resumen', 'Resumen'], ['controles', 'Controles'], ['peso', 'Peso y vientre'], ['diario', 'Diario'], ['pataditas', 'Pataditas'], ['contracciones', 'Contracciones'], ['showers', 'Baby shower'], ['bolso', 'Bolso']];

export function SetupModal({ baby, data, onClose, onSaved }) {
  const p = data?.pregnancy;
  const [f, setF] = useState({ due: p?.due_date || '', lmp: p?.lmp_date || '', w: p?.pre_weight_kg ?? '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!f.due && !f.lmp) return setErr('Indica la fecha probable de parto o la de la última regla.');
    setBusy(true);
    try {
      await api(`/babies/${baby.id}/pregnancy`, 'PUT', { ...(f.due ? { due_date: f.due } : { lmp_date: f.lmp }), pre_weight_kg: f.w === '' ? null : +String(f.w).replace(',', '.') });
      await onSaved(); onClose();
    } catch (e2) { setErr(e2.message); setBusy(false); }
  };
  return (
    <Modal title={p ? 'Datos del embarazo' : 'Configurar embarazo'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Fecha probable de parto (FPP)"><input className={inputCls} type="date" value={f.due} onChange={e => setF({ ...f, due: e.target.value, lmp: e.target.value ? '' : f.lmp })} /></Field>
        <div className="text-center text-[13px] text-muted">o, si no la sabes</div>
        <Field label="Fecha de la última regla (FUR)"><input className={inputCls} type="date" max={today()} value={f.lmp} disabled={!!f.due} onChange={e => setF({ ...f, lmp: e.target.value })} /></Field>
        {!f.due && f.lmp && <p className="text-[13px] text-muted">Con la FUR calculamos la fecha probable de parto: 40 semanas después.</p>}
        <Field label="Tu peso antes del embarazo, en kg (opcional)"><input className={inputCls} inputMode="decimal" placeholder="Ej: 62,5" value={f.w} onChange={e => setF({ ...f, w: e.target.value })} /></Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>Guardar</Button>
      </form>
    </Modal>
  );
}

function BornModal({ baby, due, onClose, onDone }) {
  const [day, setDay] = useState(today());
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api(`/babies/${baby.id}/pregnancy/born`, 'POST', { birth_date: day }); await onDone(); } catch (e2) { setErr(e2.message); setBusy(false); }
  };
  return (
    <Modal title={`¡Nació ${baby.name}!`} onClose={onClose}>
      <form onSubmit={go} className="space-y-5">
        <p className="text-[15px] text-muted">Pasamos el diario al modo normal: hitos, sueño, controles y curvas de crecimiento. Todo lo del embarazo se conserva como parte de su historia.</p>
        <Field label="Fecha de nacimiento"><input className={inputCls} type="date" max={today()} value={day} onChange={e => setDay(e.target.value)} required /></Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>Confirmar nacimiento</Button>
      </form>
    </Modal>
  );
}

// Barra de 40 semanas dividida en trimestres con la posición actual
function Progress({ g }) {
  const seg = (a, b) => ({ left: `${(a / 40) * 100}%`, width: `calc(${((b - a) / 40) * 100}% - 3px)` });
  const at = Math.min(100, (Math.max(0, g.days) / FULL) * 100);
  const wk = Math.min(40, Math.max(0, g.days / 7));
  return (
    <div className="mt-5" role="img" aria-label={`Semana ${g.weeks} de 40`}>
      <div className="relative h-3">
        {[[0, 13, '#F3D3E5'], [13, 27, '#DCD3F7'], [27, 40, '#CFE3F7']].map(([a, b, c]) => <span key={a} className="absolute inset-y-0 rounded-full" style={{ ...seg(a, b), background: c }} />)}
        <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${at}%`, maxWidth: '100%', opacity: 0.9 }} />
        <span className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-brand shadow" style={{ left: `${(wk / 40) * 100}%` }} />
      </div>
      <div className="relative mt-1.5 h-4 text-[11px] font-semibold text-muted">{[[6.5, '1.er trim.'], [20, '2.º trim.'], [33.5, '3.er trim.']].map(([c, t]) => <span key={t} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(c / 40) * 100}%` }}>{t}</span>)}</div>
    </div>
  );
}

function Resumen({ baby, d, canEdit, onEdit, onBorn, go }) {
  const due = d.pregnancy.due_date;
  const g = gestation(due);
  const sz = sizeOf(g.weeks);
  const tri = TRIMESTER[g.trimester];
  const next = d.visits.filter(v => v.date >= today()).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))[0];
  const ws = d.measures.filter(m => m.weight_kg != null);
  const lastW = ws[ws.length - 1];
  const base = d.pregnancy.pre_weight_kg ?? ws[0]?.weight_kg;
  const gain = lastW && base != null ? +(lastW.weight_kg - base).toFixed(1) : null;
  const over = g.left < 0;
  return (
    <div className="space-y-4">
      <Card className="overflow-hidden bg-gradient-to-br from-pink/70 via-lilac/60 to-mist/70 p-5 sm:p-6">
        <div className="text-sm font-semibold text-lilac-ink">{tri.name} · {tri.range}</div>
        <div className="mt-1 flex items-baseline gap-2"><span className="font-display text-[56px] font-semibold leading-none text-lilac-ink">{g.weeks}</span><span className="text-xl font-semibold text-lilac-ink">semanas{g.extra ? ` + ${g.extra} ${g.extra === 1 ? 'día' : 'días'}` : ''}</span></div>
        <div className="mt-2 text-[15px] text-ink/80">{over ? `Ya pasó la fecha probable (${fmtDay(due)}). Tu equipo médico te irá guiando.` : g.left === 0 ? '¡Hoy es la fecha probable de parto!' : `Faltan ${g.left} ${g.left === 1 ? 'día' : 'días'} para la fecha probable: ${fmtLong(due)}.`}</div>
        <Progress g={g} />
        <div className="mt-4 flex flex-wrap gap-2">
          {canEdit && <button onClick={onEdit} className="min-h-10 rounded-full bg-white/80 px-4 text-sm font-bold text-ink hover:bg-white">Cambiar fecha</button>}
          {canEdit && <button onClick={onBorn} className="min-h-10 rounded-full bg-brand px-4 text-sm font-bold text-white hover:bg-brand-dark">¡Ya nació!</button>}
        </div>
      </Card>

      {sz && g.weeks >= 4 && (
        <Card className="p-5">
          <div className="text-[13px] font-semibold text-muted">Tu bebé esta semana</div>
          <div className="mt-1 text-lg font-bold leading-snug">Es como {sz.name}</div>
          <div className="mt-2 flex gap-6">
            <div><div className="text-[13px] text-muted">Mide aprox.</div><div className="text-xl font-semibold">{fmtCm(sz.cm)}</div></div>
            <div><div className="text-[13px] text-muted">Pesa aprox.</div><div className="text-xl font-semibold">{fmtG(sz.g)}</div></div>
          </div>
          <p className="mt-3 text-[13px] leading-snug text-muted">{tri.text} Los tamaños son promedios orientativos; cada bebé es distinto.</p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4"><div className="text-[13px] font-semibold text-muted">Peso actual</div><div className="mt-1 text-[26px] font-semibold leading-tight">{lastW ? `${String(lastW.weight_kg).replace('.', ',')} kg` : '—'}</div><div className="mt-1 text-[13px] text-muted">{gain == null ? 'Registra tu peso en la pestaña Peso' : `${gain > 0 ? '+' : ''}${String(gain).replace('.', ',')} kg desde el inicio`}</div></Card>
        <button onClick={() => go('controles')} className="text-left"><Card className="h-full p-4"><div className="text-[13px] font-semibold text-muted">Próximo control</div>
          {next ? <><div className="mt-1 text-[18px] font-semibold leading-tight">{fmtShort(next.date)}</div><div className="mt-1 text-[13px] text-muted">{next.title || 'Control'}{next.time ? ` · ${next.time} h` : ''} · en {daysBetween(today(), next.date)} {daysBetween(today(), next.date) === 1 ? 'día' : 'días'}</div></> : <div className="mt-1 text-[13px] text-muted">Sin controles agendados. Toca para agregar.</div>}
        </Card></button>
      </div>

      <NextCheckup />

      <Card className="p-5">
        <H2 className="mb-3">Todo en un solo lugar</H2>
        <div className="grid grid-cols-2 gap-2.5">
          {[['diario', 'Diario y fotos de la panza'], ['pataditas', 'Contador de pataditas'], ['contracciones', 'Cronómetro de contracciones'], ['bolso', 'Lista del bolso']].map(([k, t]) => (
            <button key={k} onClick={() => go(k)} className="flex min-h-14 items-center rounded-2xl bg-sand/70 px-3.5 py-2 text-left text-[14px] font-semibold leading-snug hover:bg-sand">{t}</button>
          ))}
        </div>
      </Card>
      <p className="px-1 text-[12px] leading-snug text-muted">Esta sección es un apoyo para organizar tu embarazo; no reemplaza las indicaciones de tu matrona o médico.</p>
    </div>
  );
}

export default function Embarazo() {
  const { baby, canEdit, loadBabies } = useApp();
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('resumen');
  const [setup, setSetup] = useState(false);
  const [born, setBorn] = useState(false);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    if (!baby) return;
    try { setD(await api(`/babies/${baby.id}/pregnancy`)); } catch (e) { setErr(e.message); }
  }, [baby?.id]);
  useEffect(() => { setD(null); setTab('resumen'); load(); }, [load]);
  if (!baby) return null;

  const done = async () => { await loadBabies(); nav('/'); };
  return (
    <div>
      <PageHeader title="Embarazo" subtitle={baby.born ? `El embarazo de ${baby.name}` : `Esperando a ${baby.name}`} />
      <ErrorText>{err}</ErrorText>
      {d === null ? <div className="py-16 text-center text-muted">Cargando…</div> : !d.pregnancy ? (
        <Card className="mx-auto max-w-md p-7 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-pink text-pink-ink"><Icon name="heart" size={28} /></div>
          <H2>Sin embarazo registrado</H2>
          <p className="mt-2 text-muted">El diario del embarazo se crea al agregar un bebé que aún no nace.</p>
          <Link to="/nuevo-bebe" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-brand px-6 font-bold text-white">Agregar bebé</Link>
        </Card>
      ) : <>
        <div role="tablist" aria-label="Secciones del embarazo" className="-mx-5 mb-5 flex gap-2 overflow-x-auto px-5 py-1.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-10 flex-none rounded-full px-4 text-sm font-bold ${tab === k ? 'border border-brand bg-brand text-white' : 'border border-line bg-white text-muted hover:bg-sand'}`}>{label}</button>)}
        </div>
        {tab === 'resumen' && <Resumen baby={baby} d={d} canEdit={canEdit && !baby.born} onEdit={() => setSetup(true)} onBorn={() => setBorn(true)} go={setTab} />}
        {tab === 'controles' && <PregVisits baby={baby} d={d} canEdit={canEdit} reload={load} />}
        {tab === 'peso' && <PregWeight baby={baby} d={d} canEdit={canEdit} reload={load} onSetup={() => setSetup(true)} />}
        {tab === 'diario' && <PregDiary baby={baby} d={d} canEdit={canEdit} reload={load} />}
        {tab === 'pataditas' && <KickCounter baby={baby} d={d} canEdit={canEdit} reload={load} />}
        {tab === 'contracciones' && <ContractionTimer baby={baby} d={d} canEdit={canEdit} reload={load} />}
        {tab === 'showers' && <PregShowers baby={baby} canEdit={canEdit} />}
        {tab === 'bolso' && <BagList baby={baby} d={d} canEdit={canEdit} reload={load} />}
      </>}
      {setup && <SetupModal baby={baby} data={d} onClose={() => setSetup(false)} onSaved={load} />}
      {born && <BornModal baby={baby} due={d?.pregnancy?.due_date} onClose={() => setBorn(false)} onDone={done} />}
    </div>
  );
}
