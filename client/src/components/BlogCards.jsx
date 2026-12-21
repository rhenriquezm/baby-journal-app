import { Link } from 'react-router-dom';
import { fmtDayYear } from '../lib/dates.js';
import { Icon, Pill } from './ui.jsx';
import { FramedImg } from './Framed.jsx';
import { LikeCount } from './LikeButton.jsx';

// Tarjeta de una entrada pública (portada y página del blog): portada, fecha, título, extracto y etiquetas.
// Sin `to` (vista previa) se muestra sin enlace. `compact` la hace más baja para la portada;
// `featured` la muestra grande (imagen y texto lado a lado desde sm) para destacar la entrada más reciente.
export function PostCard({ p, to, photoUrl, compact = false, featured = false, ink = 'text-muted' }) {
  const h = featured ? 'h-52 sm:h-full sm:min-h-[260px]' : compact ? 'h-36' : 'h-44';
  const hasCover = p.cover_id && photoUrl(p.cover_id);
  const body = <>
    <div className={`overflow-hidden bg-sand ${featured ? 'sm:w-[55%] sm:flex-none' : ''}`}>
      {hasCover
        ? <FramedImg src={photoUrl(p.cover_id)} frame={p.cover_frame} loading="lazy" className={`${h} w-full transition-transform duration-300 group-hover:scale-[1.03]`} />
        : <div className={`flex ${h} w-full items-center justify-center bg-lilac/60 text-lilac-ink`}><Icon name="book" size={featured ? 48 : compact ? 34 : 40} /></div>}
    </div>
    <div className={`flex flex-1 flex-col px-4 pb-4 pt-3 ${featured ? 'sm:justify-center sm:px-6 sm:py-6' : ''}`}>
      {featured && <span className="mb-1.5 inline-flex w-fit items-center gap-1 rounded-full bg-butter px-2.5 py-[3px] text-xs font-bold text-butter-ink"><Icon name="star" size={13} />Lo más reciente</span>}
      <div className={`text-[13px] font-semibold ${ink}`}>{fmtDayYear(p.post_date)}</div>
      <h3 className={`mt-0.5 line-clamp-2 break-words font-display font-medium leading-snug ${featured ? 'text-2xl md:text-[28px]' : compact ? 'text-lg' : 'text-xl'}`}>{p.title}</h3>
      {p.excerpt && <p className={`mt-1.5 break-words leading-relaxed text-muted ${featured ? 'line-clamp-3 text-[15px]' : 'line-clamp-2 text-[14px]'}`}>{p.excerpt}</p>}
      {p.tags?.length > 0 && <div className="mt-auto flex flex-wrap gap-1.5 pt-2.5">{p.tags.slice(0, featured ? 3 : 2).map(t => <Pill key={t} tone="lilac">{t}</Pill>)}</div>}
      {to && <div className="mt-3 flex items-center justify-between gap-2"><span className="inline-flex items-center gap-1 text-sm font-bold text-brand">Leer entrada<Icon name="chevron" size={16} className="transition-transform group-hover:translate-x-0.5" /></span><LikeCount id={p.id} n={p.likes} /></div>}
    </div>
  </>;
  const cls = `group flex h-full overflow-hidden rounded-[22px] border border-line bg-white ${featured ? 'flex-col sm:flex-row' : 'flex-col'}`;
  return to
    ? <Link to={to} className={`${cls} shadow-sm transition-shadow hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand`}>{body}</Link>
    : <div className={cls}>{body}</div>;
}
