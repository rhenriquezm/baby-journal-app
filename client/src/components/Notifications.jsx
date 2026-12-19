import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Icon } from './ui.jsx';

const EVERY = 20000;   // cada 20 s mientras la pestaña está a la vista
const SHOW = 9000;
export const KIND = { rsvp: ['gift', 'bg-mint text-mint-ink'], invite: ['gift', 'bg-peach text-peach-ink'], reminder: ['bell', 'bg-butter text-butter-ink'] };

// Revisa si hay notificaciones nuevas del bebé: mantiene el contador de no leídas y muestra tarjetas emergentes.
export function useNotificationFeed(baby) {
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState([]);
  const last = useRef(null);

  useEffect(() => {
    if (!baby?.id) return;
    let dead = false, busy = false;
    last.current = null; setUnread(0); setToasts([]);
    const poll = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const r = await api(`/babies/${baby.id}/notifications/poll${last.current != null ? `?after=${last.current}` : ''}`);
        if (dead) return;
        last.current = r.last_id; setUnread(r.unread);
        if (r.items.length) {
          setToasts(t => [...t, ...r.items].slice(-4));
          window.dispatchEvent(new CustomEvent('rsvp-update'));
          for (const i of r.items) setTimeout(() => setToasts(t => t.filter(x => x.id !== i.id)), SHOW);
        }
      } catch { /* sin conexión: se reintenta */ } finally { busy = false; }
    };
    const onRead = () => setUnread(0);
    poll();
    const timer = setInterval(poll, EVERY);
    const vis = () => { if (!document.hidden) poll(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('notif-read', onRead);
    return () => { dead = true; clearInterval(timer); document.removeEventListener('visibilitychange', vis); window.removeEventListener('notif-read', onRead); };
  }, [baby?.id]);

  return { unread, toasts, dismiss: (id) => setToasts(t => t.filter(x => x.id !== id)) };
}

export function Toasts({ feed }) {
  const nav = useNavigate();
  if (!feed.toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2.5 px-4 sm:inset-x-auto sm:right-5 sm:top-5 sm:items-end" role="status" aria-live="polite">
      {feed.toasts.map(t => {
        const [icon, cls] = KIND[t.kind] || KIND.reminder;
        return (
          <div key={t.id} className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[20px] border border-line bg-white p-3.5 shadow-[0_18px_40px_-16px_rgba(46,52,69,0.45)]">
            <button onClick={() => { feed.dismiss(t.id); nav('/notificaciones'); }} className="flex min-w-0 flex-1 items-start gap-3 text-left">
              <span className={`flex size-10 flex-none items-center justify-center rounded-2xl ${cls}`}><Icon name={icon} size={20} /></span>
              <span className="min-w-0">
                <span className="block break-words text-[14px] font-bold leading-snug">{t.title}</span>
                {t.body && <span className="block line-clamp-2 text-[13px] text-muted">{t.body}</span>}
              </span>
            </button>
            <button onClick={() => feed.dismiss(t.id)} aria-label="Cerrar aviso" className="-mr-1 -mt-1 flex size-9 flex-none items-center justify-center rounded-full text-muted hover:bg-sand"><span aria-hidden="true" className="text-lg leading-none">×</span></button>
          </div>
        );
      })}
    </div>
  );
}

export const Badge = ({ n, className = '' }) => n > 0 ? <span aria-label={`${n} sin leer`} className={`inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-bold leading-5 text-white ${className}`}>{n > 9 ? '9+' : n}</span> : null;
