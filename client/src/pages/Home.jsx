import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useApp } from '../lib/store.jsx';
import { ageLong, ageShort, cap, daysBetween, fmtDay, fmtWeekday, mes, today } from '../lib/dates.js';
import { BabySwitcher } from '../components/Layout.jsx';
import { Card, ConfirmModal, H1, H2, Icon, PhotoSlot, Pill, inputCls, toneFor } from '../components/ui.jsx';
import PhotoViewer from '../components/PhotoViewer.jsx';
import HomeSummary from '../components/HomeSummary.jsx';
import AddMilestone from '../components/AddMilestone.jsx';
import { api, photoSrc } from '../lib/api.js';

export function NextCheckup({ className = '' }) {
  const { upcoming } = useApp();
  const nav = useNavigate();
  const [next, ...rest] = upcoming;
  const first = next?.days_before?.[0];
  return (
    <button onClick={() => nav('/alerta')} aria-label={next ? `Próximo control: ${next.title}. Ver todos` : 'Programar un control'} className={`flex w-full min-w-0 items-center gap-3.5 rounded-[22px] border border-white bg-peach/70 p-4 text-left shadow-[0_10px_24px_-18px_rgba(138,66,32,0.5)] transition-colors hover:bg-peach ${className}`}>
      <div className="flex size-11 flex-none items-center justify-center rounded-2xl bg-white text-peach-ink"><Icon name="bell" size={22} /></div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold uppercase tracking-wide text-peach-ink">{upcoming.length > 1 ? `Próximos controles · ${upcoming.length}` : 'Próximo control'}</div>
        {next ? <>
          <div className="mt-0.5 truncate text-base font-bold leading-snug text-peach-deep">{next.title}</div>
          <div className="mt-0.5 text-[13px] leading-snug text-peach-ink">{fmtWeekday(next.due_date)}{next.due_time ? ` · ${next.due_time} h` : ''}{next.enabled && first != null ? ` · aviso ${first} ${first === 1 ? 'día' : 'días'} antes` : ' · sin aviso'}</div>
        </> : <div className="mt-0.5 text-base font-bold text-peach-deep">Aún no hay uno programado</div>}
      </div>
      {rest.length > 0 && <span className="flex-none rounded-full bg-white/80 px-2.5 py-1 text-xs font-bold text-peach-ink">+{rest.length} más</span>}
    </button>
  );
}

const PAGE = 20;

