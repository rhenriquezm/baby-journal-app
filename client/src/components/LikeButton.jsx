import { useState } from 'react';
import { api } from '../lib/api.js';
import { Icon } from './ui.jsx';

// «Me gusta» anónimos: el visitante se identifica con un token aleatorio guardado en su navegador (sin cuenta ni datos personales).
const KEY = 'bebe.visitor', LIKED = 'bebe.likes';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento: funciona en esta visita */ } };
function visitor() {
  let v = read(KEY, null);
  if (typeof v !== 'string' || !/^[a-f0-9]{32}$/.test(v)) { v = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); write(KEY, v); }
  return v;
}
export const isLiked = (id) => read(LIKED, []).includes(id);
const remember = (id, on) => { const s = new Set(read(LIKED, [])); on ? s.add(id) : s.delete(id); write(LIKED, [...s].slice(-500)); };

// Contador pequeño y no interactivo para las tarjetas (no se muestra con 0)
export function LikeCount({ id, n }) {
  if (!n) return null;
  const liked = isLiked(id);
  return <span className={`inline-flex items-center gap-1 text-xs font-semibold ${liked ? 'text-pink-ink' : 'text-muted'}`}><Icon name="heart" size={15} className={liked ? 'fill-current' : ''} /><span className="sr-only">Me gusta: </span>{n}</span>;
}

// Botón del detalle de la entrada: optimista, se puede quitar, y si falla vuelve al estado anterior
export default function LikeButton({ slug, id, initial = 0 }) {
  const [liked, setLiked] = useState(() => isLiked(id));
  const [n, setN] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [pop, setPop] = useState(0);
  const toggle = async () => {
    if (busy) return;
    const was = liked, was_n = n, on = !was;
    setBusy(true); setErr(''); setLiked(on); setN(Math.max(0, n + (on ? 1 : -1))); if (on) setPop(k => k + 1);
    try {
      const r = await api(`/public/${encodeURIComponent(slug)}/blog/${id}/like`, on ? 'POST' : 'DELETE', { visitor: visitor() });
      setN(r.likes); remember(id, on);
    } catch (e) { setLiked(was); setN(was_n); setErr(/demasiados/i.test(e.message) ? 'Demasiados intentos, prueba más tarde.' : 'No se pudo guardar. Inténtalo de nuevo.'); }
    setBusy(false);
  };
  return (
    <div className="mt-10 flex flex-col items-center gap-1.5">
      <button type="button" onClick={toggle} aria-pressed={liked} aria-label={liked ? `Quitar me gusta (${n})` : `Me gusta (${n})`}
        className={`inline-flex min-h-11 min-w-11 items-center gap-2 rounded-full border px-5 text-[15px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${liked ? 'border-pink-ink/30 bg-pink text-pink-ink' : 'border-field bg-white text-ink hover:bg-sand'}`}>
        <span key={pop} className={`flex ${pop ? 'dh-like-pop' : ''}`}><Icon name="heart" size={22} className={liked ? 'fill-current' : ''} /></span>
        <span aria-hidden="true">{liked ? 'Te gustó' : 'Me gusta'}</span>
        {n > 0 && <span aria-hidden="true" className="tabular-nums opacity-80">{n}</span>}
      </button>
      <p className="min-h-4 text-xs text-red-700" role="status">{err}</p>
    </div>
  );
}
