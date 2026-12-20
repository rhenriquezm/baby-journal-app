import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { ageLongAt, fmtDayYear, fmtLong } from '../lib/dates.js';
import Markdown, { photoIdsIn } from '../components/Markdown.jsx';
import { Icon, Pill } from '../components/ui.jsx';
import { LogoMark } from '../components/Brand.jsx';
import { FramedImg } from '../components/Framed.jsx';

// Blog público: lista de entradas (/b/:slug/blog) o una entrada (/b/:slug/blog/:id)
export default function PublicBlog() {
  const { slug, id } = useParams();
  const [d, setD] = useState(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const photo = (pid, full) => `/api/public/${encodeURIComponent(slug)}/photo/${pid}${full ? '?full=1' : ''}`;

  useEffect(() => {
    document.title = 'Diario de un bebé';
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex,nofollow'; document.head.appendChild(m);
    setD(null); setMissing(false);
    api(`/public/${encodeURIComponent(slug)}/blog${id ? '/' + id : ''}`).then(setD).catch(() => setMissing(true));
    return () => m.remove();
  }, [slug, id]);
  const more = async () => {
    setBusy(true);
    try { const n = await api(`/public/${encodeURIComponent(slug)}/blog?page=${d.page + 1}`); setD({ ...n, items: [...d.items, ...n.items] }); } catch { /* sin más páginas */ }
    setBusy(false);
  };

  if (missing) return <div className="flex min-h-screen items-center justify-center p-6 text-center"><div><h1 className="font-display text-3xl font-semibold">Esta página no está disponible</h1><Link to={`/b/${slug}`} className="mt-3 inline-block font-bold text-brand">Volver</Link></div></div>;
  // Al cambiar entre la lista y una entrada, `d` aún trae los datos de la pantalla anterior hasta que llega la nueva respuesta
  if (!d || (id ? !d.post : !d.items)) return null;
  const back = `/b/${encodeURIComponent(slug)}`;
  const foot = <div className="flex flex-col items-center gap-2 pb-10 pt-10 text-center text-xs text-muted"><LogoMark size={36} /><p>Solo se muestra lo que su familia eligió compartir.<br />Hecho con Diario de un bebé</p></div>;

  if (id) {
    const p = d.post, inText = new Set(photoIdsIn(p.body)), rest = p.photos.filter(x => !inText.has(x) && x !== p.cover_id);
    return (
      <div className="min-h-screen bg-cream font-sans text-ink"><article className="mx-auto max-w-3xl px-4 pt-5">
        <Link to={`${back}/blog`} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand"><Icon name="back" size={18} />Blog de {d.baby.name}</Link>
        {p.cover_id && <FramedImg src={photo(p.cover_id, true)} frame={p.cover_frame} className="mb-6 aspect-[16/9] w-full rounded-[28px] bg-sand sm:aspect-[2/1]" />}
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted"><span>{fmtLong(p.post_date)}</span><Pill tone="peach">{ageLongAt(d.baby.birth_date, p.post_date)}</Pill></div>
        <h1 className="mt-2 font-display text-[34px] font-medium leading-tight md:text-5xl">{p.title}</h1>
        {p.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{p.tags.map(t => <Pill key={t} tone="lilac">{t}</Pill>)}</div>}
        <Markdown source={p.body} photoUrl={photo} className="mt-7" />
        {rest.length > 0 && <><h2 className="mb-1 mt-9 font-display text-xl font-medium">Más fotos</h2><Markdown source={rest.map(x => `![](photo:${x})`).join('\n')} photoUrl={photo} /></>}
        {foot}
      </article></div>
    );
  }
  return (
    <div className="min-h-screen bg-cream font-sans text-ink"><div className="mx-auto max-w-4xl px-4 pt-5">
      <Link to={back} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand"><Icon name="back" size={18} />La historia de {d.baby.name}</Link>
      {d.cover && <FramedImg src={photo(d.cover.id, true)} frame={d.cover.frame} alt={`Portada del blog de ${d.baby.name}`} className="mb-5 aspect-[2/1] w-full rounded-[28px] bg-sand sm:aspect-[3/1]" />}
      <h1 className="font-display text-[34px] font-medium leading-tight md:text-5xl">Blog</h1>
      {d.items.length === 0 ? <p className="mt-6 text-muted">Todavía no hay entradas.</p> : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {d.items.map((p, i) => (
            <Link key={p.id} to={`${back}/blog/${p.id}`} className="flex flex-col overflow-hidden rounded-[22px] border border-line bg-white hover:shadow-md">
              {p.cover_id ? <FramedImg src={photo(p.cover_id)} frame={p.cover_frame} loading="lazy" className="h-44 w-full" /> : <div className={`flex h-44 w-full items-center justify-center bg-lilac/60 text-lilac-ink`}><Icon name="book" size={40} /></div>}
              <div className="px-4 pb-4 pt-3.5"><div className="text-[13px] text-muted">{fmtDayYear(p.post_date)}</div><h2 className="mt-1 font-display text-xl font-medium leading-snug">{p.title}</h2>{p.excerpt && <p className="mt-1.5 line-clamp-3 text-[14px] leading-relaxed text-muted">{p.excerpt}</p>}</div>
            </Link>
          ))}
        </div>
      )}
      {d.page < d.pages && <div className="mt-6 flex justify-center"><button disabled={busy} onClick={more} className="min-h-12 rounded-full border border-field bg-white px-6 text-[15px] font-bold hover:bg-sand disabled:opacity-50">Ver más entradas</button></div>}
      {foot}
    </div></div>
  );
}
