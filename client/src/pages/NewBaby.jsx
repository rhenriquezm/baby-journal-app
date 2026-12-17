import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { today } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Button, ErrorText, Field, H1, inputCls } from '../components/ui.jsx';

export default function NewBaby() {
  const { babies, loadBabies, selectBaby } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', birth_date: '', sex: '' });
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try {
      const b = await api('/babies', 'POST', { name: f.name, birth_date: f.birth_date, sex: f.sex || null });
      await loadBabies(); selectBaby(b.id); nav('/');
    } catch (e) { setErr(e.message); }
  };
  return (
    <div className="mx-auto max-w-md">
      <H1>{babies?.length ? 'Agregar bebé' : 'Bienvenida'}</H1>
      <p className="mt-2 text-muted">{babies?.length ? 'Cada bebé tiene su propio diario.' : 'Cuéntanos sobre tu bebé para empezar su diario.'}</p>
      <form onSubmit={submit} className="mt-8 space-y-5 rounded-[18px] border border-line bg-white p-6">
        <Field label="Nombre"><input className={inputCls} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required maxLength={120} autoFocus /></Field>
        <Field label="Fecha de nacimiento"><input className={inputCls} type="date" max={today()} value={f.birth_date} onChange={e => setF({ ...f, birth_date: e.target.value })} required /></Field>
        <Field label="Sexo (para las curvas de la OMS)">
          <select className={inputCls} value={f.sex} onChange={e => setF({ ...f, sex: e.target.value })}>
            <option value="">Prefiero no indicar</option><option value="f">Niña</option><option value="m">Niño</option>
          </select>
        </Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full">Crear diario</Button>
      </form>
    </div>
  );
}
