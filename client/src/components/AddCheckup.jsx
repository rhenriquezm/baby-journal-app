import { useState } from 'react';
import { api } from '../lib/api.js';
import { today } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Button, ErrorText, Field, Modal, inputCls } from './ui.jsx';

const n = (v) => v === '' ? null : Number(String(v).replace(',', '.'));

export default function AddCheckup({ onClose, checkup }) {
  const editing = !!checkup;
  const { baby, loadData, reminder } = useApp();
  const show = (v) => v == null ? '' : String(v).replace('.', ',');
  const [f, setF] = useState(editing ? {
    date: checkup.date, weight_kg: show(checkup.weight_kg), height_cm: show(checkup.height_cm), head_cm: show(checkup.head_cm), notes: checkup.notes || '',
    next_checkup_date: checkup.next_checkup_date || '', next_title: reminder && reminder.due_date === checkup.next_checkup_date ? reminder.title : '',
  } : { date: today(), weight_kg: '', height_cm: '', head_cm: '', notes: '', next_checkup_date: '', next_title: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!f.weight_kg && !f.height_cm && !f.head_cm) return setErr('Anota al menos una medida.');
    setBusy(true);
    try {
      await api(editing ? `/babies/${baby.id}/checkups/${checkup.id}` : `/babies/${baby.id}/checkups`, editing ? 'PATCH' : 'POST', {
        date: f.date, weight_kg: n(f.weight_kg), height_cm: n(f.height_cm), head_cm: n(f.head_cm), notes: f.notes || null,
        next_checkup_date: f.next_checkup_date || null, next_title: f.next_title || null,
      });
      await loadData(); onClose();
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const num = { className: inputCls, type: 'text', inputMode: 'decimal' };
  return (
    <Modal title={editing ? 'Editar control' : 'Registrar control'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Fecha del control"><input className={inputCls} type="date" value={f.date} onChange={set('date')} max={today()} required /></Field>
        <div className="grid grid-cols-3 gap-3.5">
          <Field label="Peso (kg)"><input {...num} placeholder="6,4" value={f.weight_kg} onChange={set('weight_kg')} /></Field>
          <Field label="Talla (cm)"><input {...num} placeholder="63" value={f.height_cm} onChange={set('height_cm')} /></Field>
          <Field label="Cabeza (cm)"><input {...num} placeholder="41" value={f.head_cm} onChange={set('head_cm')} /></Field>
        </div>
        <Field label="Notas (opcional)"><textarea className={`${inputCls} py-3`} rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="rounded-2xl bg-peach p-5">
          <div className="mb-4 text-[13px] font-bold text-peach-ink">Próximo control (crea el aviso por correo)</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Fecha"><input className={inputCls} type="date" value={f.next_checkup_date} onChange={set('next_checkup_date')} min={f.date} /></Field>
            <Field label="Nombre"><input className={inputCls} placeholder="Control de los 6 meses" value={f.next_title} onChange={set('next_title')} /></Field>
          </div>
        </div>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>{editing ? 'Guardar cambios' : 'Guardar control'}</Button>
      </form>
    </Modal>
  );
}
