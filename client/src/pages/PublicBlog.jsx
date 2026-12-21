import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { ageLongAt, cap, fmtLong, mes, parse } from '../lib/dates.js';
import Markdown, { photoIdsIn } from '../components/Markdown.jsx';
import { Icon, Pill } from '../components/ui.jsx';
import { LogoMark } from '../components/Brand.jsx';
import { FramedImg } from '../components/Framed.jsx';
import LikeButton from '../components/LikeButton.jsx';
import { PostCard } from '../components/BlogCards.jsx';

const readMin = (body = '') => Math.max(1, Math.round(body.split(/\s+/).filter(Boolean).length / 200)); // ~200 palabras por minuto
const PER = 12; // entradas por tanda

// Blog público: lista de entradas (/b/:slug/blog) o una entrada (/b/:slug/blog/:id)
export default function PublicBlog() {
  const { slug, id } = useParams();
  const [d, setD] = useState(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tag, setTag] = useState('');
  const photo = (pid, full) => `/api/public/${encodeURIComponent(slug)}/photo/${pid}${full ? '?full=1' : ''}`;

  useEffect(() => {
    document.title = 'Diario de mi bebé';
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex,nofollow'; document.head.appendChild(m);
    setD(null); setMissing(false); setTag('');
    (id ? api(`/public/${encodeURIComponent(slug)}/blog/${id}`) : list('', 0)).then(setD).catch(() => setMissing(true));
    return () => m.remove();
  }, [slug, id]);
  const list = (t, offset) => api(`/public/${encodeURIComponent(slug)}/blog?limit=${PER}&offset=${offset}${t ? `&tag=${encodeURIComponent(t)}` : ''}`);
  // Filtrar por etiqueta o cargar la siguiente tanda sin recargar la página
  const pick = async (t) => {
    setBusy(true);
    try { const n = await list(t, 0); setTag(t); setD(prev => ({ ...prev, items: n.items, total: n.total, has_more: n.has_more })); } catch { /* se queda como estaba */ }
    setBusy(false);
  };
  const more = async () => {
    setBusy(true);
    try { const n = await list(tag, d.items.length); setD(prev => ({ ...prev, items: [...prev.items, ...n.items], total: n.total, has_more: n.has_more })); } catch { /* sin más entradas */ }
    setBusy(false);
  };
  const groups = useMemo(() => {
    const out = [];
    for (const p of d?.items || []) {
      const key = p.post_date.slice(0, 7), last = out[out.length - 1];
      if (last && last.key === key) last.items.push(p); else out.push({ key, items: [p] });
    }
    return out;
  }, [d]);

  if (missing) return <div className="flex min-h-screen items-center justify-center p-6 text-center"><div><h1 className="font-display text-3xl font-semibold">Esta página no está disponible</h1><Link to={`/b/${slug}`} className="mt-3 inline-block font-bold text-brand">Volver</Link></div></div>;
  // Al cambiar entre la lista y una entrada, `d` aún trae los datos de la pantalla anterior hasta que llega la nueva respuesta
  if (!d || (id ? !d.post : !d.items)) return null;
  const back = `/b/${encodeURIComponent(slug)}`;
  const foot = <div className="flex flex-col items-center gap-2 pb-10 pt-10 text-center text-xs text-muted"><LogoMark size={36} /><p>Solo se muestra lo que su familia eligió compartir.<br />Hecho con Diario de mi bebé</p></div>;

  if (id) {
    const p = d.post, inText = new Set(photoIdsIn(p.body)), rest = p.photos.filter(x => !inText.has(x) && x !== p.cover_id);
    return (
      <div className="min-h-screen bg-cream font-sans text-ink"><article className="mx-auto max-w-2xl px-4 pt-5">
        <Link to={`${back}/blog`} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand"><Icon name="back" size={18} />Blog de {d.baby.name}</Link>
        {p.cover_id && <FramedImg src={photo(p.cover_id, true)} frame={p.cover_frame} className="mb-6 aspect-[16/9] w-full rounded-[28px] bg-sand sm:aspect-[2/1]" />}
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted"><span>{fmtLong(p.post_date)}</span><Pill tone="peach">{ageLongAt(d.baby.birth_date, p.post_date)}</Pill><span aria-hidden="true">·</span><span>{readMin(p.body)} min de lectura</span></div>
        <h1 className="mt-2 font-display text-[34px] font-medium leading-tight text-balance md:text-5xl">{p.title}</h1>
        {p.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{p.tags.map(t => <Pill key={t} tone="lilac">{t}</Pill>)}</div>}
        <Markdown source={p.body} photoUrl={photo} className="mt-8 border-t border-line pt-8 md:text-[18px] md:leading-[1.8]" />
        <LikeButton slug={slug} id={p.id} initial={p.likes} />
        {rest.length > 0 && <><h2 className="mb-1 mt-9 font-display text-xl font-medium">Más fotos</h2><Markdown source={rest.map(x => `![](photo:${x})`).join('\n')} photoUrl={photo} /></>}
        <Link to={`${back}/blog`} className="mt-10 flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-field bg-white px-6 text-[15px] font-bold text-brand hover:bg-sand"><Icon name="back" size={18} />Ver más entradas de {d.baby.name}</Link>
        {foot}
      </article></div>
    );
  }
  return (
    <div className="min-h-screen bg-cream font-sans text-ink"><div className="mx-auto max-w-4xl px-4 pt-5">
      <Link to={back} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand"><Icon name="back" size={18} />La historia de {d.baby.name}</Link>
      {d.cover && <FramedImg src={photo(d.cover.id, true)} frame={d.cover.frame} alt={`Portada del blog de ${d.baby.name}`} className="mb-5 aspect-[2/1] w-full rounded-[28px] bg-sand sm:aspect-[3/1]" />}
      <h1 className="font-display text-[34px] font-medium leading-tight md:text-5xl">El blog de {d.baby.name}</h1>
      <p className="mt-1 text-[15px] text-muted">Historias, recuerdos y fotos de su día a día.</p>
      {d.tags?.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por etiqueta">
          {d.tags.map(t => <button key={t.name} type="button" disabled={busy} aria-pressed={tag === t.name} onClick={() => pick(tag === t.name ? '' : t.name)}
            className={`min-h-11 rounded-full border px-3.5 text-[13px] disabled:opacity-60 ${tag === t.name ? 'border-brand bg-brand font-bold text-white' : 'border-field bg-white font-semibold text-ink hover:bg-sand'}`}>{t.name} <span className="opacity-70">{t.n}</span></button>)}
        </div>
      )}
      <p className="mt-3 text-sm text-muted" aria-live="polite">{d.total} {d.total === 1 ? 'entrada' : 'entradas'}{tag ? ` con la etiqueta «${tag}»` : ''}</p>
      {d.items.length === 0 ? <div className="mt-6 flex flex-col items-center rounded-[22px] border border-line bg-white px-6 py-10 text-center"><span className="flex size-12 items-center justify-center rounded-full bg-lilac/60 text-lilac-ink"><Icon name="book" size={24} /></span><p className="mt-3 font-display text-lg font-medium">{tag ? 'Ninguna entrada tiene esa etiqueta' : 'Todavía no hay entradas'}</p><p className="mt-1 text-sm text-muted">{tag ? 'Prueba con otra etiqueta o quita el filtro.' : 'Cuando la familia publique una historia, aparecerá aquí.'}</p>{tag && <button type="button" onClick={() => pick('')} className="mt-4 min-h-11 rounded-full border border-field bg-white px-5 text-sm font-bold hover:bg-sand">Quitar el filtro</button>}</div> : groups.map((g, gi) => (
        <details key={`${tag}|${g.key}`} open={gi < 3} className="group mt-5">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl [&::-webkit-details-marker]:hidden">
            <Icon name="chevron" size={18} className="flex-none transition-transform group-open:rotate-90" />
            <span className="font-display text-xl font-semibold">{cap(mes(g.items[0].post_date))} {parse(g.items[0].post_date).getFullYear()}</span>
            <span className="text-sm font-semibold text-muted">· {ageLongAt(d.baby.birth_date, g.items[0].post_date)}</span>
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((p, pi) => <div key={p.id} className={gi === 0 && pi === 0 && !tag && d.items.length > 1 ? 'sm:col-span-2 lg:col-span-3' : ''}><PostCard p={p} featured={gi === 0 && pi === 0 && !tag && d.items.length > 1} to={`${back}/blog/${p.id}`} photoUrl={photo} /></div>)}
          </div>
        </details>
      ))}
      {d.has_more && <div className="mt-6 flex justify-center"><button disabled={busy} onClick={more} className="min-h-12 rounded-full border border-field bg-white px-6 text-[15px] font-bold hover:bg-sand disabled:opacity-50">Ver más entradas ({d.total - d.items.length} restantes)</button></div>}
      {foot}
    </div></div>
  );
}
