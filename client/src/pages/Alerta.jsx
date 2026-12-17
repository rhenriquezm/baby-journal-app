import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { fmtLong, today } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Button, Card, ErrorText, Field, H1, Icon, Switch, inputCls } from '../components/ui.jsx';

const OPTIONS = [14, 7, 3, 1];
const ROLE = { owner: 'Dueño', editor: 'Editor', viewer: 'Lector' };

export default function Alerta() {
  const { baby, loaded, reminder, checkups, members, user, loadData, canEdit } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState(null);
  const [newMail, setNewMail] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [testMsg, setTestMsg] = useState('');

  useEffect(() => {
    if (f || !loaded) return;
    setF(reminder ? {
      enabled: !!reminder.enabled, title: reminder.title, due_date: reminder.due_date,
      days: reminder.days_before.split(',').map(Number), recipients: reminder.recipients.split(','),
    } : { enabled: true, title: 'Próximo control', due_date: checkups.find(c => c.next_checkup_date)?.next_checkup_date || '', days: [7, 1], recipients: [user.email] });
  }, [loaded, reminder, checkups]);
  if (!f || !baby) return null;

  const label = (mail) => mail === user.email ? 'Tú' : ROLE[members.find(m => m.email === mail)?.role] || '';
  const toggleDay = (d) => setF({ ...f, days: f.days.includes(d) ? f.days.filter(x => x !== d) : [...f.days, d] });
  const addMail = () => {
    const v = newMail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(v)) return setErr('Escribe un correo válido.');
    setErr(''); if (!f.recipients.includes(v)) setF({ ...f, recipients: [...f.recipients, v] }); setNewMail('');
  };
  const save = async () => {
    setErr('');
    if (!f.due_date) return setErr('Elige la fecha del control.');
    if (!f.days.length) return setErr('Elige al menos una anticipación.');
    setBusy(true);
    try { await api(`/babies/${baby.id}/reminder`, 'PUT', { enabled: f.enabled, title: f.title, due_date: f.due_date, days_before: f.days, recipients: f.recipients }); await loadData(); nav(-1); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  const first = Math.max(...f.days, 0);
  const sendTest = async () => {
    setErr(''); setTestMsg('Enviando…');
    try { await api(`/babies/${baby.id}/reminder/test`, 'POST', {}); setTestMsg(`Enviamos una prueba a ${user.email}.`); }
    catch (e) { setTestMsg(''); setErr(e.message); }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="-ml-2 mb-0 flex items-center gap-1">
        <button aria-label="Volver" onClick={() => nav(-1)} className="flex size-11 items-center justify-center rounded-full hover:bg-sand"><Icon name="back" /></button>
        <H1 className="!text-2xl lg:!text-4xl">Editar alerta</H1>
      </div>

      <Card className="mt-6 flex flex-col gap-6 p-5 lg:p-7">
        <div className="flex items-center justify-between gap-3">
          <div><div className="text-base font-bold">Avisarme por correo</div><div className="mt-0.5 text-[13px] text-muted">{f.title}</div></div>
          <Switch checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} label="Alertas por correo activadas" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nombre del control"><input className={inputCls} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} maxLength={200} /></Field>
          <Field label="Fecha del control"><input className={inputCls} type="date" min={today()} value={f.due_date} onChange={e => setF({ ...f, due_date: e.target.value })} /></Field>
        </div>
        {f.due_date && <div className="-mt-3 text-[13px] text-muted">{fmtLong(f.due_date)}</div>}

        <div>
          <div className="mb-3 text-[13px] font-semibold text-muted">Avisar con anticipación</div>
          <div className="grid grid-cols-4 gap-2.5 sm:flex sm:flex-wrap">
            {OPTIONS.map(d => (
              <button key={d} aria-pressed={f.days.includes(d)} onClick={() => toggleDay(d)}
                className={`min-h-11 rounded-[22px] border px-2 text-sm sm:px-4 ${f.days.includes(d) ? 'border-brand bg-brand font-bold text-white' : 'border-field bg-white font-semibold'}`}>{d} {d === 1 ? 'día' : 'días'}</button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-muted">Enviar a</div>
          <div className="flex flex-col gap-2.5">
            {f.recipients.map(m => (
              <div key={m} className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-mist px-3.5 text-sm font-semibold text-mist-ink">
                <span className="truncate">{m}</span>
                <span className="flex items-center gap-2 text-xs">{label(m)}
                  {m !== user.email && <button aria-label={`Quitar ${m}`} onClick={() => setF({ ...f, recipients: f.recipients.filter(x => x !== m) })} className="flex size-8 items-center justify-center rounded-full hover:bg-white/60"><Icon name="close" size={16} /></button>}
                </span>
              </div>
            ))}
            <div className="flex gap-2">
              <input className={inputCls} type="email" placeholder="otra@persona.com" value={newMail} onChange={e => setNewMail(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addMail())} />
              <button onClick={addMail} className="min-h-12 flex-none rounded-xl border border-dashed border-brand px-4 text-sm font-bold text-brand">+ Agregar</button>
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-5 rounded-2xl bg-peach p-5">
        <div className="text-xs font-semibold text-peach-ink">Así se verá el correo</div>
        <div className="mt-1 text-[15px] font-bold text-peach-deep">En {first} {first === 1 ? 'día' : 'días'}: {f.title.toLowerCase()}</div>
        <div className="mt-0.5 text-[13px] text-peach-ink">Incluye fecha, lugar que anotes y enlace para ver el historial.</div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1"><button onClick={sendTest} disabled={!reminder} className="min-h-11 text-sm font-bold text-brand underline disabled:opacity-40 disabled:no-underline">Enviarme un correo de prueba</button><span className="text-sm text-muted">{testMsg}</span></div>
      <p className="mt-2 text-xs leading-relaxed text-muted">Guarda los cambios antes de probar. Los avisos reales los envía una tarea programada cada 15 minutos.</p>

      <ErrorText>{err}</ErrorText>
      <div className="sticky bottom-0 -mx-5 mt-6 border-t border-line bg-cream px-5 pb-6 pt-3 lg:static lg:mx-0 lg:border-0 lg:px-0">
        <Button className="w-full" onClick={save} disabled={busy || !canEdit}>Guardar cambios</Button>
      </div>
    </div>
  );
}
