import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { fmtDayYear, ageLong } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Button, Card, ErrorText, Field, H2, Icon, PageHeader, Pill, inputCls, initial } from '../components/ui.jsx';

const ROLE = { owner: 'Dueño', editor: 'Editor', viewer: 'Lector' };

export default function Familia() {
  const { baby, members, loadData, user, onLogout } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', role: 'editor' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  if (!baby) return null;
  const owner = baby.role === 'owner';
  const invite = async (e) => {
    e.preventDefault(); setErr(''); setOk('');
    try { await api(`/babies/${baby.id}/members`, 'POST', f); setOk('Listo, ya tiene acceso.'); setF({ ...f, email: '' }); loadData(); } catch (e) { setErr(e.message); }
  };
  const remove = async (id) => { await api(`/babies/${baby.id}/members/${id}`, 'DELETE'); loadData(); };
  return (
    <div>
      <PageHeader title="Familia" subtitle={`Quién puede ver y editar el diario de ${baby.name}`} />
      <div className="grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-10">
        <section className="min-w-0">
          <H2 className="mb-4">Personas con acceso</H2>
          <div className="flex flex-col gap-3">
            {members.map(m => (
              <Card key={m.id} className="flex items-center gap-3.5 px-4 py-3.5">
                <span className="flex size-10 flex-none items-center justify-center rounded-full bg-peach font-bold text-peach-ink">{initial(m.email)}</span>
                <div className="min-w-0 flex-1"><div className="truncate text-[15px] font-bold">{m.email}{m.id === user.id && <span className="font-medium text-muted"> (tú)</span>}</div></div>
                <Pill className="flex-none" tone={m.role === 'owner' ? 'peach' : 'mist'}>{ROLE[m.role]}</Pill>
                {owner && m.role !== 'owner' && <button onClick={() => remove(m.id)} className="min-h-11 px-2 text-sm font-semibold text-red-700">Quitar</button>}
              </Card>
            ))}
          </div>
        </section>
        <section className="min-w-0 space-y-6">
          {owner && (
            <form onSubmit={invite} className="space-y-5 rounded-[18px] border border-line bg-white p-5 lg:p-6">
              <H2>Dar acceso</H2>
              <p className="-mt-2 text-[13px] leading-relaxed text-muted">La persona debe haberse registrado antes con su correo.</p>
              <Field label="Correo"><input className={inputCls} type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} required /></Field>
              <Field label="Rol"><select className={inputCls} value={f.role} onChange={e => setF({ ...f, role: e.target.value })}><option value="editor">Editor: agrega y edita</option><option value="viewer">Lector: solo puede ver</option></select></Field>
              <ErrorText>{err}</ErrorText>{ok && <p className="text-sm font-medium text-brand">{ok}</p>}
              <Button className="w-full">Dar acceso</Button>
            </form>
          )}
          <Card className="p-5 lg:p-6">
            <H2>{baby.name}</H2>
            <div className="mt-2 text-sm text-muted">Nació el {fmtDayYear(baby.birth_date)} · {ageLong(baby.birth_date)}</div>
            <button onClick={() => nav('/nuevo-bebe')} className="mt-4 min-h-11 text-sm font-bold text-brand">+ Agregar otro bebé</button>
          </Card>
          <Link to="/publico" className="flex min-h-14 items-center gap-3.5 rounded-[18px] border border-line bg-white px-4 py-3 lg:hidden">
            <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-mist text-mist-ink"><Icon name="globe" size={22} /></span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">Página pública</span><span className="block text-[13px] text-muted">Comparte hitos con quien quieras</span></span>
            <Icon name="back" size={18} className="rotate-180 text-muted" />
          </Link>
          <button onClick={onLogout} className="min-h-11 text-sm font-semibold text-muted underline lg:hidden">Cerrar sesión</button>
        </section>
      </div>
    </div>
  );
}
