import { ageLong, ageLongAt, cm, kg } from '../lib/dates.js';
import { Icon, IconBox, PhotoSlot } from './ui.jsx';
import { LogoMark } from './Brand.jsx';

// Vista de la página pública (la ve cualquiera con el enlace). Mockup 4.
export default function PublicPage({ baby, milestones, growth, preview = false, photoUrl = () => null }) {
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

        {growth !== null && growth !== undefined && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5">
            <IconBox name="chart" />
            <div className="flex-1">
              <div className="text-[15px] font-bold">Creciendo sano</div>
              <div className="text-[13px] text-muted">{growth.date ? [growth.weight_kg != null && kg(+growth.weight_kg), growth.height_cm != null && cm(+growth.height_cm), growth.head_cm != null && `cabeza ${cm(+growth.head_cm)}`].filter(Boolean).join(' · ') : 'Resumen de su crecimiento'}</div>
            </div>
          </div>
        )}

        <div className="flex flex-col items-center gap-2 pb-10 pt-8 text-center text-xs leading-normal text-muted"><LogoMark size={36} /><p>Solo se muestra lo que su familia eligió compartir.<br />Hecho con Diario de hitos</p></div>
      </div>
    </div>
  );
}
