import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { fmtDayYear, ageLong } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Button, Card, ConfirmModal, ErrorText, Field, H2, Icon, Modal, PageHeader, Pill, inputCls, initial } from '../components/ui.jsx';

const ROLE = { owner: 'Dueño', editor: 'Editor', viewer: 'Lector' };

function DeleteBabyModal({ baby, onClose, onDone }) {
  const [name, setName] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const ok = name.trim() === baby.name;
  const go = async (e) => {
    e.preventDefault(); if (!ok) return;
    setBusy(true); setErr('');
    try { await api(`/babies/${baby.id}`, 'DELETE', { confirm: name.trim() }); await onDone(); } catch (e2) { setErr(e2.message); setBusy(false); }
  };
  return (
    <Modal title="Eliminar bebé" onClose={onClose}>
      <form onSubmit={go} className="space-y-5">
        <p className="text-[15px] leading-relaxed">Se borrará <b>todo</b> el diario de {baby.name}: hitos, fotos, controles, sueño, blog, familia y, si lo hay, el embarazo. También perderán el acceso las personas con quienes lo compartes. <b>No se puede deshacer.</b></p>
        <Field label={`Para confirmar, escribe «${baby.name}»`}><input className={inputCls} value={name} onChange={e => setName(e.target.value)} autoComplete="off" autoFocus /></Field>
        <ErrorText>{err}</ErrorText>
        <button disabled={!ok || busy} className="min-h-12 w-full rounded-full bg-red-700 px-6 text-base font-bold text-white disabled:opacity-40">Eliminar para siempre</button>
        <button type="button" onClick={onClose} className="min-h-11 w-full text-sm font-bold text-brand">Cancelar</button>
      </form>
    </Modal>
  );
}

export default function Familia() {
  const { baby, members, loadData, user, onLogout, loadBabies, selectBaby } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', role: 'editor' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [del, setDel] = useState(false);
  const [rm, setRm] = useState(null);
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
                {owner && m.role !== 'owner' && <button onClick={() => setRm(m)} className="min-h-11 px-2 text-sm font-semibold text-red-700">Quitar</button>}
              </Card>
            ))}
          </div>
        </section>
        <section className="min-w-0 space-y-6">
          {owner && (
            <form onSubmit={invite} className="space-y-5 rounded-[22px] border border-line bg-white p-5 lg:p-6">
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
            <div className="mt-2 text-sm text-muted">{baby.born ? `Nació el ${fmtDayYear(baby.birth_date)} · ${ageLong(baby.birth_date)}` : `Fecha probable de parto: ${fmtDayYear(baby.birth_date)}`}</div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5">
              <button onClick={() => nav('/nuevo-bebe')} className="min-h-11 text-sm font-bold text-brand">+ Agregar otro bebé</button>
              {owner && <button onClick={() => setDel(true)} className="min-h-11 text-sm font-semibold text-red-700">Eliminar este bebé</button>}
            </div>
          </Card>
          <Link to="/publico" className="flex min-h-14 items-center gap-3.5 rounded-[22px] border border-line bg-white px-4 py-3 lg:hidden">
            <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-mist text-mist-ink"><Icon name="globe" size={22} /></span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">Página pública</span><span className="block text-[13px] text-muted">Comparte hitos con quien quieras</span></span>
            <Icon name="back" size={18} className="rotate-180 text-muted" />
          </Link>
          <button onClick={onLogout} className="min-h-11 text-sm font-semibold text-muted underline lg:hidden">Cerrar sesión</button>
        </section>
      </div>
      {rm && <ConfirmModal title="Quitar acceso" confirmLabel="Quitar acceso" busyLabel="Quitando…" onConfirm={() => remove(rm.id)} onClose={() => setRm(null)}>¿Quitar a {rm.email} del diario de {baby.name}? Dejará de poder verlo, pero puedes volver a invitarle cuando quieras.</ConfirmModal>}
      {del && <DeleteBabyModal baby={baby} onClose={() => setDel(false)} onDone={async () => {
        localStorage.removeItem('babyId');
        const list = await loadBabies();
        if (list.length) selectBaby(list[0].id);
        nav('/');
      }} />}
    </div>
  );
}
