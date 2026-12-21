import { ageParts, fmtDay, fmtDayYear } from '../lib/dates.js';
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

// Edad del bebé en la fecha del hito, en palabras: "Recién nacido" · "3 semanas" · "4 meses"
export function edadEn(birth, at) {
  const { months, days } = ageParts(birth, at);
  if (months > 0) return months === 1 ? '1 mes' : `${months} meses`;
  const w = Math.floor(days / 7);
  if (days === 0) return 'Recién nacido';
  return w ? (w === 1 ? '1 semana' : `${w} semanas`) : (days === 1 ? '1 día' : `${days} días`);
}

// Extracto corto en una sola línea de texto (sin saltos) y con tope de caracteres; el texto completo está en el detalle
const resumen = (t, max) => { const s = String(t).replace(/\s+/g, ' ').trim(); return s.length > max ? s.slice(0, max).trimEnd() + '…' : s; };

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

// Tarjeta de un hito público: foto de portada con la edad del bebé, título, fecha y extracto corto (2-3 líneas).
// Si hay más que mostrar se abre el detalle con un clic. `featured` la muestra grande (foto y texto lado a lado desde sm).
export function MilestoneCard({ m, baby, tone: T, photoUrl, onOpen, featured = false }) {
  const n = m.photos?.length || (m.photo_id ? 1 : 0);
  const hasPhoto = !!(m.photo_id && photoUrl(m.photo_id));
  const more = hasPhoto || n > 0 || (m.note || '').length > 60 || (m.note || '').includes('\n');
  const h = featured ? 'aspect-[4/3] sm:aspect-auto sm:h-full sm:min-h-[240px]' : 'aspect-[4/3]';
  const body = <>
    <span className={`relative block w-full overflow-hidden bg-sand ${featured ? 'sm:w-1/2 sm:flex-none' : ''}`}>
      {hasPhoto
        ? <img src={photoUrl(m.photo_id)} alt="" loading="lazy" className={`${h} w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]`} />
        : <span className={`flex ${h} w-full items-center justify-center bg-gradient-to-br from-white/80 to-white/30 ${T.ink}`}><Icon name="star" size={featured ? 44 : 30} /></span>}
      <span className={`absolute left-2 top-2 rounded-full px-2.5 py-[3px] text-xs font-bold shadow-sm ${T.dot}`}>{edadEn(baby.birth_date, m.date)}</span>
      {n > 1 && <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-ink/70 px-2 py-0.5 text-xs font-bold text-white"><Icon name="image" size={13} />{n}</span>}
    </span>
    <span className={`flex flex-1 flex-col px-3.5 pb-3.5 pt-3 ${featured ? 'sm:justify-center sm:px-6 sm:py-6' : ''}`}>
      {featured && <span className="mb-1.5 inline-flex w-fit items-center gap-1 rounded-full bg-butter px-2.5 py-[3px] text-xs font-bold text-butter-ink"><Icon name="star" size={13} />Lo más reciente</span>}
      <span className={`block text-xs font-semibold ${T.ink}`}>{fmtDayYear(m.date)}</span>
      <span className={`mt-0.5 line-clamp-2 break-words font-display font-medium leading-snug ${featured ? 'text-2xl' : 'text-[17px]'}`}>{m.title}</span>
      {m.note && <span className={`mt-1.5 break-words leading-snug text-ink/75 ${featured ? 'line-clamp-3 text-[15px]' : 'line-clamp-2 text-[13px]'}`}>{resumen(m.note, featured ? 160 : 100)}</span>}
      {more && <span className={`mt-auto inline-flex items-center gap-0.5 pt-2.5 text-xs font-bold ${T.ink}`}>Ver momento<Icon name="chevron" size={14} className="transition-transform group-hover:translate-x-0.5" /></span>}
    </span>
  </>;
  const cls = `group flex h-full overflow-hidden rounded-[22px] border border-line bg-white text-left ${featured ? 'flex-col sm:flex-row' : 'flex-col'}`;
  return more
    ? <button type="button" onClick={() => onOpen(m)} aria-label={`Ver detalle de ${m.title}`} className={`${cls} shadow-sm transition-shadow hover:shadow-md ${FOCUS}`}>{body}</button>
    : <div className={cls}>{body}</div>;
}

// Detalle de un hito (ventana): foto principal, edad y fecha, nota completa y galería que se amplía en el visor
export function MilestoneDetail({ m, baby, photoUrl, onClose, onPhotos }) {
  const ids = (m.photos || []).filter(id => photoUrl(id));
  const open = (i) => onPhotos({ items: ids.map(x => ({ id: x, title: m.title })), index: i });
  const [hero, ...rest] = ids;
  return (
    <Modal title={m.title} onClose={onClose}>
      <div className="-mt-3 mb-4 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-peach px-2.5 py-0.5 text-xs font-bold text-peach-ink">{edadEn(baby.birth_date, m.date)}</span>
        <span className="text-xs font-semibold text-muted">{fmtDayYear(m.date)}</span>
        {m.category && <span className="rounded-full bg-lilac px-2.5 py-0.5 text-xs font-bold text-lilac-ink">{m.category}</span>}
      </div>
      {hero && <button type="button" onClick={() => open(0)} aria-label={`Ampliar foto de ${m.title}`} className={`mb-4 block w-full overflow-hidden rounded-2xl bg-sand ${FOCUS}`}><img src={photoUrl(hero)} alt="" className="max-h-[340px] w-full object-cover" /></button>}
      {m.note
        ? <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-ink/85">{m.note}</p>
        : !hero && <p className="text-sm text-muted">Un momento para recordar.</p>}
      {rest.length > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-2">
          {rest.map((id, i) => <button key={id} type="button" onClick={() => open(i + 1)} aria-label={`Ampliar foto ${i + 2} de ${m.title}`} className={`overflow-hidden rounded-xl bg-sand ${FOCUS}`}><img src={photoUrl(id)} alt="" loading="lazy" className="aspect-square w-full object-cover" /></button>)}
        </div>
      )}
    </Modal>
  );
}
