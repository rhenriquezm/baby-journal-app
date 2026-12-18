import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { today } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Button, ErrorText, Field, H1, Switch, inputCls } from '../components/ui.jsx';

export default function NewBaby() {
  const { babies, loadBabies, selectBaby } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', birth_date: '', sex: '', pregnant: false, due: '', lmp: '' });
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try {
      if (f.pregnant && !f.due && !f.lmp) return setErr('Indica la fecha probable de parto o la de la última regla.');
      const b = await api('/babies', 'POST', f.pregnant
        ? { name: f.name, pregnant: true, ...(f.due ? { due_date: f.due } : { lmp_date: f.lmp }), sex: f.sex || null }
        : { name: f.name, birth_date: f.birth_date, sex: f.sex || null });
      await loadBabies(); selectBaby(b.id); nav('/');
    } catch (e) { setErr(e.message); }
  };
  return (
    <div className="mx-auto max-w-md">
      <H1>{babies?.length ? 'Agregar bebé' : 'Bienvenida'}</H1>
      <p className="mt-2 text-muted">{babies?.length ? 'Cada bebé tiene su propio diario.' : 'Cuéntanos sobre tu bebé para empezar su diario.'}</p>
      <form onSubmit={submit} className="mt-8 space-y-5 rounded-[22px] border border-line bg-white p-6">
        <Field label="Nombre"><input className={inputCls} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required maxLength={120} autoFocus /></Field>
        <div className="flex items-center justify-between gap-3">
          <div><div className="text-base font-bold">Aún no nace</div><div className="mt-0.5 text-[13px] text-muted">Lleva el embarazo: semanas, controles, peso, pataditas y más</div></div>
          <Switch checked={f.pregnant} onChange={(v) => setF({ ...f, pregnant: v })} label="El bebé aún no nace" />
        </div>
        {f.pregnant ? <>
          <Field label="Fecha probable de parto"><input className={inputCls} type="date" value={f.due} onChange={e => setF({ ...f, due: e.target.value, lmp: e.target.value ? '' : f.lmp })} /></Field>
          <Field label="o fecha de la última regla (si no sabes la anterior)"><input className={inputCls} type="date" max={today()} value={f.lmp} disabled={!!f.due} onChange={e => setF({ ...f, lmp: e.target.value })} /></Field>
        </> : <Field label="Fecha de nacimiento"><input className={inputCls} type="date" max={today()} value={f.birth_date} onChange={e => setF({ ...f, birth_date: e.target.value })} required /></Field>}
        <Field label="Sexo (para las curvas de la OMS)">
          <select className={inputCls} value={f.sex} onChange={e => setF({ ...f, sex: e.target.value })}>
            <option value="">Prefiero no indicar</option><option value="f">Niña</option><option value="m">Niño</option>
          </select>
        </Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full">{f.pregnant ? 'Crear diario del embarazo' : 'Crear diario'}</Button>
      </form>
    </div>
  );
}
