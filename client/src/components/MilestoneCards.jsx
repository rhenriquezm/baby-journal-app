import { ageLongAt, fmtDay, fmtDayYear } from '../lib/dates.js';
import { Icon, Modal } from './ui.jsx';

// Estilo sobrio: tarjetas con borde suave; el color queda solo en detalles pequeños
export const TONES = [
  { bg: 'border border-line bg-peach/30', ink: 'text-peach-ink', dot: 'bg-peach text-peach-ink' },
  { bg: 'border border-line bg-mist/40', ink: 'text-mist-ink', dot: 'bg-mist text-mist-ink' },
  { bg: 'border border-line bg-mint/40', ink: 'text-mint-ink', dot: 'bg-mint text-mint-ink' },
  { bg: 'border border-line bg-butter/45', ink: 'text-butter-ink', dot: 'bg-butter text-butter-ink' },
  { bg: 'border border-line bg-pink/35', ink: 'text-pink-ink', dot: 'bg-pink text-pink-ink' },
  { bg: 'border border-line bg-lilac/45', ink: 'text-lilac-ink', dot: 'bg-lilac text-lilac-ink' },
];
export const tone = (i = 0) => TONES[i % TONES.length];

// Tarjeta de un hito público: extracto y, si hay más que mostrar, se abre el detalle con un clic
export function MilestoneCard({ m, baby, tone: T, photoUrl, onOpen }) {
  const n = m.photos?.length || (m.photo_id ? 1 : 0);
  const hasPhoto = !!(m.photo_id && photoUrl(m.photo_id));
  const more = hasPhoto || n > 0 || (m.note || '').length > 90 || (m.note || '').includes('\n');
  const body = <>
    <span className="relative block w-full">
      {hasPhoto
        ? <img src={photoUrl(m.photo_id)} alt="" loading="lazy" className="h-[110px] w-full object-cover md:h-40" />
        : <span className={`flex h-[110px] w-full items-center justify-center bg-white/60 md:h-40 ${T.ink}`}><Icon name="star" size={26} /></span>}
      {n > 1 && <span className="absolute bottom-1.5 right-1.5 rounded-full bg-ink/70 px-2 py-0.5 text-xs font-bold text-white">{n} fotos</span>}
    </span>
    <span className="block px-3 pb-3 pt-2.5">
      <span className="block text-sm font-bold leading-snug">{m.title}</span>
      <span className={`mt-0.5 block text-xs font-semibold ${T.ink}`}>{fmtDay(m.date)} · {ageLongAt(baby.birth_date, m.date)}</span>
      {m.note && <span className="mt-1.5 line-clamp-3 text-[13px] leading-snug text-ink/80">{m.note}</span>}
      {more && <span className={`mt-1.5 block text-xs font-bold ${T.ink}`}>Ver detalle</span>}
    </span>
  </>;
  const cls = `flex h-full flex-col overflow-hidden rounded-2xl ${T.bg} text-left`;
  return more
    ? <button type="button" onClick={() => onOpen(m)} aria-label={`Ver detalle de ${m.title}`} className={`${cls} transition-shadow hover:shadow-md`}>{body}</button>
    : <div className={cls}>{body}</div>;
}

// Detalle de un hito (ventana): nota completa y fotos, que se amplían en el visor
export function MilestoneDetail({ m, baby, photoUrl, onClose, onPhotos }) {
  const ids = (m.photos || []).filter(id => photoUrl(id));
  return (
    <Modal title={m.title} onClose={onClose}>
      <div className="-mt-3 mb-4 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-muted">{fmtDayYear(m.date)} · {ageLongAt(baby.birth_date, m.date)}</span>{m.category && <span className="rounded-full bg-lilac px-2.5 py-0.5 text-xs font-bold text-lilac-ink">{m.category}</span>}</div>
      {m.note && <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-ink/85">{m.note}</p>}
      {ids.length > 0 && (
        <div className={`mt-4 grid gap-2 ${ids.length === 1 ? '' : 'grid-cols-2'}`}>
          {ids.map((id, i) => <button key={id} type="button" onClick={() => onPhotos({ items: ids.map(x => ({ id: x, title: m.title })), index: i })} aria-label={`Ampliar foto de ${m.title}`} className="overflow-hidden rounded-2xl bg-sand"><img src={photoUrl(id)} alt="" loading="lazy" className={`w-full object-cover ${ids.length === 1 ? 'max-h-[360px]' : 'aspect-square'}`} /></button>)}
        </div>
      )}
    </Modal>
  );
}