export default function Home() {
  const { baby, milestones, canEdit, photos, loadData } = useApp();
  const [deleting, setDeleting] = useState(null);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const { openAdd } = useOutletContext();
  const [q, setQ] = useState('');
  const [qInput, setQInput] = useState('');
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [limit, setLimit] = useState(PAGE);

  // Fotos por hito, indexadas una sola vez (evita filtrar la lista completa por tarjeta)
  const byMilestone = useMemo(() => {
    const m = new Map();
    for (const p of photos) { if (!m.has(p.milestone_id)) m.set(p.milestone_id, []); m.get(p.milestone_id).push(p); }
    return m;
  }, [photos]);
  const photosOf = (mid) => byMilestone.get(mid) || [];
  const featuredOf = (mid) => { const l = photosOf(mid); return l.find(p => p.featured) || l[0] || null; };
  // Búsqueda con debounce: el filtrado corre ~200 ms después de dejar de escribir
  useEffect(() => {
    if (qInput === q) return;
    const t = setTimeout(() => { setQ(qInput); setLimit(PAGE); }, 200);
    return () => clearTimeout(t);
  }, [qInput, q]);
  // La línea de tiempo muestra solo hitos
  const all = useMemo(() => milestones.map(m => ({ id: 'm' + m.id, date: m.date, m, text: [m.title, m.note, m.category].join(' ') }))
    .sort((a, b) => b.date.localeCompare(a.date)), [milestones]);
  const years = useMemo(() => [...new Set(all.map(i => i.date.slice(0, 4)))], [all]);
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const items = useMemo(() => {
    const nq = norm(q.trim());
    return all.filter(i => (!year || i.date.startsWith(year)) && (!month || i.date.slice(5, 7) === month) && (!nq || norm(i.text).includes(nq)));
  }, [all, q, year, month]);
  const filtering = q.trim() || year || month;
  const activeCount = (q.trim() ? 1 : 0) + (year ? 1 : 0) + (month ? 1 : 0);
  const [showFilters, setShowFilters] = useState(false);
  const clear = () => { setQ(''); setQInput(''); setYear(''); setMonth(''); setLimit(PAGE); };
  const change = (fn) => (v) => { fn(v); setLimit(PAGE); };
  // Miga de pan: el mes que está a la vista al hacer scroll
  const [here, setHere] = useState('');
  useEffect(() => {
    let raf = 0;
    const calc = () => {
      raf = 0;
      let cur = '';
      for (const h of document.querySelectorAll('[data-month]')) { if (h.getBoundingClientRect().top <= 96) cur = h.dataset.month; else break; }
      setHere(cur);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(calc); };
    calc(); window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); if (raf) cancelAnimationFrame(raf); };
  }, [items, limit]);
  const goTo = (y, m) => { setYear(y); setMonth(m); setLimit(PAGE); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  // Agrupa por mes lo que se está mostrando
  const groups = useMemo(() => {
    const out = [];
    for (const i of items.slice(0, limit)) {
      const key = i.date.slice(0, 7);
      if (!out.length || out[out.length - 1].key !== key) out.push({ key, items: [] });
      out[out.length - 1].items.push(i);
    }
    return out;
  }, [items, limit]);

  // Scroll infinito: al acercarse al final suma otra tanda. Se reengancha tras cada render (dependencia: limit)
  const hasMore = items.length > limit;
  const sentinel = useRef(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!hasMore || !el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) { io.disconnect(); setLimit(l => l + PAGE); } }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, limit]);
  const order = useMemo(() => { const m = new Map(); let n = 0; for (const g of groups) for (const i of g.items) m.set(i.id, n++); return m; }, [groups]);
  const milestoneCard = (i) => (
    <Card className="overflow-hidden text-left">
      {(() => { const f = featuredOf(i.m.id), n = photosOf(i.m.id).length; return (
        <button onClick={() => setViewing(i.m)} aria-label={f ? `Ver fotos de ${i.m.title}` : `Agregar fotos a ${i.m.title}`} className="relative block h-[150px] w-full overflow-hidden md:h-44">
          {f ? <img src={photoSrc(baby.id, f.id)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /> : <PhotoSlot className="size-full">{canEdit ? '+ Agregar foto' : 'Sin foto'}</PhotoSlot>}
          {n > 1 && <span className="absolute bottom-2 right-2 rounded-full bg-ink/70 px-2 py-0.5 text-xs font-bold text-white">{n} fotos</span>}
        </button>); })()}
      <div className="min-w-0 px-4 pb-4 pt-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="text-base font-bold leading-snug">{i.m.title}</div>
          {canEdit && <div className="-mr-2 -mt-1 flex flex-none">
            <button aria-label={`Editar hito ${i.m.title}`} onClick={() => setEditing(i.m)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-brand"><Icon name="edit" size={18} /></button>
            <button aria-label={`Eliminar hito ${i.m.title}`} onClick={() => setDeleting(i.m)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-red-700"><Icon name="trash" size={18} /></button>
          </div>}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2"><Pill>{ageShort(baby.birth_date, i.date)}</Pill>{i.m.category && <Pill tone={toneFor(i.m.category)}>{i.m.category}</Pill>}</div>
        {i.m.note && <p className="mt-3 text-sm leading-relaxed text-ink/80">{i.m.note}</p>}
      </div>
    </Card>
  );
  if (!baby) return null;
  return (
    <div>
      <header className="flex items-start justify-between lg:hidden">
        <div>
          <div className="text-[13px] font-semibold tracking-[0.02em] text-muted">Diario de</div>
          <H1 className="mt-0.5">{baby.name}</H1>
          <div className="mt-2 text-sm text-muted">{ageLong(baby.birth_date)} · {milestones.length} {milestones.length === 1 ? 'hito' : 'hitos'} · {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}</div>
        </div>
        <BabySwitcher />
      </header>
      <header className="hidden items-start justify-between gap-10 lg:flex">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-muted">Diario de</div>
          <H1 className="!text-5xl">{baby.name}</H1>
          <div className="mt-3 text-base text-muted">{ageLong(baby.birth_date)} · {milestones.length} {milestones.length === 1 ? 'hito' : 'hitos'} · {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}</div>
        </div>
        <div className="w-[360px] flex-none pt-14"><NextCheckup /></div>
      </header>

      <div className="mt-7 grid gap-7 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] lg:items-start lg:gap-10">
        <div className="lg:hidden"><NextCheckup /></div>
        <div className="lg:sticky lg:top-6 lg:order-last lg:col-start-2 lg:row-span-2 lg:row-start-1"><HomeSummary /></div>

        <section className="mx-auto w-full min-w-0 max-w-[900px] lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:mx-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3">
            <H2>Línea de tiempo</H2>
            {all.length > 0 && <div className="flex items-center gap-1 text-sm">
              {filtering && !showFilters && <><span className="text-muted" role="status">{items.length} {items.length === 1 ? 'resultado' : 'resultados'}</span><button onClick={clear} className="min-h-11 rounded-full px-3 font-bold text-brand hover:bg-sand">Limpiar</button></>}
              <button onClick={() => setShowFilters(v => !v)} aria-expanded={showFilters} aria-controls="filtros-linea" className={`flex min-h-11 items-center gap-2 rounded-full border px-4 font-bold ${filtering || showFilters ? 'border-brand text-brand' : 'border-line text-muted'} bg-white hover:bg-sand`}>
                Filtrar{activeCount > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-brand text-xs text-white" aria-label={`${activeCount} ${activeCount === 1 ? 'filtro activo' : 'filtros activos'}`}>{activeCount}</span>}
              </button>
            </div>}
          </div>
          {all.length > 0 && showFilters && (
            <div id="filtros-linea" className="mb-4 flex flex-col gap-2.5 rounded-[22px] border border-line bg-white p-3.5" role="group" aria-label="Filtrar línea de tiempo">
              <input type="search" value={qInput} onChange={e => setQInput(e.target.value)} placeholder="Buscar hitos" aria-label="Buscar en la línea de tiempo" className={`${inputCls} min-w-0`} />
              <div className="grid grid-cols-2 gap-2.5">
                <select aria-label="Año" value={year} onChange={e => change(setYear)(e.target.value)} className={`${inputCls} min-w-0`}><option value="">Todos los años</option>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
                <select aria-label="Mes" value={month} onChange={e => change(setMonth)(e.target.value)} className={`${inputCls} min-w-0`}><option value="">Todos los meses</option>{Array.from({ length: 12 }, (_, k) => <option key={k} value={String(k + 1).padStart(2, '0')}>{cap(mes(`2000-${String(k + 1).padStart(2, '0')}-01`))}</option>)}</select>
              </div>
              {filtering && <div className="flex items-center justify-between gap-3 text-sm"><span className="text-muted" role="status">{items.length} {items.length === 1 ? 'resultado' : 'resultados'}</span><button onClick={clear} className="min-h-11 font-bold text-brand">Limpiar</button></div>}
            </div>
          )}

          {groups.length > 0 && (
            <div className="sticky top-0 z-10 h-0">
              <nav aria-label="Ubicación en la línea de tiempo" className={`absolute inset-x-0 top-0 -mx-5 flex items-center gap-0.5 bg-cream/90 px-5 py-1 text-[13px] backdrop-blur transition-opacity lg:-mx-2 lg:px-2 ${here ? 'opacity-100' : 'invisible opacity-0'}`}>
                {(() => { const k = here || groups[0].key; return <>
                  <button onClick={clear} className="min-h-11 rounded-full px-2 font-semibold text-muted hover:bg-sand">Todo</button>
                  <span aria-hidden="true" className="text-field">›</span>
                  <button onClick={() => goTo(k.slice(0, 4), '')} className="min-h-11 rounded-full px-2 font-semibold text-muted hover:bg-sand">{k.slice(0, 4)}</button>
                  <span aria-hidden="true" className="text-field">›</span>
                  <button onClick={() => goTo(k.slice(0, 4), k.slice(5, 7))} aria-current="location" className="min-h-11 rounded-full px-2 font-bold text-brand hover:bg-sand">{cap(mes(k + '-01'))}</button>
                </>; })()}
              </nav>
            </div>
          )}

          {items.length === 0 && all.length > 0 ? (
            <Card className="p-8 text-center"><div className="text-lg font-bold">Nada coincide con tu búsqueda</div><button onClick={clear} className="mt-3 min-h-11 font-bold text-brand">Limpiar filtros</button></Card>
          ) : items.length === 0 ? (
            <Card className="p-8 text-center">
              <div className="font-display text-xl font-semibold">Aquí empezará la historia de {baby.name}</div>
              <p className="mt-1 text-sm text-muted">Agrega el primer hito: una sonrisa, un diente, un paseo.</p>
              {canEdit && <button onClick={openAdd} className="mt-4 min-h-12 rounded-full bg-brand px-6 font-bold text-white shadow-[0_8px_18px_-8px_rgba(90,103,216,0.7)]">Agregar hito</button>}
            </Card>
          ) : (
            <div className="flex flex-col">
              <div className="relative">
                <div aria-hidden="true" className="absolute bottom-0 left-[11px] top-3 w-0.5 rounded-full bg-gradient-to-b from-pink via-lilac to-mist md:left-1/2 md:-translate-x-1/2 lg:left-[11px] lg:translate-x-0" />
                {groups.map(g => <div key={g.key} className="relative pb-2">
                  <h3 data-month={g.key} className="relative z-10 mb-4 w-fit scroll-mt-24 rounded-full border border-line bg-white px-4 py-1.5 font-display text-sm font-medium text-muted shadow-sm md:mx-auto lg:mx-0">{cap(mes(g.key + '-01'))} {g.key.slice(0, 4)}</h3>
                  {g.items.map(i => {
                    const right = (order.get(i.id) ?? 0) % 2 === 1;
                    return (
                      <div key={i.id} className="relative pb-7 pl-10 md:grid md:grid-cols-2 md:gap-x-12 md:pl-0 lg:block lg:pl-10">
                        <span aria-hidden="true" className={`absolute left-0 top-1 z-10 size-6 rounded-full border-4 border-cream shadow-sm md:left-1/2 md:-translate-x-1/2 lg:left-0 lg:translate-x-0 ${right ? 'bg-brand' : 'bg-[#E58AA3]'}`} />
                        <div className={`min-w-0 ${right ? 'md:col-start-2' : 'md:col-start-1'} lg:col-start-auto`}>
                          <div className={`mb-2 font-display text-lg font-semibold ${right ? 'text-brand' : 'text-pink-ink'} ${right ? '' : 'md:text-right lg:text-left'}`}>{fmtDay(i.date)}</div>
                          {milestoneCard(i)}
                        </div>
                      </div>
                    );
                  })}
                </div>)}
              </div>
              {hasMore ? <>
                <div ref={sentinel} aria-hidden="true" className="h-px" />
                <button onClick={() => setLimit(limit + PAGE)} className="min-h-12 self-center rounded-full border border-field bg-white px-6 text-[15px] font-bold text-ink hover:bg-sand">Ver más ({items.length - limit} {items.length - limit === 1 ? 'restante' : 'restantes'})</button>
              </> : items.length > PAGE && <p className="pb-2 text-center text-sm text-muted">Eso es todo</p>}
            </div>
          )}
        </section>
      </div>
      {editing && <AddMilestone milestone={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmModal title="¿Eliminar este hito?" onClose={() => setDeleting(null)}
          onConfirm={async () => { await api(`/babies/${baby.id}/milestones/${deleting.id}`, 'DELETE'); await loadData(); }}>
          Se eliminará <strong>«{deleting.title}»</strong>{photosOf(deleting.id).length > 0 && <> y {photosOf(deleting.id).length === 1 ? 'su única foto' : <>sus <strong>{photosOf(deleting.id).length} fotos</strong></>}</>}. Esta acción no se puede deshacer.
        </ConfirmModal>
      )}
      {viewing && <PhotoViewer milestone={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
