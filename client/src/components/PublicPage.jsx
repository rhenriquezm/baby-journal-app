import { useState } from 'react';
import { ageLong, ageLongAt, cm, fmtDayYear, kg } from '../lib/dates.js';
import { fmtHours } from '../lib/sleep.js';
import { Icon, IconBox, PhotoSlot } from './ui.jsx';
import { PersonAvatar } from './PersonAvatar.jsx';
import { LogoMark } from './Brand.jsx';

const REL = { madre: 'Mamá', padre: 'Papá', abuela_materna: 'Abuela materna', abuelo_materno: 'Abuelo materno', abuela_paterna: 'Abuela paterna', abuelo_paterno: 'Abuelo paterno', padrino: 'Padrino', madrina: 'Madrina', otro: 'Familiar' };
const ORDER = ['madre', 'padre', 'hermano', 'abuela_materna', 'abuelo_materno', 'abuela_paterna', 'abuelo_paterno', 'tio', 'padrino', 'madrina', 'otro'];
const relLabel = (p) => p.relation === 'hermano' ? (p.sex === 'f' ? 'Hermana' : 'Hermano') : p.relation === 'tio' ? (p.sex === 'f' ? 'Tía' : p.sex === 'm' ? 'Tío' : 'Tío/a') : REL[p.relation];
const Section = ({ title, children }) => <><h2 className="mb-2.5 mt-7 font-display text-xl font-semibold">{title}</h2>{children}</>;
const Stat = ({ label, value, wide }) => <div className={`rounded-2xl border border-line bg-white px-3.5 py-3 ${wide ? 'col-span-2 sm:col-span-1' : ''}`}><div className="text-xs font-semibold text-muted">{label}</div><div className="mt-0.5 text-lg font-semibold">{value}</div></div>;

