import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { cap, mes, parse } from '../lib/dates.js';
import { Icon } from '../components/ui.jsx';
import { LogoMark } from '../components/Brand.jsx';
import Lightbox from '../components/Lightbox.jsx';
import { MilestoneCard, MilestoneDetail, edadEn, tone } from '../components/MilestoneCards.jsx';

// Página propia de momentos (/b/:slug/momentos): todos los hitos públicos, agrupados por mes (del más reciente al más antiguo)
export default function PublicMilestones() {
  const { slug } = useParams();
  const [d, setD] = useState(null);
  const [missing, setMissing] = useState(false);
  const [ms, setMs] = useState(null);
  const [view, setView] = useState(null);
  const photo = (id, full) => `/api/public/${encodeURIComponent(slug)}/photo/${id}${full ? '?full=1' : ''}`;

  useEffect(() => {
    document.title = 'Momentos · Diario de mi bebé';
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex,nofollow'; document.head.appendChild(m);
    setD(null); setMissing(false);
    api(`/public/${encodeURIComponent(slug)}/milestones`).then(setD).catch(() => setMissing(true));
    return () => m.remove();
  }, [slug]);

  const groups = useMemo(() => {
    const out = [];
    for (const m of d?.milestones || []) {
      const key = m.date.slice(0, 7), last = out[out.length - 1];
      if (last && last.key === key) last.items.push(m); else out.push({ key, items: [m] });
    }
    return out;
  }, [d]);

  if (missing) return <div className="flex min-h-screen items-center justify-center p-6 text-center"><div><h1 className="font-display text-3xl font-semibold">Esta página no está disponible</h1><Link to={`/b/${slug}`} className="mt-3 inline-block font-bold text-brand">Volver</Link></div></div>;
  if (!d) return null;
  const back = `/b/${encodeURIComponent(slug)}`;
  let idx = 0;
  return (
    <div className="min-h-screen bg-cream font-sans text-ink"><div className="mx-auto max-w-4xl px-4 pt-5">
      <Link to={back} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand"><Icon name="back" size={18} />La historia de {d.baby.name}</Link>
      <h1 className="font-display text-[34px] font-medium leading-tight md:text-5xl">Momentos</h1>
      <p className="mt-1 text-sm text-muted">{d.milestones.length} {d.milestones.length === 1 ? 'momento' : 'momentos'} de {d.baby.name}</p>
      {groups.length === 0 ? <div className="mt-6 rounded-[22px] border border-line bg-white px-6 py-10 text-center"><span className="mx-auto flex size-12 items-center justify-center rounded-full bg-butter text-butter-ink"><Icon name="star" size={24} /></span><p className="mt-3 font-display text-lg font-semibold">Aún no hay momentos compartidos</p><p className="mt-1 text-sm text-muted">Cuando su familia comparta uno, aparecerá aquí.</p></div> : groups.map((g, gi) => {
        const first = parse(g.items[0].date);
        return (
          <details key={g.key} open={gi < 3} className="group mt-6">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl [&::-webkit-details-marker]:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <span className={`flex size-8 flex-none items-center justify-center rounded-full ${tone(gi + 3).dot}`}><Icon name="chevron" size={16} className="transition-transform group-open:rotate-90" /></span>
              <span className="min-w-0"><span className="block font-display text-xl font-semibold leading-tight">{cap(mes(g.items[0].date))} {first.getFullYear()}</span>
              <span className="block text-xs font-semibold text-muted">{edadEn(d.baby.birth_date, g.items[0].date)} · {g.items.length} {g.items.length === 1 ? 'momento' : 'momentos'}</span></span>
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
              {g.items.map(m => <MilestoneCard key={m.id} m={m} baby={d.baby} tone={tone(idx++ + 3)} photoUrl={photo} onOpen={setMs} />)}
            </div>
          </details>
        );
      })}
      {ms && <MilestoneDetail m={ms} baby={d.baby} photoUrl={photo} onClose={() => setMs(null)} onPhotos={setView} />}
      {view && <Lightbox items={view.items} index={view.index} onIndex={(i) => setView(v => ({ ...v, index: i }))} onClose={() => setView(null)} src={(id) => photo(id, true)} />}
      <div className="flex flex-col items-center gap-2 pb-10 pt-10 text-center text-xs text-muted"><LogoMark size={36} /><p>Solo se muestra lo que su familia eligió compartir.<br />Hecho con Diario de mi bebé</p></div>
    </div></div>
  );
}
