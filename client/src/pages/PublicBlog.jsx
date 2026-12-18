import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { ageLongAt, fmtDayYear, fmtLong } from '../lib/dates.js';
import Markdown, { photoIdsIn } from '../components/Markdown.jsx';
import { Icon, Pill } from '../components/ui.jsx';
import { LogoMark } from '../components/Brand.jsx';

// Blog público: lista de entradas (/b/:slug/blog) o una entrada (/b/:slug/blog/:id)
export default function PublicBlog() {
  const { slug, id } = useParams();
  const [d, setD] = useState(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const photo = (pid, full) => `/api/public/${encodeURIComponent(slug)}/photo/${pid}${full ? '?full=1' : ''}`;

  useEffect(() => {
    document.title = 'Diario de hitos';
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
  if (!d) return null;
  const back = `/b/${encodeURIComponent(slug)}`;
  const foot = <div className="flex flex-col items-center gap-2 pb-10 pt-10 text-center text-xs text-muted"><LogoMark size={36} /><p>Solo se muestra lo que su familia eligió compartir.<br />Hecho con Diario de hitos</p></div>;

  if (id) {
    const p = d.post, inText = new Set(photoIdsIn(p.body)), rest = p.photos.filter(x => !inText.has(x) && x !== p.cover_id);
    return (
      <div className="min-h-screen bg-cream bg-[radial-gradient(560px_380px_at_0%_0%,#FFE6EF_0%,transparent_70%),radial-gradient(520px_380px_at_100%_6%,#E1F0FF_0%,transparent_70%),radial-gradient(560px_420px_at_100%_100%,#FFF1C9_0%,transparent_70%),radial-gradient(480px_360px_at_0%_100%,#E5F7EC_0%,transparent_70%)] font-sans text-ink"><article className="mx-auto max-w-3xl px-4 pt-5">
        <Link to={`${back}/blog`} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand"><Icon name="back" size={18} />Blog de {d.baby.name}</Link>
        {p.cover_id && <img src={photo(p.cover_id, true)} alt="" className="mb-6 max-h-[440px] w-full rounded-[28px] object-cover" />}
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
    <div className="min-h-screen bg-cream bg-[radial-gradient(560px_380px_at_0%_0%,#FFE6EF_0%,transparent_70%),radial-gradient(520px_380px_at_100%_6%,#E1F0FF_0%,transparent_70%),radial-gradient(560px_420px_at_100%_100%,#FFF1C9_0%,transparent_70%),radial-gradient(480px_360px_at_0%_100%,#E5F7EC_0%,transparent_70%)] font-sans text-ink"><div className="mx-auto max-w-4xl px-4 pt-5">
      <Link to={back} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand"><Icon name="back" size={18} />La historia de {d.baby.name}</Link>
      <h1 className="font-display text-[34px] font-medium leading-tight md:text-5xl">Blog</h1>
      {d.items.length === 0 ? <p className="mt-6 text-muted">Todavía no hay entradas.</p> : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {d.items.map((p, i) => (
            <Link key={p.id} to={`${back}/blog/${p.id}`} className="flex flex-col overflow-hidden rounded-[22px] border-2 border-white bg-white/90 shadow-sm hover:shadow-md">
              {p.cover_id ? <img src={photo(p.cover_id)} alt="" loading="lazy" className="h-44 w-full object-cover" /> : <div className={`flex h-44 w-full items-center justify-center ${['bg-peach text-peach-ink','bg-mist text-mist-ink','bg-mint text-mint-ink','bg-butter text-butter-ink','bg-pink text-pink-ink','bg-lilac text-lilac-ink'][i % 6]}`}><Icon name="book" size={40} /></div>}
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
