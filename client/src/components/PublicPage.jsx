import { useState } from 'react';
import { ageLong, ageLongAt, cm, fmtDay, fmtDayYear, kg } from '../lib/dates.js';
import { fmtHours } from '../lib/sleep.js';
import { Icon } from './ui.jsx';
import { PersonAvatar } from './PersonAvatar.jsx';
import FamilyTree from './FamilyTree.jsx';
import { Doodles, LogoMark } from './Brand.jsx';
import { FramedImg } from './Framed.jsx';
import Lightbox from './Lightbox.jsx';
import { MilestoneCard, MilestoneDetail, tone } from './MilestoneCards.jsx';

const REL = { madre: 'Mamá', padre: 'Papá', abuela_materna: 'Abuela materna', abuelo_materno: 'Abuelo materno', abuela_paterna: 'Abuela paterna', abuelo_paterno: 'Abuelo paterno', padrino: 'Padrino', madrina: 'Madrina', otro: 'Familiar' };
const ORDER = ['madre', 'padre', 'hermano', 'abuela_materna', 'abuelo_materno', 'abuela_paterna', 'abuelo_paterno', 'tio', 'padrino', 'madrina', 'otro'];
const relLabel = (p) => p.relation === 'hermano' ? (p.sex === 'f' ? 'Hermana' : 'Hermano') : p.relation === 'tio' ? (p.sex === 'f' ? 'Tía' : p.sex === 'm' ? 'Tío' : 'Tío/a') : REL[p.relation];
const Section = ({ title, icon, t = 0, children }) => <><h2 className="mb-3 mt-9 flex items-center gap-2.5 font-display text-xl font-semibold"><span className={`flex size-8 flex-none items-center justify-center rounded-full ${tone(t).dot}`}><Icon name={icon} size={17} /></span>{title}</h2>{children}</>;
const Stat = ({ label, value, wide, t = 0 }) => <div className={`rounded-2xl px-3.5 py-3 ${tone(t).bg} ${wide ? 'col-span-2 sm:col-span-1' : ''}`}><div className={`text-xs font-bold ${tone(t).ink}`}>{label}</div><div className="mt-0.5 text-lg font-semibold text-ink">{value}</div></div>;

// Vista de la página pública (la ve cualquiera con el enlace). Mockup 4.
// Miniaturas visibles del álbum: 6 = 2 filas completas en la grilla de 3 columnas
const ALBUM_PREVIEW = 6;

