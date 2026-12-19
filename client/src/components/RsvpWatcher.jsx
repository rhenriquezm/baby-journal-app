import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { Icon } from './ui.jsx';

const EVERY = 20000;   // cada 20 s mientras la pestaña está a la vista
const SHOW = 9000;
const WORDS = { yes: ['confirmó que va', 'bg-mint text-mint-ink'], maybe: ['respondió «quizás»', 'bg-butter text-butter-ink'], no: ['no podrá ir', 'bg-pink text-pink-ink'] };

// Avisa con una tarjeta emergente cuando un invitado responde a una fiesta mientras estás usando la app.
export default function RsvpWatcher() {
  const { baby } = useApp();
  const nav = useNavigate();
  const [toasts, setToasts] = useState([]);
  const since = useRef(null);

  useEffect(() => {
    if (!baby?.born) return;
    let dead = false, timer = 0, busy = false;
    since.current = null;
    const poll = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const r = await api(`/babies/${baby.id}/events/activity${since.current ? `?since=${encodeURIComponent(since.current)}` : ''}`);
        if (dead) return;
        since.current = r.now;
        if (r.items.length) {
          setToasts(t => [...t, ...r.items.map(i => ({ ...i, key: `${i.id}-${i.at}` }))].slice(-4));
          window.dispatchEvent(new CustomEvent('rsvp-update'));
          for (const i of r.items) setTimeout(() => setToasts(t => t.filter(x => x.key !== `${i.id}-${i.at}`)), SHOW);
        }
      } catch { /* sin conexión: se reintenta */ } finally { busy = false; }
    };
    poll();
    timer = setInterval(poll, EVERY);
    const vis = () => { if (!document.hidden) poll(); };
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; clearInterval(timer); document.removeEventListener('visibilitychange', vis); };
  }, [baby?.id, baby?.born]);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2.5 px-4 sm:inset-x-auto sm:right-5 sm:top-5 sm:items-end" role="status" aria-live="polite">
      {toasts.map(t => {
        const [verb, cls] = WORDS[t.status] || WORDS.maybe;
        return (
          <div key={t.key} className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[20px] border border-line bg-white p-3.5 shadow-[0_18px_40px_-16px_rgba(46,52,69,0.45)]">
            <button onClick={() => { setToasts(x => x.filter(y => y.key !== t.key)); nav(`/cumpleanos/${t.event_id}`); }} className="flex min-w-0 flex-1 items-start gap-3 text-left">
              <span className={`flex size-10 flex-none items-center justify-center rounded-2xl ${cls}`}><Icon name="gift" size={20} /></span>
              <span className="min-w-0">
                <span className="block text-[14px] font-bold leading-snug"><span className="break-words">{t.name}</span> {verb}</span>
                <span className="block truncate text-[13px] text-muted">{t.title}{t.status === 'yes' && t.party_size > 1 ? ` · ${t.party_size} personas` : ''}</span>
              </span>
            </button>
            <button onClick={() => setToasts(x => x.filter(y => y.key !== t.key))} aria-label="Cerrar aviso" className="-mr-1 -mt-1 flex size-9 flex-none items-center justify-center rounded-full text-muted hover:bg-sand"><span aria-hidden="true" className="text-lg leading-none">×</span></button>
          </div>
        );
      })}
    </div>
  );
}
