import { useState } from 'react';
import { api } from '../../lib/api.js';
import { fmtWeekday, today } from '../../lib/dates.js';
import { VISIT_KINDS, weekOf } from '../../lib/pregnancy.js';
import { Button, Card, ConfirmModal, ErrorText, Field, H2, Icon, Modal, Pill, inputCls } from '../ui.jsx';
import ReminderModal from '../ReminderModal.jsx';

const TONE = { control: 'mist', ecografia: 'lilac', examen: 'mint', otro: 'sand' };

function VisitModal({ baby, visit, onClose, onSaved }) {
  const [f, setF] = useState(visit ? { kind: visit.kind, title: visit.title || '', date: visit.date, time: visit.time || '', place: visit.place || '', notes: visit.notes || '' } : { kind: 'control', title: '', date: '', time: '', place: '', notes: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!f.date) return setErr('Elige la fecha.');
    setBusy(true);
    try {
      await api(`/babies/${baby.id}/pregnancy/visits${visit ? '/' + visit.id : ''}`, visit ? 'PATCH' : 'POST', { kind: f.kind, title: f.title, date: f.date, time: f.time, place: f.place, notes: f.notes });
      await onSaved(); onClose();
    } catch (e2) { setErr(e2.message); setBusy(false); }
  };
  return (
    <Modal title={visit ? 'Editar control' : 'Nuevo control o ecografía'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Tipo"><select className={inputCls} value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(VISIT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Nombre (opcional)"><input className={inputCls} value={f.title} maxLength={160} placeholder="Ej: Ecografía morfológica" onChange={e => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid grid-cols-[1fr_auto] gap-3.5">
          <Field label="Fecha"><input className={inputCls} type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} required /></Field>
          <Field label="Hora (opcional)"><input className={`${inputCls} w-[132px]`} type="time" value={f.time} onChange={e => setF({ ...f, time: e.target.value })} /></Field>
        </div>
        <Field label="Lugar o profesional (opcional)"><input className={inputCls} value={f.place} maxLength={160} onChange={e => setF({ ...f, place: e.target.value })} /></Field>
        <Field label="Notas y resultados (opcional)"><textarea className={`${inputCls} min-h-28 py-3`} value={f.notes} maxLength={2000} onChange={e => setF({ ...f, notes: e.target.value })} /></Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>Guardar</Button>
      </form>
    </Modal>
  );
}

export default function PregVisits({ baby, d, canEdit, reload }) {
  const [modal, setModal] = useState(null);
  const [del, setDel] = useState(null);
  const [remind, setRemind] = useState(null);
  const due = d.pregnancy.due_date;
  const next = d.visits.filter(v => v.date >= today());
  const past = d.visits.filter(v => v.date < today()).reverse();
  const row = (v, upcoming) => (
    <li key={v.id} className="flex items-start gap-3 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><Pill tone={TONE[v.kind]}>{VISIT_KINDS[v.kind]}</Pill><span className="text-[15px] font-semibold">{v.title || VISIT_KINDS[v.kind]}</span></div>
        <div className="mt-1 text-[13px] leading-snug text-muted">{fmtWeekday(v.date)}{v.time ? ` · ${v.time} h` : ''} · semana {weekOf(due, v.date)}{v.place ? ` · ${v.place}` : ''}</div>
        {v.notes && <p className="mt-1.5 whitespace-pre-line text-[14px] leading-snug text-ink/85">{v.notes}</p>}
      </div>
      {canEdit && <div className="flex flex-none">
        {upcoming && <button aria-label="Programar aviso por correo" title="Avisarme por correo" onClick={() => setRemind(v)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="bell" size={20} /></button>}
        <button aria-label="Editar" onClick={() => setModal(v)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="edit" size={20} /></button>
        <button aria-label="Eliminar" onClick={() => setDel(v)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="trash" size={20} /></button>
      </div>}
    </li>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3"><H2>Controles y ecografías</H2>{canEdit && <Button className="min-h-11 px-5 text-sm" onClick={() => setModal('new')}>Agregar</Button>}</div>
      <Card className="p-5">
        <div className="text-[13px] font-bold uppercase tracking-wide text-muted">Próximos</div>
        {next.length ? <ul className="divide-y divide-line">{next.map(v => row(v, true))}</ul> : <p className="py-3 text-sm text-muted">No hay controles agendados. Agrega el próximo y, si quieres, un aviso por correo con la campana.</p>}
      </Card>
      {past.length > 0 && <Card className="p-5">
        <div className="text-[13px] font-bold uppercase tracking-wide text-muted">Anteriores</div>
        <ul className="divide-y divide-line">{past.map(v => row(v, false))}</ul>
      </Card>}
      {modal && <VisitModal baby={baby} visit={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSaved={reload} />}
      {remind && <ReminderModal preset={{ title: `${remind.title || VISIT_KINDS[remind.kind]} (embarazo)`, due_date: remind.date, due_time: remind.time }} onClose={() => setRemind(null)} />}
      {del && <ConfirmModal title="Eliminar control" onConfirm={async () => { await api(`/babies/${baby.id}/pregnancy/visits/${del.id}`, 'DELETE', {}); await reload(); }} onClose={() => setDel(null)}>¿Eliminar «{del.title || VISIT_KINDS[del.kind]}» del {fmtWeekday(del.date)}? No se puede deshacer.</ConfirmModal>}
    </div>
  );
}
