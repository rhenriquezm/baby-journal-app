import { useState } from 'react';
import { api } from '../lib/api.js';
import { Button, ErrorText, Field, Modal, inputCls } from './ui.jsx';

// Cambiar la contraseña de la cuenta (pide la actual; cierra la sesión en otros dispositivos)
export default function PasswordModal({ onClose }) {
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (f.next.length < 10) return setErr('La nueva contraseña debe tener al menos 10 caracteres.');
    if (f.next !== f.again) return setErr('Las dos contraseñas nuevas no coinciden.');
    setBusy(true);
    try { await api('/auth/password', 'POST', { current: f.current, next: f.next }); setDone(true); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  if (done) return (
    <Modal title="Contraseña actualizada" onClose={onClose}>
      <p className="text-[15px] leading-relaxed text-ink/80">Listo. Usa la nueva contraseña la próxima vez que inicies sesión. Por seguridad, se cerró la sesión en tus otros dispositivos.</p>
      <div className="mt-6 flex justify-end"><Button onClick={onClose}>Entendido</Button></div>
    </Modal>
  );
  return (
    <Modal title="Cambiar contraseña" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field label="Contraseña actual"><input className={inputCls} type="password" autoComplete="current-password" required value={f.current} onChange={set('current')} /></Field>
        <Field label="Nueva contraseña (mínimo 10 caracteres)"><input className={inputCls} type="password" autoComplete="new-password" minLength={10} required value={f.next} onChange={set('next')} /></Field>
        <Field label="Repite la nueva contraseña"><input className={inputCls} type="password" autoComplete="new-password" minLength={10} required value={f.again} onChange={set('again')} /></Field>
        <ErrorText>{err}</ErrorText>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Cambiar contraseña'}</Button>
        </div>
      </form>
    </Modal>
  );
}
