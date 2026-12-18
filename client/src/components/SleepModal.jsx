import { useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { KIND, addDays, dayOf, ms, nowStamp, stampOf } from '../lib/sleep.js';
import { Button, ErrorText, Field, Modal, Switch, inputCls } from './ui.jsx';

const dtCls = `${inputCls} min-w-0 appearance-none text-left`;

// Registrar o editar una noche o siesta
export default function SleepModal({ session, onClose, onSaved }) {
  const { baby } = useApp();
  const editing = !!session;
  const [f, setF] = useState(() => {
    if (session) return { kind: session.kind, start: session.start, end: session.end || '', ongoing: !session.end, wakings: session.wakings ?? '', note: session.note || '' };
    const now = new Date(), h = new Date(now.getTime() - 3600e3);
    return { kind: 'nap', start: stampOf(h), end: stampOf(now), ongoing: false, wakings: '', note: '' };
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const pickKind = (kind) => {
    // Al cambiar a "Noche" en un registro nuevo, propone ayer 20:30 → hoy 06:30
    if (!editing && kind === 'night' && f.kind !== 'night') {
      const t = dayOf(nowStamp());
      setF(p => ({ ...p, kind, start: `${addDays(t, -1)}T20:30`, end: `${t}T06:30`, ongoing: false }));
    } else set('kind', kind);
  };
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!f.start) return setErr('Indica a qué hora se durmió.');
    if (!f.ongoing) {
      if (!f.end) return setErr('Indica a qué hora despertó o marca “Sigue durmiendo”.');
      if (ms(f.end) <= ms(f.start)) return setErr('Despertó antes de dormirse: revisa las horas.');
      if (ms(f.end) - ms(f.start) > 24 * 3600e3) return setErr('Un registro no puede durar más de 24 horas.');
    }
    setBusy(true);
    try {
      const body = { kind: f.kind, start: f.start, end: f.ongoing ? null : f.end, wakings: f.kind === 'night' && f.wakings !== '' ? +f.wakings : null, note: f.note.trim() || null };
      const saved = await api(editing ? `/babies/${baby.id}/sleep/${session.id}` : `/babies/${baby.id}/sleep`, editing ? 'PATCH' : 'POST', body);
      await onSaved(saved); onClose();
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Modal title={editing ? 'Editar sueño' : 'Registrar sueño'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div role="group" aria-label="Tipo de sueño" className="grid grid-cols-2 gap-2 rounded-full bg-sand p-1">
          {Object.entries(KIND).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => pickKind(k)}
              className={`min-h-11 rounded-full text-[15px] font-bold ${f.kind === k ? 'bg-white text-brand shadow-sm' : 'text-muted'}`}>{label}</button>
          ))}
        </div>
        <Field label="Se durmió"><input type="datetime-local" required value={f.start} onChange={e => set('start', e.target.value)} className={dtCls} /></Field>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-sand px-4 py-3">
          <span className="text-[15px] font-semibold">Sigue durmiendo</span>
          <Switch checked={f.ongoing} onChange={v => set('ongoing', v)} label="Sigue durmiendo" />
        </div>
        {!f.ongoing && <Field label="Despertó"><input type="datetime-local" value={f.end} onChange={e => set('end', e.target.value)} className={dtCls} /></Field>}
        {f.kind === 'night' && <Field label="Despertares durante la noche"><input type="number" inputMode="numeric" min="0" max="30" value={f.wakings} onChange={e => set('wakings', e.target.value)} placeholder="Ej.: 2" className={inputCls} /></Field>}
        <Field label="Nota (opcional)"><input type="text" maxLength={500} value={f.note} onChange={e => set('note', e.target.value)} placeholder="Ej.: se durmió en brazos" className={inputCls} /></Field>
        <ErrorText>{err}</ErrorText>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
