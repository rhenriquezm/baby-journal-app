import { useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { Avatar } from '../components/UserMenu.jsx';
import { Button, Card, ErrorText, Field, H2, Icon, PageHeader, inputCls } from '../components/ui.jsx';

const MIN = 10;
const Ok = ({ children }) => children ? <p role="status" className="text-sm font-semibold text-emerald-700">{children}</p> : null;

function Perfil({ user, updateUser }) {
  const [name, setName] = useState(user.display_name || '');
  const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false);
  const dirty = name.trim() !== (user.display_name || '');
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setOk('');
    if (/[<>]/.test(name)) return setErr('El nombre no puede incluir los símbolos < ni >.');
    setBusy(true);
    try {
      const u = await api('/auth/profile', 'PATCH', { name: name.trim() || null });
      updateUser(u); setName(u.display_name || ''); setOk('Nombre guardado.');
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <Card className="p-5 lg:p-7">
      <div className="mb-5 flex items-center gap-4">
        <Avatar name={user.name} size={56} />
        <div className="min-w-0"><H2>Perfil</H2><p className="truncate text-sm text-muted">Así te ven quienes comparten el diario contigo.</p></div>
      </div>
      <form onSubmit={submit} className="flex max-w-lg flex-col gap-5">
        <Field label="Correo (no se puede cambiar)"><input className={`${inputCls} bg-sand text-muted`} value={user.email} readOnly aria-readonly="true" /></Field>
        <Field label="Nombre para mostrar">
          <input className={inputCls} value={name} maxLength={60} autoComplete="name" placeholder={user.email.split('@')[0]} onChange={(e) => { setName(e.target.value); setOk(''); }} />
          <span className="mt-1.5 block text-[12px] text-muted">Hasta 60 caracteres. Si lo dejas vacío usamos la primera parte de tu correo.</span>
        </Field>
        <ErrorText>{err}</ErrorText><Ok>{ok}</Ok>
        <div><Button type="submit" disabled={busy || !dirty} className="w-full sm:w-auto">{busy ? 'Guardando…' : 'Guardar nombre'}</Button></div>
      </form>
    </Card>
  );
}

function Req({ met, children }) {
  return <li className={`flex items-center gap-2 text-[13px] ${met ? 'font-semibold text-emerald-700' : 'text-muted'}`}><span aria-hidden="true">{met ? '✓' : '○'}</span>{children}<span className="sr-only">{met ? ' (cumplido)' : ' (pendiente)'}</span></li>;
}

function Clave({ user, updateUser }) {
  const has = user.has_password;
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setOk(''); };
  const type = show ? 'text' : 'password';
  const longEnough = f.next.length >= MIN, differs = !has || (f.next !== '' && f.next !== f.current), same = f.again !== '' && f.again === f.next;
  const ready = longEnough && differs && same && (!has || f.current !== '');
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setOk('');
    if (!ready) return setErr('Revisa los requisitos de la contraseña.');
    setBusy(true);
    try {
      const r = await api('/auth/password', 'POST', has ? { current: f.current, next: f.next } : { next: f.next });
      setF({ current: '', next: '', again: '' }); setShow(false);
      setOk(r.created ? 'Contraseña creada. Ya puedes entrar también con tu correo y contraseña.' : 'Contraseña actualizada. Cerramos tu sesión en los otros dispositivos.');
      if (r.created) updateUser({ ...user, has_password: true });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <Card className="p-5 lg:p-7">
      <div className="mb-5"><H2>{has ? 'Contraseña' : 'Crear contraseña'}</H2>
        <p className="mt-1 text-sm text-muted">{has ? 'Al cambiarla, cerramos tu sesión en los demás dispositivos.' : 'Hoy entras con Google. Puedes crear una contraseña para entrar también con tu correo.'}</p></div>
      <form onSubmit={submit} className="flex max-w-lg flex-col gap-5">
        {has && <Field label="Contraseña actual"><input className={inputCls} type={type} autoComplete="current-password" value={f.current} onChange={set('current')} /></Field>}
        <Field label="Nueva contraseña"><input className={inputCls} type={type} autoComplete="new-password" maxLength={200} value={f.next} onChange={set('next')} aria-describedby="req-clave" /></Field>
        <Field label="Repite la nueva contraseña"><input className={inputCls} type={type} autoComplete="new-password" maxLength={200} value={f.again} onChange={set('again')} aria-describedby="req-clave" /></Field>
        <ul id="req-clave" className="flex flex-col gap-1" aria-label="Requisitos de la contraseña">
          <Req met={longEnough}>Al menos {MIN} caracteres</Req>
          {has && <Req met={differs}>Distinta de la actual</Req>}
          <Req met={same}>Las dos contraseñas coinciden</Req>
        </ul>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold"><input type="checkbox" className="size-5" checked={show} onChange={(e) => setShow(e.target.checked)} />Mostrar contraseñas</label>
        <ErrorText>{err}</ErrorText><Ok>{ok}</Ok>
        <div><Button type="submit" disabled={busy || !ready} className="w-full sm:w-auto">{busy ? 'Guardando…' : has ? 'Cambiar contraseña' : 'Crear contraseña'}</Button></div>
      </form>
    </Card>
  );
}

function Sesiones() {
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setErr(''); setMsg(''); setBusy(true);
    try { const r = await api('/auth/sessions/revoke-others', 'POST', {}); setMsg(r.closed ? `Cerramos la sesión en ${r.closed} ${r.closed === 1 ? 'dispositivo' : 'dispositivos'}.` : 'No había otras sesiones abiertas.'); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <Card className="p-5 lg:p-7">
      <div className="mb-4 flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-2xl bg-mist text-mist-ink"><Icon name="lock" size={22} /></span><H2>Sesiones</H2></div>
      <p className="mb-4 max-w-lg text-sm text-muted">Si usaste tu cuenta en un computador ajeno o perdiste un teléfono, cierra la sesión en todos los demás dispositivos. Esta sesión sigue abierta.</p>
      <ErrorText>{err}</ErrorText><Ok>{msg}</Ok>
      <div className="mt-3"><Button variant="ghost" onClick={go} disabled={busy} className="w-full sm:w-auto">{busy ? 'Cerrando…' : 'Cerrar sesión en los demás dispositivos'}</Button></div>
    </Card>
  );
}

export default function Cuenta() {
  const { user, updateUser } = useApp();
  return (
    <div>
      <PageHeader title="Mi cuenta" subtitle="Tu nombre, tu contraseña y tus sesiones abiertas." />
      <div className="flex max-w-3xl flex-col gap-5">
        <Perfil user={user} updateUser={updateUser} />
        <Clave user={user} updateUser={updateUser} />
        <Sesiones />
      </div>
    </div>
  );
}