export default function PublicPage({ baby, milestones, milestonesTotal, growth, extras = {}, slug, preview = false, photoUrl = () => null, relativePhotoUrl = () => null }) {
  const [view, setView] = useState(null); // álbum abierto: { items, index }
  const [ms, setMs] = useState(null); // hito abierto
  const { message, birth, family, gallery, sleep, blog } = extras;
  const TREE = ['madre', 'padre', 'abuela_materna', 'abuelo_materno', 'abuela_paterna', 'abuelo_paterno'];
  const others = (family || []).filter(p => !TREE.includes(p.relation)).sort((a, b) => ORDER.indexOf(a.relation) - ORDER.indexOf(b.relation) || a.id - b.id);
  const shown = (gallery || []).filter(g => photoUrl(g.id));
  const total = milestonesTotal ?? milestones.length;
  const cover = baby.cover_photo_id ? photoUrl(baby.cover_photo_id, true) : null;
  return (
    <div className="relative min-h-full overflow-x-clip bg-cream bg-[radial-gradient(520px_360px_at_0%_28%,#FFE6EF99_0%,transparent_70%),radial-gradient(480px_340px_at_100%_52%,#E1F0FF99_0%,transparent_70%),radial-gradient(520px_380px_at_0%_80%,#E5F7EC99_0%,transparent_70%),radial-gradient(520px_380px_at_100%_100%,#FFF1C999_0%,transparent_70%)] font-sans text-ink">
      <Doodles className={`absolute right-4 top-4 z-10 h-24 w-32 ${preview ? 'scale-75' : 'md:right-[max(1rem,calc(50%-23rem))] md:top-8'}`} />
      {cover
        ? <FramedImg src={cover} frame={baby.cover_frame} alt={`Foto de ${baby.name}`} className={`w-full ${preview ? 'h-52' : 'h-[300px] md:h-[380px]'}`} />
        : <div className={`relative w-full overflow-hidden bg-gradient-to-br from-pink via-lilac to-mist ${preview ? 'h-44' : 'h-[240px] md:h-[300px]'}`}></div>}
      <div className="relative mx-auto max-w-3xl px-4">
        <div className="relative -mt-9 rounded-[28px] border border-line bg-white px-[18px] pb-4 pt-[18px] text-center shadow-[0_12px_30px_-16px_rgba(110,90,190,0.45)]">
          <div className="text-xs font-bold tracking-[0.06em] text-muted">LA HISTORIA DE</div>
          <h1 className="mt-1 font-display text-[34px] font-semibold leading-[1.1] md:text-5xl">{baby.name}</h1>
          <div className="mt-2 inline-block rounded-full bg-peach px-3 py-1 text-[13px] font-bold text-peach-ink">{ageLong(baby.birth_date)} de vida</div>
        </div>

        {message && <p className="mt-5 whitespace-pre-line rounded-2xl bg-lilac/60 px-5 py-4 text-center text-[15px] leading-relaxed text-lilac-ink">{message}</p>}

        {milestones.length > 0 && <>
          <h2 className="mb-3 mt-8 flex items-center gap-2.5 font-display text-xl font-semibold"><span className="flex size-8 flex-none items-center justify-center rounded-full bg-butter text-butter-ink"><Icon name="star" size={17} /></span>Momentos favoritos</h2>
          <div className={`grid grid-cols-2 gap-3 ${preview ? '' : 'md:grid-cols-3'}`}>
            {milestones.map((m, i) => <MilestoneCard key={m.id} m={m} baby={baby} tone={tone(i + 3)} photoUrl={photoUrl} onOpen={setMs} />)}
          </div>
          {total > milestones.length && (preview || !slug
            ? <p className="mt-2 text-xs text-muted">Y {total - milestones.length} momentos más en la página de momentos.</p>
            : <a href={`/b/${encodeURIComponent(slug)}/momentos`} className="mt-3 inline-flex min-h-11 items-center font-bold text-brand underline">Ver los {total} momentos</a>)}
        </>}

        {birth && (
          <Section title="Cuando nació" icon="heart" t={4}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat t={0} wide label="Fecha" value={fmtDayYear(baby.birth_date)} />
              {birth.time && <Stat t={1} label="Hora" value={birth.time} />}
              {birth.weight_g && <Stat t={2} label="Peso" value={kg(birth.weight_g / 1000)} />}
              {birth.length_cm && <Stat t={3} label="Talla" value={cm(birth.length_cm)} />}
              {birth.head_cm && <Stat t={4} label="Cabeza" value={cm(birth.head_cm)} />}
              {birth.gestation_weeks && <Stat t={5} label="Gestación" value={`${birth.gestation_weeks} sem.`} />}
            </div>
          </Section>
        )}

        {family && family.length > 0 && (
          <Section title="Nuestra familia" icon="user" t={2}>
            <div className="rounded-[22px] border border-line bg-white/70 p-3 sm:p-5">
              <FamilyTree relatives={family} babyName={baby.name} readOnly photoUrl={relativePhotoUrl} />
            </div>
            {family.filter(p => TREE.includes(p.relation)).length > 3 && <p className="mt-1.5 text-center text-xs text-muted sm:hidden">Desliza el árbol para verlo completo</p>}
            {others.length > 0 && <>
              <div className="mb-2 mt-5 text-xs font-bold uppercase tracking-wide text-muted">También en la familia</div>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {others.map(p => (
                  <div key={p.id} className="flex flex-col items-center rounded-2xl border border-line bg-white px-2 pb-3 pt-3.5 text-center">
                    <PersonAvatar person={p} size={56} src={p.has_photo ? relativePhotoUrl(p) : null} />
                    <div className="mt-2 w-full break-words text-[13px] font-bold leading-tight">{p.name}</div>
                    <div className="mt-0.5 text-xs font-semibold text-muted">{relLabel(p)}</div>
                  </div>
                ))}
              </div>
            </>}
          </Section>
        )}

        {gallery && gallery.length > 0 && (
          <Section title="Álbum" icon="image" t={1}>
            <div className="grid grid-cols-3 gap-2">
              {shown.slice(0, ALBUM_PREVIEW).map((g, i) => {
                const rest = shown.length - ALBUM_PREVIEW;
                const more = rest > 0 && i === ALBUM_PREVIEW - 1;
                return (
                  <button key={g.id} type="button" onClick={() => setView({ items: shown, index: i })}
                    aria-label={more ? `Ver las ${shown.length} fotos del álbum` : `Ver foto ${i + 1} de ${shown.length}: ${g.title}`}
                    className="relative aspect-square overflow-hidden rounded-xl bg-sand">
                    <img src={photoUrl(g.id)} alt={more ? '' : g.title} loading="lazy" className="size-full object-cover" />
                    {more && <span className="absolute inset-0 flex flex-col items-center justify-center bg-ink/60 text-white"><span className="text-2xl font-extrabold">+{rest}</span><span className="text-xs font-bold">Ver álbum</span></span>}
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {blog && blog.items.length > 0 && (
          <Section title="Blog" icon="book" t={5}>
            <div className="grid gap-3 sm:grid-cols-2">
              {blog.items.map((p, i) => {
                const inner = <>
                  {p.cover_id && photoUrl(p.cover_id) ? <FramedImg src={photoUrl(p.cover_id)} frame={p.cover_frame} loading="lazy" className="h-36 w-full" /> : <div className={`flex h-36 w-full items-center justify-center bg-lilac/60 text-lilac-ink`}><Icon name="book" size={34} /></div>}
                  <div className="px-3.5 pb-3.5 pt-3"><div className={`text-xs font-semibold ${tone(i + 5).ink}`}>{fmtDayYear(p.post_date)}</div><div className="mt-0.5 font-display text-lg font-medium leading-snug">{p.title}</div>{p.excerpt && <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">{p.excerpt}</p>}</div>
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
          <Section title="Su rutina de sueño" icon="moon" t={5}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat t={5} label="Duerme al día" value={fmtHours(sleep.total_min)} />
              <Stat t={1} label="De noche" value={fmtHours(sleep.night_min)} />
              <Stat t={3} label="Siestas al día" value={String(sleep.naps_per_day).replace('.', ',')} />
              {sleep.nap_avg_min != null && <Stat t={0} label="Cada siesta" value={`${sleep.nap_avg_min} min`} />}
            </div>
            <p className="mt-2 text-xs text-muted">Promedio de los últimos {sleep.days} días con registro.</p>
          </Section>
        )}

        {growth && growth.date && (
          <Section title="Último control" icon="chart" t={3}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {growth.weight_kg != null && <Stat t={2} label="Peso" value={kg(+growth.weight_kg)} />}
              {growth.height_cm != null && <Stat t={1} label="Talla" value={cm(+growth.height_cm)} />}
              {growth.head_cm != null && <Stat t={4} label="Cabeza" value={cm(+growth.head_cm)} />}
            </div>
            <p className="mt-2 text-xs text-muted">Medido el {fmtDayYear(growth.date)}, a los {ageLongAt(baby.birth_date, growth.date)}.</p>
          </Section>
        )}

        {ms && <MilestoneDetail m={ms} baby={baby} photoUrl={photoUrl} onClose={() => setMs(null)} onPhotos={setView} />}

        {view && <Lightbox items={view.items} index={view.index} onIndex={(i) => setView(v => ({ ...v, index: i }))} onClose={() => setView(null)} src={(id) => photoUrl(id, true)} />}

        <div className="flex flex-col items-center gap-2 pb-10 pt-8 text-center text-xs leading-normal text-muted"><LogoMark size={36} /><p>Solo se muestra lo que su familia eligió compartir.<br />Hecho con Diario de mi bebé</p></div>
      </div>
    </div>
  );
}
