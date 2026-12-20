import { useState } from 'react';
import { api } from '../lib/api.js';
import { fmtLong, today } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Button, ErrorText, Field, Icon, Modal, Switch, inputCls } from './ui.jsx';

const OPTIONS = [14, 7, 3, 1];
const ROLE = { owner: 'Dueño', editor: 'Editor', viewer: 'Lector' };

// Crear o editar un control programado (con su aviso por correo)
export default function ReminderModal({ reminder, preset, onClose }) {
  const editing = !!reminder;
  const { baby, members, user, loadData } = useApp();
  const [f, setF] = useState(editing
    ? { enabled: reminder.enabled, title: reminder.title, due_date: reminder.due_date, due_time: reminder.due_time || '', notes: reminder.notes || '', days: reminder.days_before, recipients: reminder.recipients }
    : { enabled: true, title: preset?.title || 'Próximo control', due_date: preset?.due_date || '', due_time: preset?.due_time || '', notes: '', days: [7, 1], recipients: [user.email] });
  const [newMail, setNewMail] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [testMsg, setTestMsg] = useState('');

  const label = (mail) => mail === user.email ? 'Tú' : ROLE[members.find(m => m.email === mail)?.role] || '';
  const toggleDay = (d) => setF({ ...f, days: f.days.includes(d) ? f.days.filter(x => x !== d) : [...f.days, d] });
  const addMail = () => {
    const v = newMail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(v)) return setErr('Escribe un correo válido.');
    setErr(''); if (!f.recipients.includes(v)) setF({ ...f, recipients: [...f.recipients, v] }); setNewMail('');
  };
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!f.due_date) return setErr('Elige la fecha del control.');
    if (!f.days.length) return setErr('Elige al menos una anticipación.');
    setBusy(true);
    try {
      const body = { enabled: f.enabled, title: f.title, due_date: f.due_date, due_time: f.due_time || null, notes: f.notes.trim() || null, days_before: f.days, recipients: f.recipients };
      await api(editing ? `/babies/${baby.id}/reminders/${reminder.id}` : `/babies/${baby.id}/reminders`, editing ? 'PUT' : 'POST', body);
      await loadData(); onClose();
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const sendTest = async () => {
    setErr(''); setTestMsg('Enviando…');
    try { await api(`/babies/${baby.id}/reminders/${reminder.id}/test`, 'POST', {}); setTestMsg(`Enviamos una prueba a ${user.email}.`); }
    catch (e) { setTestMsg(''); setErr(e.message); }
  };
  const first = Math.max(...f.days, 0);

  return (
    <Modal title={editing ? 'Editar control programado' : 'Programar un control'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div><div className="text-base font-bold">Avisarme por correo</div><div className="mt-0.5 text-[13px] text-muted">Se envía a las personas que elijas</div></div>
          <Switch checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} label="Alertas por correo activadas" />
        </div>
        <Field label="Nombre del control"><input className={inputCls} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} maxLength={200} required /></Field>
        <div>
          <div className="grid grid-cols-[1fr_auto] gap-3.5">
            <Field label="Fecha del control"><input className={inputCls} type="date" min={today()} value={f.due_date} onChange={e => setF({ ...f, due_date: e.target.value })} required /></Field>
            <Field label="Hora (opcional)"><input className={`${inputCls} w-[132px]`} type="time" value={f.due_time} onChange={e => setF({ ...f, due_time: e.target.value })} aria-label="Hora del control" /></Field>
          </div>
          {f.due_date && <div className="mt-2 text-[13px] text-muted">{fmtLong(f.due_date)}{f.due_time ? ` · ${f.due_time} h` : ''}</div>}
        </div>

        <Field label="Notas y preguntas para la consulta (opcional)">
          <textarea className={`${inputCls} min-h-28 py-3`} value={f.notes} maxLength={3000} placeholder={'Una por línea. Ej:\n¿Cuándo empezar con sólidos?\nConsultar por el sueño'} onChange={e => setF({ ...f, notes: e.target.value })} />
          <span className="mt-1.5 block text-[12px] leading-snug text-muted">Las verás en el aviso por correo para no olvidarlas.</span>
        </Field>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-muted">Avisar con anticipación</div>
          <div className="grid grid-cols-4 gap-2.5">
            {OPTIONS.map(d => (
              <button type="button" key={d} aria-pressed={f.days.includes(d)} onClick={() => toggleDay(d)}
                className={`min-h-11 rounded-full border px-1 text-sm ${f.days.includes(d) ? 'border-brand bg-brand font-bold text-white' : 'border-field bg-white font-semibold'}`}>{d} {d === 1 ? 'día' : 'días'}</button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-muted">Enviar a</div>
          <div className="flex flex-col gap-2.5">
            {f.recipients.map(m => (
              <div key={m} className="flex min-h-11 items-center justify-between gap-2 rounded-2xl bg-mist px-3.5 text-sm font-semibold text-mist-ink">
                <span className="truncate">{m}</span>
                <span className="flex flex-none items-center gap-2 text-xs">{label(m)}
                  {f.recipients.length > 1 && <button type="button" aria-label={`Quitar ${m}`} onClick={() => setF({ ...f, recipients: f.recipients.filter(x => x !== m) })} className="-my-1 -mr-2 flex size-11 items-center justify-center rounded-full hover:bg-white/60"><Icon name="close" size={16} /></button>}
                </span>
              </div>
            ))}
            <div className="flex gap-2">
              <input className={inputCls} type="email" placeholder="otra@persona.com" value={newMail} onChange={e => setNewMail(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addMail())} />
              <button type="button" onClick={addMail} className="min-h-12 flex-none rounded-2xl border border-dashed border-brand px-4 text-sm font-bold text-brand">+ Agregar</button>
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-peach p-4">
          <div className="text-xs font-semibold text-peach-ink">Así se verá el correo</div>
          <div className="mt-1 text-[15px] font-bold text-peach-deep">En {first} {first === 1 ? 'día' : 'días'}: {f.title.toLowerCase()}</div>
        </div>
        {editing && <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><button type="button" onClick={sendTest} className="min-h-11 text-sm font-bold text-brand underline">Enviarme un correo de prueba</button><span className="text-sm text-muted">{testMsg}</span></div>}

        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>{editing ? 'Guardar cambios' : 'Programar control'}</Button>
      </form>
    </Modal>
  );
}
