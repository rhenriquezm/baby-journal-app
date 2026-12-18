import { useState } from 'react';
import { api, uploadPhoto } from '../lib/api.js';
import { today } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Button, ErrorText, Field, Icon, Modal, inputCls } from './ui.jsx';

export const CATEGORIES = ['Desarrollo', 'Familia', 'Salud', 'Alimentación', 'Otro'];

export default function AddMilestone({ onClose, milestone }) {
  const editing = !!milestone;
  const { baby, loadData } = useApp();
  const [f, setF] = useState(editing
    ? { date: milestone.date, title: milestone.title, note: milestone.note || '', category: milestone.category || 'Otro' }
    : { date: today(), title: '', note: '', category: 'Desarrollo' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState([]);
  const [prog, setProg] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { ...f, note: f.note || null };
      let m;
      if (editing) { await api(`/babies/${baby.id}/milestones/${milestone.id}`, 'PATCH', body); m = milestone; }
      else m = await api(`/babies/${baby.id}/milestones`, 'POST', body);
      const failed = [];
      for (let i = 0; i < files.length; i++) {
        setProg(`Subiendo foto ${i + 1} de ${files.length}…`);
        try { await uploadPhoto(baby.id, files[i], m.id); } catch (e) { failed.push(e.message); }
      }
      await loadData();
      if (failed.length) { setErr(`El hito se guardó, pero ${failed.length} foto(s) fallaron: ${failed[0]}`); setBusy(false); setProg(''); setFiles([]); return; }
      onClose();
    } catch (e) { setErr(e.message); setBusy(false); setProg(''); }
  };
  return (
    <Modal title={editing ? 'Editar hito' : 'Nuevo hito'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="¿Qué pasó?"><input className={inputCls} placeholder="Primera sonrisa" value={f.title} onChange={set('title')} required autoFocus maxLength={200} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Fecha"><input className={inputCls} type="date" value={f.date} onChange={set('date')} max={today()} required /></Field>
          <Field label="Categoría"><select className={inputCls} value={f.category} onChange={set('category')}>{[...new Set([...CATEGORIES, f.category])].map(c => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <Field label="Nota (opcional)"><textarea className={`${inputCls} py-3`} rows={3} value={f.note} onChange={set('note')} maxLength={5000} /></Field>
        <Field label={editing ? 'Agregar más fotos (opcional)' : 'Fotos (opcional)'}>
          <span className="flex flex-wrap items-center gap-3">
            <span className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-bold text-ink hover:bg-sand"><Icon name="image" size={18} />{files.length ? 'Cambiar selección' : 'Elegir fotos'}</span>
            <span className="text-[13px] text-muted">{files.length ? `${files.length} ${files.length === 1 ? 'foto' : 'fotos'}${editing ? '' : ' · la primera será la destacada'}` : 'Hasta 12 fotos'}</span>
            <input type="file" accept="image/*" multiple className="sr-only" onChange={e => setFiles([...e.target.files].slice(0, 12))} />
          </span>
        </Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>{busy ? (prog || 'Guardando…') : (editing ? 'Guardar cambios' : 'Guardar hito')}</Button>
      </form>
    </Modal>
  );
}
