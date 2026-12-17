import { useState } from 'react';
import { api } from '../lib/api.js';
import { Button, ErrorText, Field, inputCls } from '../components/ui.jsx';

export default function Auth({ onDone }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { onDone(await api('/auth/' + mode, 'POST', f)); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-peach p-14 lg:flex">
        <div className="font-display text-xl font-semibold text-peach-deep">Diario de hitos</div>
        <div>
          <h1 className="font-display text-6xl font-semibold leading-[1.05] text-peach-deep">Cada primera vez,<br />en un solo lugar.</h1>
          <p className="mt-5 max-w-md text-lg text-peach-ink">Hitos, controles, curvas de crecimiento y avisos por correo para toda la familia. Privado por defecto.</p>
        </div>
        <div className="text-sm text-peach-ink">Solo se comparte lo que tú decides.</div>
      </div>
      <div className="flex min-h-screen items-center justify-center p-6 lg:min-h-0">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <div>
            <h2 className="font-display text-[32px] font-semibold leading-tight">{mode === 'login' ? 'Bienvenida de vuelta' : 'Crea tu cuenta'}</h2>
            <p className="mt-1 text-sm text-muted">{mode === 'login' ? 'Entra para ver el diario de tu bebé.' : 'Empieza a guardar los momentos importantes.'}</p>
          </div>
          <Field label="Correo"><input className={inputCls} type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} required /></Field>
          <Field label={mode === 'login' ? 'Contraseña' : 'Contraseña (mínimo 10 caracteres)'}>
            <input className={inputCls} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? undefined : 10} value={f.password} onChange={e => setF({ ...f, password: e.target.value })} required />
          </Field>
          <ErrorText>{err}</ErrorText>
          <Button className="w-full">{mode === 'login' ? 'Entrar' : 'Crear cuenta'}</Button>
          <button type="button" className="min-h-11 w-full text-sm font-semibold text-brand" onClick={() => { setErr(''); setMode(mode === 'login' ? 'register' : 'login'); }}>
            {mode === 'login' ? '¿Primera vez? Crear cuenta' : 'Ya tengo cuenta'}
          </button>
        </form>
      </div>
    </div>
  );
}
