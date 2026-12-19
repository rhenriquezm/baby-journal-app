import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { fmtDay, today } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { KIND } from '../components/Notifications.jsx';
import { Card, H2, Icon, PageHeader } from '../components/ui.jsx';

const dayLabel = (d) => {
  const t = today(), y = new Date(Date.now() - 864e5), ys = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  return d === t ? 'Hoy' : d === ys ? 'Ayer' : fmtDay(d);
};

export default function Notificaciones() {
  const { baby } = useApp();
  const nav = useNavigate();
  const [items, setItems] = useState(null);

  useEffect(() => {
    if (!baby) return;
    let dead = false;
    const load = () => api(`/babies/${baby.id}/notifications`).then(r => {
      if (dead) return;
      setItems(r.items);
      if (r.unread) api(`/babies/${baby.id}/notifications/read`, 'POST', {}).then(() => window.dispatchEvent(new CustomEvent('notif-read'))).catch(() => {});
    }).catch(() => !dead && setItems([]));
    load();
    window.addEventListener('rsvp-update', load);
    return () => { dead = true; window.removeEventListener('rsvp-update', load); };
  }, [baby?.id]);

  if (!baby) return null;
  const groups = [];
  for (const i of items || []) {
    const d = i.created_at.slice(0, 10);
    if (!groups.length || groups[groups.length - 1].d !== d) groups.push({ d, list: [] });
    groups[groups.length - 1].list.push(i);
  }
  return (
    <div>
      <PageHeader title="Notificaciones" subtitle={`Lo que ha pasado en el diario de ${baby.name}`} />
      {items === null ? <div className="py-16 text-center text-muted">Cargando…</div> : items.length === 0 ? (
        <Card className="p-8 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-sand text-brand"><Icon name="bell" size={28} /></div>
          <H2>Aún no hay notificaciones</H2>
          <p className="mx-auto mt-2 max-w-sm text-muted">Aquí quedará el historial: respuestas a las invitaciones, avisos de controles enviados por correo y más.</p>
        </Card>
      ) : groups.map(g => (
        <section key={g.d} className="mb-6">
          <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wide text-muted">{dayLabel(g.d)}</h2>
          <div className="space-y-2.5">
            {g.list.map(n => {
              const [icon, cls] = KIND[n.kind] || KIND.reminder;
              return (
                <button key={n.id} onClick={() => n.link && nav(n.link)} disabled={!n.link}
                  className={`flex w-full items-start gap-3.5 rounded-[20px] border p-3.5 text-left ${n.unread ? 'border-brand/30 bg-white shadow-[0_8px_22px_-16px_rgba(90,103,216,0.7)]' : 'border-line bg-white/70'} ${n.link ? 'hover:bg-sand/50' : ''}`}>
                  <span className={`flex size-11 flex-none items-center justify-center rounded-2xl ${cls}`}><Icon name={icon} size={22} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2"><span className="break-words text-[15px] font-bold leading-snug">{n.title}</span>{n.unread && <span className="mt-1.5 size-2.5 flex-none rounded-full bg-brand" aria-label="Nueva" />}</span>
                    {n.body && <span className="mt-0.5 block break-words text-[13.5px] leading-snug text-muted">{n.body}</span>}
                    <span className="mt-1 block text-[12px] text-muted">{n.created_at.slice(11, 16)} h</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