// Vista de la página pública (la ve cualquiera con el enlace). Mockup 4.
export default function PublicPage({ baby, milestones, growth, extras = {}, slug, preview = false, photoUrl = () => null, relativePhotoUrl = () => null }) {
  const [big, setBig] = useState(null);
  const { message, birth, family, gallery, sleep, blog } = extras;
  const cover = baby.cover_photo_id ? photoUrl(baby.cover_photo_id, true) : null;
  return (
    <div className="min-h-full bg-cream font-sans text-ink">
      {cover
        ? <img src={cover} alt={`Foto de ${baby.name}`} className={`w-full object-cover ${preview ? 'h-52' : 'h-[300px] md:h-[380px]'}`} />
        : <PhotoSlot className={`w-full ${preview ? 'h-52' : 'h-[300px] md:h-[380px]'}`}>Foto de portada</PhotoSlot>}
      <div className="mx-auto max-w-3xl px-4">
        <div className="relative -mt-9 rounded-[28px] border border-line bg-white px-[18px] pb-4 pt-[18px] text-center shadow-[0_12px_30px_-16px_rgba(110,90,190,0.45)]">
          <div className="text-xs font-bold tracking-[0.06em] text-muted">LA HISTORIA DE</div>
          <h1 className="mt-1 font-display text-[34px] font-semibold leading-[1.1] md:text-5xl">{baby.name}</h1>
          <div className="mt-2 inline-block rounded-full bg-peach px-3 py-1 text-[13px] font-bold text-peach-ink">{ageLong(baby.birth_date)} de vida</div>
        </div>

        {message && <p className="mt-5 whitespace-pre-line rounded-2xl bg-lilac/60 px-5 py-4 text-center text-[15px] leading-relaxed text-lilac-ink">{message}</p>}

        {milestones.length > 0 && <>
          <h2 className="mb-2.5 mt-6 font-display text-xl font-semibold">Momentos favoritos</h2>
          <div className={`grid grid-cols-2 gap-3 ${preview ? '' : 'md:grid-cols-3'}`}>
            {milestones.map(m => (
              <div key={m.id} className="overflow-hidden rounded-2xl border border-line bg-white">
                {m.photo_id && photoUrl(m.photo_id)
                  ? <img src={photoUrl(m.photo_id)} alt={m.title} loading="lazy" className="h-[110px] w-full object-cover md:h-40" />
                  : <PhotoSlot tone="sand" className="h-[110px] text-xs md:h-40">Foto</PhotoSlot>}
                <div className="px-3 pb-3 pt-2.5"><div className="text-sm font-bold">{m.title}</div><div className="mt-0.5 text-xs text-muted">{ageLongAt(baby.birth_date, m.date)}</div></div>
              </div>
            ))}
          </div>
        </>}

        {birth && (
          <Section title="Cuando nació">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat wide label="Fecha" value={fmtDayYear(baby.birth_date)} />
              {birth.time && <Stat label="Hora" value={birth.time} />}
              {birth.weight_g && <Stat label="Peso" value={kg(birth.weight_g / 1000)} />}
              {birth.length_cm && <Stat label="Talla" value={cm(birth.length_cm)} />}
              {birth.head_cm && <Stat label="Cabeza" value={cm(birth.head_cm)} />}
              {birth.gestation_weeks && <Stat label="Gestación" value={`${birth.gestation_weeks} sem.`} />}
            </div>
          </Section>
        )}

        {family && family.length > 0 && (
          <Section title="Nuestra familia">
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {[...family].sort((a, b) => ORDER.indexOf(a.relation) - ORDER.indexOf(b.relation) || a.id - b.id).map(p => (
                <div key={p.id} className="flex flex-col items-center rounded-2xl border border-line bg-white px-2 pb-3 pt-3.5 text-center">
                  <PersonAvatar person={p} size={64} src={p.has_photo ? relativePhotoUrl(p) : null} />
                  <div className="mt-2 w-full break-words text-[13px] font-bold leading-tight">{p.name}</div>
                  <div className="mt-0.5 text-xs text-muted">{relLabel(p)}</div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {gallery && gallery.length > 0 && (
          <Section title="Álbum">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {gallery.map(g => photoUrl(g.id) && (
                <button key={g.id} onClick={() => setBig(g)} aria-label={`Ampliar foto: ${g.title}`} className="aspect-square overflow-hidden rounded-xl bg-sand">
                  <img src={photoUrl(g.id)} alt={g.title} loading="lazy" className="size-full object-cover" />
                </button>
              ))}
            </div>
          </Section>
        )}

        {blog && blog.items.length > 0 && (
          <Section title="Blog">
            <div className="grid gap-3 sm:grid-cols-2">
              {blog.items.map(p => {
                const inner = <>
                  {p.cover_id && photoUrl(p.cover_id) ? <img src={photoUrl(p.cover_id)} alt="" loading="lazy" className="h-36 w-full object-cover" /> : <div className="flex h-36 w-full items-center justify-center bg-lilac/60 text-lilac-ink"><Icon name="book" size={34} /></div>}
                  <div className="px-3.5 pb-3.5 pt-3"><div className="text-xs text-muted">{fmtDayYear(p.post_date)}</div><div className="mt-0.5 font-display text-lg font-medium leading-snug">{p.title}</div>{p.excerpt && <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">{p.excerpt}</p>}</div>
                </>;
                const cls = 'block overflow-hidden rounded-2xl border border-line bg-white';
                return preview || !slug ? <div key={p.id} className={cls}>{inner}</div> : <a key={p.id} href={`/b/${slug}/blog/${p.id}`} className={`${cls} hover:shadow-md`}>{inner}</a>;
              })}
            </div>
            {blog.total > blog.items.length && !preview && slug && <a href={`/b/${slug}/blog`} className="mt-3 inline-flex min-h-11 items-center font-bold text-brand underline">Ver las {blog.total} entradas</a>}
            {blog.total > blog.items.length && (preview || !slug) && <p className="mt-2 text-xs text-muted">Y {blog.total - blog.items.length} entradas más en la página del blog.</p>}
          </Section>
        )}

        {sleep && sleep.days > 0 && (
          <Section title="Su rutina de sueño">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Duerme al día" value={fmtHours(sleep.total_min)} />
              <Stat label="De noche" value={fmtHours(sleep.night_min)} />
              <Stat label="Siestas al día" value={String(sleep.naps_per_day).replace('.', ',')} />
              {sleep.nap_avg_min != null && <Stat label="Cada siesta" value={`${sleep.nap_avg_min} min`} />}
            </div>
            <p className="mt-2 text-xs text-muted">Promedio de los últimos {sleep.days} días con registro.</p>
          </Section>
        )}

        {growth !== null && growth !== undefined && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5">
            <IconBox name="chart" />
            <div className="flex-1">
              <div className="text-[15px] font-bold">Creciendo sano</div>
              <div className="text-[13px] text-muted">{growth.date ? [growth.weight_kg != null && kg(+growth.weight_kg), growth.height_cm != null && cm(+growth.height_cm), growth.head_cm != null && `cabeza ${cm(+growth.head_cm)}`].filter(Boolean).join(' · ') : 'Resumen de su crecimiento'}</div>
            </div>
          </div>
        )}

        {big && (
          <div role="dialog" aria-modal="true" aria-label="Foto ampliada" onClick={() => setBig(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-4">
            <img src={photoUrl(big.id, true)} alt={big.title} className="max-h-full max-w-full rounded-2xl object-contain" />
            <button aria-label="Cerrar" onClick={() => setBig(null)} className="absolute right-4 top-4 flex size-11 items-center justify-center rounded-full bg-white/90 text-ink"><Icon name="close" /></button>
          </div>
        )}

        <div className="flex flex-col items-center gap-2 pb-10 pt-8 text-center text-xs leading-normal text-muted"><LogoMark size={36} /><p>Solo se muestra lo que su familia eligió compartir.<br />Hecho con Diario de hitos</p></div>
      </div>
    </div>
  );
}
