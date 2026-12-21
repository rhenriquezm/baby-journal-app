import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, photoSrc, saveFrame, uploadPhoto } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { ageShort, fmtDayYear } from '../lib/dates.js';
import { Button, Card, ConfirmModal, ErrorText, Icon, PageHeader, Pill, inputCls, Loading } from '../components/ui.jsx';
import { FrameEditor, FramedImg } from '../components/Framed.jsx';

const STATUS = [['', 'Todas'], ['published', 'Publicadas'], ['draft', 'Borradores']];

export default function Blog() {
  const { baby, canEdit } = useApp();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(''); const [tag, setTag] = useState(params.get('tag') || ''); const [status, setStatus] = useState('');
  const [data, setData] = useState(null); // { items, total, page, pages, tags }
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const timer = useRef(null);
  const [framing, setFraming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [upCover, setUpCover] = useState(false);
  const [coverErr, setCoverErr] = useState('');

  const fetchPage = useCallback(async (page, append) => {
    if (!baby) return;
    setLoading(true); setErr('');
    const qs = new URLSearchParams({ page, per: 9, ...(q.trim() && { q: q.trim() }), ...(tag && { tag }), ...(status && { status }) });
    try {
      const d = await api(`/babies/${baby.id}/blog?${qs}`);
      setData(prev => append && prev ? { ...d, items: [...prev.items, ...d.items] } : d);
    } catch (e) { setErr(e.message); }
    setLoading(false);
  }, [baby?.id, q, tag, status]);
  // Búsqueda con pequeña espera para no consultar en cada tecla
  useEffect(() => { clearTimeout(timer.current); timer.current = setTimeout(() => fetchPage(1, false), q ? 300 : 0); return () => clearTimeout(timer.current); }, [fetchPage]);
  if (!baby) return null;
  const owner = baby.role === 'owner';
  const toggleFeatured = async (p) => {
    setErr('');
    try { await api(`/babies/${baby.id}/blog/${p.id}/featured`, 'PATCH', { is_featured: !p.is_featured }); setData(d => ({ ...d, items: d.items.map(x => x.id === p.id ? { ...x, is_featured: !p.is_featured } : x) })); } catch (e) { setErr(e.message); }
  };
  const filtering = q.trim() || tag || status;
  const clear = () => { setQ(''); setTag(''); setStatus(''); };
  const cover = data?.cover;
  const pickCover = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setCoverErr(''); setUpCover(true);
    try { await uploadPhoto(baby.id, f, null, null, false, true); await fetchPage(1, false); } catch (er) { setCoverErr(er.message); } finally { setUpCover(false); }
  };
  const pickBtn = 'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-bold text-ink hover:bg-field';

  return (
    <div>
      <PageHeader title="Blog" subtitle={`Las historias de ${baby.name}, con fotos`}>
        {canEdit && <Button className="hidden sm:block" onClick={() => nav('/blog/nuevo')}>Nueva entrada</Button>}
      </PageHeader>
      {canEdit && <Button className="mb-5 w-full sm:hidden" onClick={() => nav('/blog/nuevo')}>Nueva entrada</Button>}

      {data && (cover || canEdit) && (
        <div className="mb-5">
          {cover
            ? <FramedImg src={photoSrc(baby.id, cover.id, 'file')} frame={cover.frame} alt={`Portada del blog de ${baby.name}`} className="aspect-[2/1] w-full rounded-[22px] bg-sand sm:aspect-[3/1]" />
            : <label className={`flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-[22px] border-2 border-dashed border-field bg-white/60 p-4 text-center text-sm font-bold text-brand hover:bg-white ${upCover ? 'pointer-events-none opacity-60' : ''}`}>
                <Icon name="image" size={26} />{upCover ? 'Subiendo…' : 'Agregar foto de portada del blog'}
                <span className="text-xs font-medium text-muted">Se muestra arriba de las entradas. Luego podrás encuadrarla.</span>
                <input type="file" accept="image/*" className="sr-only" onChange={pickCover} />
              </label>}
          {cover && canEdit && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => setFraming(true)} className={pickBtn}><Icon name="image" size={18} />Encuadrar</button>
              <label className={`${pickBtn} ${upCover ? 'pointer-events-none opacity-60' : ''}`}>{upCover ? 'Subiendo…' : 'Cambiar foto'}<input type="file" accept="image/*" className="sr-only" onChange={pickCover} /></label>
              <button type="button" onClick={() => setRemoving(true)} className="min-h-11 px-3 text-sm font-bold text-brand">Quitar portada</button>
            </div>
          )}
          <ErrorText>{coverErr}</ErrorText>
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar en el blog" aria-label="Buscar en el blog" className={`${inputCls} sm:max-w-sm`} />
        {canEdit && (
          <div role="group" aria-label="Estado" className="inline-flex gap-1 self-start rounded-full bg-white p-1 shadow-[0_0_0_1px_var(--color-line)]">
            {STATUS.map(([k, l]) => <button key={k} aria-pressed={status === k} onClick={() => setStatus(k)} className={`min-h-11 rounded-full px-3.5 text-sm font-bold ${status === k ? 'bg-brand text-white' : 'text-muted hover:bg-sand'}`}>{l}</button>)}
          </div>
        )}
      </div>
      {data?.tags.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Etiquetas">
          {data.tags.map(t => <button key={t.name} aria-pressed={tag === t.name} onClick={() => setTag(tag === t.name ? '' : t.name)}
            className={`min-h-11 rounded-full border px-3.5 text-[13px] ${tag === t.name ? 'border-brand bg-brand font-bold text-white' : 'border-field bg-white font-semibold text-ink hover:bg-sand'}`}>{t.name} <span className="opacity-70">{t.n}</span></button>)}
        </div>
      )}
      {owner && <p className="mb-4 text-xs leading-relaxed text-muted">La estrella de las entradas públicas las destaca: la portada de la página pública muestra hasta 6 (las destacadas primero y, si faltan, las más recientes).</p>}
      {err && <p role="alert" className="mb-4 text-sm font-medium text-red-700">{err}</p>}

      {data === null ? <Loading />
        : data.items.length === 0 ? (
          <Card className="p-8 text-center">
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-lilac text-lilac-ink"><Icon name="book" size={30} /></div>
            {filtering ? <><div className="text-lg font-bold">Nada coincide</div><button onClick={clear} className="mt-3 min-h-11 font-bold text-brand">Limpiar filtros</button></>
              : <><div className="font-display text-xl font-semibold">Aún no hay entradas</div><p className="mx-auto mt-1 max-w-sm text-sm text-muted">Cuenta una historia, un viaje o un recuerdo de {baby.name}. Puedes agregar fotos y decidir si se publica.</p>
                {canEdit && <Button className="mt-5" onClick={() => nav('/blog/nuevo')}>Escribir la primera</Button>}</>}
          </Card>
        ) : (
          <div className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${loading ? 'opacity-70' : ''}`}>
            {data.items.map(p => (
              <div key={p.id} className="relative">
              <Link to={`/blog/${p.id}`} className="group h-full flex flex-col overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_10px_28px_-16px_rgba(110,90,190,0.4)] transition-shadow hover:shadow-[0_14px_32px_-14px_rgba(110,90,190,0.55)]">
                {p.cover_id
                  ? <FramedImg src={photoSrc(baby.id, p.cover_id)} frame={p.cover_frame} loading="lazy" className="h-44 w-full" />
                  : <div className="flex h-44 w-full items-center justify-center bg-lilac/60 text-lilac-ink"><Icon name="book" size={40} /></div>}
                <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
                  <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                    <span>{fmtDayYear(p.post_date)}</span>
                    {p.status === 'draft' && <Pill tone="butter">Borrador</Pill>}
                    {p.is_public && <Pill tone="mint">Pública</Pill>}
                  </div>
                  <h2 className="mt-1.5 font-display text-xl font-medium leading-snug group-hover:text-brand">{p.title}</h2>
                  {p.excerpt && <p className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-muted">{p.excerpt}</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                    <Pill tone="peach">{ageShort(baby.birth_date, p.post_date)}</Pill>
                    {p.tags.slice(0, 3).map(t => <Pill key={t} tone="lilac">{t}</Pill>)}
                    {p.likes > 0 && <span className={`inline-flex items-center gap-1 text-xs font-semibold text-muted ml-auto`} title="Me gusta de visitantes"><Icon name="heart" size={15} />{p.likes}</span>}
                    {p.photo_count > 0 && <span className={`${p.likes > 0 ? '' : 'ml-auto '}inline-flex items-center gap-1 text-xs font-semibold text-muted`}><Icon name="image" size={15} />{p.photo_count}</span>}
                  </div>
                </div>
              </Link>
              {owner && p.is_public && p.status === 'published' && (
                <button type="button" onClick={() => toggleFeatured(p)} aria-pressed={!!p.is_featured}
                  aria-label={p.is_featured ? `Quitar «${p.title}» de las destacadas` : `Destacar «${p.title}» en la portada pública`}
                  className={`absolute right-2 top-2 flex size-11 items-center justify-center rounded-full bg-white/90 shadow-sm ${p.is_featured ? 'text-butter-ink' : 'text-muted hover:text-ink'}`}><Icon name="star" size={22} className={p.is_featured ? 'fill-butter' : ''} /></button>
              )}
              </div>
            ))}
          </div>
        )}
      {data && data.page < data.pages && (
        <div className="mt-6 flex justify-center">
          <Button variant="ghost" disabled={loading} onClick={() => fetchPage(data.page + 1, true)}>Ver más entradas ({data.total - data.items.length} restantes)</Button>
        </div>
      )}
      {data && data.total > 0 && <p className="mt-4 text-center text-xs text-muted">{data.total} {data.total === 1 ? 'entrada' : 'entradas'}{filtering ? ' con este filtro' : ''}</p>}
      {framing && cover && <FrameEditor title="Encuadrar la portada del blog" src={photoSrc(baby.id, cover.id, 'file')} frame={cover.frame} aspect={3 / 2}
        previews={[{ label: 'En el celular', aspect: 2 / 1 }, { label: 'En computador', aspect: 3 / 1 }]}
        onSave={async (fr) => { await saveFrame(baby.id, cover.id, fr); await fetchPage(1, false); }} onClose={() => setFraming(false)} />}
      {removing && <ConfirmModal title="Quitar la portada del blog" confirmLabel="Quitar portada" busyLabel="Quitando…" onConfirm={async () => { await api(`/babies/${baby.id}/blog/cover`, 'DELETE'); await fetchPage(1, false); }} onClose={() => setRemoving(false)}>Se quitará la foto de portada del blog y se eliminará su archivo. Las entradas no cambian.</ConfirmModal>}
    </div>
  );
}
