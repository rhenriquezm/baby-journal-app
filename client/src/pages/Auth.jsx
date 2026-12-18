import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { Logo, LogoMark } from '../components/Brand.jsx';
import { Button, ErrorText, Field, inputCls } from '../components/ui.jsx';

// Botón oficial de Google (Google Identity Services). Solo aparece si el servidor tiene GOOGLE_CLIENT_ID.
function GoogleButton({ clientId, onCredential, onError }) {
  const box = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let dead = false;
    const reveal = () => {
      const t0 = Date.now();
      const tick = () => {
        if (dead) return;
        const svg = box.current?.querySelector('svg');
        const ok = svg && svg.getBoundingClientRect().width > 0 && svg.getBoundingClientRect().width <= 40;
        if (ok || Date.now() - t0 > 3000) setTimeout(() => !dead && setReady(true), 120);
        else requestAnimationFrame(tick);
      };
      tick();
    };
    const draw = () => {
      if (dead || !box.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => onCredential(r.credential), ux_mode: 'popup' });
      box.current.innerHTML = '';
      window.google.accounts.id.renderButton(box.current, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'es', logo_alignment: 'left', width: Math.min(384, box.current.clientWidth || 320) });
      reveal();
    };
    if (window.google?.accounts?.id) draw();
    else {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true; s.onload = draw;
      s.onerror = () => onError('No se pudo cargar el acceso con Google. Usa tu correo y contraseña.');
      document.head.appendChild(s);
    }
    return () => { dead = true; };
  }, [clientId]);
  return <div ref={box} className={'flex h-11 w-full justify-center overflow-hidden transition-opacity duration-200 ' + (ready ? 'opacity-100' : 'opacity-0') + ' [&_svg]:max-h-10 [&_svg]:max-w-10'} />;
}

export default function Auth({ onDone }) {
  const [gid, setGid] = useState(null);
  useEffect(() => { api('/auth/config').then(c => setGid(c.google_client_id || null)).catch(() => {}); }, []);
  const withGoogle = async (credential) => {
    setErr('');
    try { onDone(await api('/auth/google', 'POST', { credential })); } catch (e) { setErr(e.message); }
  };
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { onDone(await api('/auth/' + mode, 'POST', f)); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-pink via-lilac to-mist p-14 lg:flex">
        <span aria-hidden="true" className="dh-float absolute -right-10 top-24 size-48 rounded-full bg-white/40" />
        <span aria-hidden="true" className="dh-float absolute -left-12 bottom-28 size-40 rounded-full bg-butter/70 [animation-delay:2s]" />
        <span aria-hidden="true" className="dh-float absolute right-24 bottom-40 size-16 rounded-full bg-mint/80 [animation-delay:4s]" />
        <Logo size={48} textClass="text-2xl" className="relative" />
        <div className="relative">
          <h1 className="font-display text-6xl font-semibold leading-[1.05] text-lilac-ink">Cada primera vez,<br />en un solo lugar.</h1>
          <p className="mt-5 max-w-md text-lg text-ink/75">Hitos, controles, curvas de crecimiento y avisos por correo para toda la familia. Privado por defecto.</p>
        </div>
        <div className="relative text-sm font-semibold text-ink/70">Solo se comparte lo que tú decides.</div>
      </div>
      <div className="flex min-h-screen items-center justify-center p-6 lg:min-h-0">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <div className="flex justify-center lg:hidden"><LogoMark size={72} /></div>
          <div className="text-center lg:text-left">
            <h2 className="font-display text-[32px] font-semibold leading-tight">{mode === 'login' ? 'Bienvenida de vuelta' : 'Crea tu cuenta'}</h2>
            <p className="mt-1 text-sm text-muted">{mode === 'login' ? 'Entra para ver el diario de tu bebé.' : 'Empieza a guardar los momentos importantes.'}</p>
          </div>
          {gid && <>
            <GoogleButton clientId={gid} onCredential={withGoogle} onError={setErr} />
            <div className="flex items-center gap-3 text-xs font-semibold text-muted" aria-hidden="true"><span className="h-px flex-1 bg-line" />o con tu correo<span className="h-px flex-1 bg-line" /></div>
          </>}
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
