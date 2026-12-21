import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, photoSrc } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { ageShort, fmtDayYear } from '../lib/dates.js';
import { Button, Card, ConfirmModal, Icon, PageHeader, Pill, inputCls, Loading } from '../components/ui.jsx';
import { FramedImg } from '../components/Framed.jsx';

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
  const [menu, setMenu] = useState(null); // id de la entrada con el menú abierto
  const [delPost, setDelPost] = useState(null);
  const [note, setNote] = useState('');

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
  useEffect(() => {
    if (menu == null) return;
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !e.target.closest?.('[data-rowmenu]')) setMenu(null); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [menu]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 3500); return () => clearTimeout(t); }, [note]);
  if (!baby) return null;
  const owner = baby.role === 'owner';
  const toggleFeatured = async (p) => {
    setErr('');
    try { await api(`/babies/${baby.id}/blog/${p.id}/featured`, 'PATCH', { is_featured: !p.is_featured }); setData(d => ({ ...d, items: d.items.map(x => x.id === p.id ? { ...x, is_featured: !p.is_featured } : x) })); } catch (e) { setErr(e.message); }
  };
  // Publicar o pasar a borrador sin abrir el editor: se lee la entrada completa y se guarda con el nuevo estado
  const toggleStatus = async (p) => {
    setErr(''); setMenu(null);
    const next = p.status === 'published' ? 'draft' : 'published';
    try {
      const full = await api(`/babies/${baby.id}/blog/${p.id}`);
      await api(`/babies/${baby.id}/blog/${p.id}`, 'PATCH', { title: full.title, body: full.body, post_date: full.post_date, tags: full.tags, cover_photo_id: full.cover_photo_id, status: next, is_public: next === 'published' && full.is_public });
      setNote(next === 'published' ? 'Entrada publicada' : 'Entrada pasada a borrador');
      await fetchPage(1, false);
    } catch (e) { setErr(e.message); }
  };
  const itemBtn = 'flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-ink hover:bg-sand';
  const filtering = q.trim() || tag || status;
  const clear = () => { setQ(''); setTag(''); setStatus(''); };

  return (
    <div>
      <PageHeader title="Blog" subtitle={`Las historias de ${baby.name}, con fotos`}>
        {canEdit && <Button className="hidden sm:block" onClick={() => nav('/blog/nuevo')}>Nueva entrada</Button>}
      </PageHeader>
      {canEdit && <Button className="mb-5 w-full sm:hidden" onClick={() => nav('/blog/nuevo')}>Nueva entrada</Button>}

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
      {note && <p role="status" className="mb-4 rounded-2xl bg-mint px-4 py-2.5 text-sm font-bold text-mint-ink">{note}</p>}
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
            {data.items.map(p => {
              const live = p.status === 'published';
              return (
                <div key={p.id} className="relative">
                  <Link to={`/blog/${p.id}`} className="group flex h-full flex-col overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_10px_28px_-16px_rgba(110,90,190,0.4)] transition-shadow hover:shadow-[0_14px_32px_-14px_rgba(110,90,190,0.55)]">
                    {p.cover_id
                      ? <FramedImg src={photoSrc(baby.id, p.cover_id)} frame={p.cover_frame} loading="lazy" className="h-44 w-full" />
                      : <div className="flex h-44 w-full items-center justify-center bg-lilac/60 text-lilac-ink"><Icon name="book" size={40} /></div>}
                    <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
                      <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                        <span>{fmtDayYear(p.post_date)}</span>
                        {canEdit && <Pill tone={live ? 'mint' : 'butter'}>{live ? (p.is_public ? 'Pública' : 'Publicada') : 'Borrador'}</Pill>}
                      </div>
                      <h2 className="mt-1.5 font-display text-xl font-medium leading-snug group-hover:text-brand">{p.title}</h2>
                      {p.excerpt && <p className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-muted">{p.excerpt}</p>}
                      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                        <Pill tone="peach">{ageShort(baby.birth_date, p.post_date)}</Pill>
                        {p.tags.slice(0, 3).map(t => <Pill key={t} tone="lilac">{t}</Pill>)}
                        {p.likes > 0 && <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-muted" title="Me gusta de visitantes"><Icon name="heart" size={15} />{p.likes}</span>}
                        {p.photo_count > 0 && <span className={`${p.likes > 0 ? '' : 'ml-auto '}inline-flex items-center gap-1 text-xs font-semibold text-muted`}><Icon name="image" size={15} />{p.photo_count}</span>}
                      </div>
                    </div>
                  </Link>
                  {owner && p.is_public && live && (
                    <button type="button" onClick={() => toggleFeatured(p)} aria-pressed={!!p.is_featured}
                      aria-label={p.is_featured ? `Quitar «${p.title}» de las destacadas` : `Destacar «${p.title}» en la portada pública`}
                      className={`absolute right-2 top-2 flex size-11 items-center justify-center rounded-full bg-white/90 shadow-sm ${p.is_featured ? 'text-butter-ink' : 'text-muted hover:text-ink'}`}><Icon name="star" size={22} className={p.is_featured ? 'fill-butter' : ''} /></button>
                  )}
                  {canEdit && (
                    <div data-rowmenu className="absolute left-2 top-2">
                      <button type="button" onClick={() => setMenu(menu === p.id ? null : p.id)} aria-haspopup="menu" aria-expanded={menu === p.id} aria-label={`Más acciones para «${p.title}»`}
                        className="flex size-11 items-center justify-center rounded-full bg-white/90 text-muted shadow-sm hover:text-ink"><Icon name="more" size={22} /></button>
                      {menu === p.id && (
                        <div role="menu" className="absolute left-0 top-12 z-20 w-56 rounded-2xl border border-line bg-white p-1.5 shadow-[0_14px_32px_-12px_rgba(60,40,140,0.35)]">
                          <button role="menuitem" className={itemBtn} onClick={() => nav(`/blog/${p.id}/editar`)}><Icon name="edit" size={18} />Editar</button>
                          <button role="menuitem" className={itemBtn} onClick={() => toggleStatus(p)}><Icon name={live ? 'lock' : 'globe'} size={18} />{live ? 'Pasar a borrador' : 'Publicar'}</button>
                          <button role="menuitem" className={`${itemBtn} !text-red-700`} onClick={() => { setMenu(null); setDelPost(p); }}><Icon name="trash" size={18} />Eliminar…</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      {data && data.page < data.pages && (
        <div className="mt-6 flex justify-center">
          <Button variant="ghost" disabled={loading} onClick={() => fetchPage(data.page + 1, true)}>Ver más entradas ({data.total - data.items.length} restantes)</Button>
        </div>
      )}
      {data && data.total > 0 && <p className="mt-4 text-center text-xs text-muted">{data.total} {data.total === 1 ? 'entrada' : 'entradas'}{filtering ? ' con este filtro' : ''}</p>}
      {delPost && <ConfirmModal title="¿Eliminar esta entrada?" onClose={() => setDelPost(null)} onConfirm={async () => { await api(`/babies/${baby.id}/blog/${delPost.id}`, 'DELETE'); setNote('Entrada eliminada'); await fetchPage(1, false); }}>Se eliminará <strong>«{delPost.title}»</strong>{delPost.photo_count > 0 && <> y sus {delPost.photo_count} {delPost.photo_count === 1 ? 'foto' : 'fotos'}</>}. Esta acción no se puede deshacer.</ConfirmModal>}
    </div>
  );
}
