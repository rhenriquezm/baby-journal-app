import { Link } from 'react-router-dom';
import { fmtDayYear } from '../lib/dates.js';
import { Icon, Pill } from './ui.jsx';
import { FramedImg } from './Framed.jsx';

// Tarjeta de una entrada pública (portada y página del blog): portada, fecha, título, extracto y etiquetas.
// Sin `to` (vista previa) se muestra sin enlace. `compact` la hace más baja para la portada.
export function PostCard({ p, to, photoUrl, compact = false, ink = 'text-muted' }) {
  const h = compact ? 'h-36' : 'h-44';
  const body = <>
    {p.cover_id && photoUrl(p.cover_id)
      ? <FramedImg src={photoUrl(p.cover_id)} frame={p.cover_frame} loading="lazy" className={`${h} w-full`} />
      : <div className={`flex ${h} w-full items-center justify-center bg-lilac/60 text-lilac-ink`}><Icon name="book" size={compact ? 34 : 40} /></div>}
    <div className="flex flex-1 flex-col px-4 pb-4 pt-3">
      <div className={`text-[13px] font-semibold ${ink}`}>{fmtDayYear(p.post_date)}</div>
      <h3 className={`mt-0.5 font-display font-medium leading-snug ${compact ? 'text-lg' : 'text-xl'}`}>{p.title}</h3>
      {p.excerpt && <p className={`mt-1.5 text-[14px] leading-relaxed text-muted ${compact ? 'line-clamp-2' : 'line-clamp-3'}`}>{p.excerpt}</p>}
      {p.tags?.length > 0 && <div className="mt-auto flex flex-wrap gap-1.5 pt-2.5">{p.tags.slice(0, 2).map(t => <Pill key={t} tone="lilac">{t}</Pill>)}</div>}
    </div>
  </>;
  const cls = 'flex h-full flex-col overflow-hidden rounded-[22px] border border-line bg-white';
  return to ? <Link to={to} className={`${cls} hover:shadow-md`}>{body}</Link> : <div className={cls}>{body}</div>;
}
