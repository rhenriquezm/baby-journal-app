import { useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useApp } from '../lib/store.jsx';
import { ageLong, ageShort, cm, daysBetween, fmtDay, fmtWeekday, kg, today } from '../lib/dates.js';
import { BabySwitcher } from '../components/Layout.jsx';
import { Card, ConfirmModal, H1, H2, IconBox, Icon, PhotoSlot, Pill, toneFor } from '../components/ui.jsx';
import PhotoViewer from '../components/PhotoViewer.jsx';
import AddMilestone from '../components/AddMilestone.jsx';
import { api, photoSrc } from '../lib/api.js';

export function NextCheckup({ className = '' }) {
  const { upcoming } = useApp();
  const nav = useNavigate();
  const [next, ...rest] = upcoming;
  const first = next?.days_before?.[0];
  return (
    <button onClick={() => nav('/alerta')} className={`flex w-full min-w-0 items-center gap-3 rounded-3xl bg-peach p-4 text-left ${className}`}>
      <div className="flex size-10 flex-none items-center justify-center rounded-2xl bg-white text-peach-ink"><Icon name="bell" size={22} /></div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-peach-ink">{upcoming.length > 1 ? `Próximos controles (${upcoming.length})` : 'Próximo control'}</div>
        {next ? <>
          <div className="truncate text-[15px] font-bold text-peach-deep">{next.title}</div>
          <div className="text-[13px] text-peach-ink">{fmtWeekday(next.due_date)}{next.enabled && first != null ? ` · aviso ${first} ${first === 1 ? 'día' : 'días'} antes` : ' · sin aviso'}</div>
          {rest.length > 0 && <div className="mt-1 text-xs font-bold text-peach-ink">y {rest.length} más · ver todos</div>}
        </> : <div className="text-[15px] font-bold text-peach-deep">Aún no hay uno programado</div>}
      </div>
    </button>
  );
}

export default function Home() {
  const { baby, milestones, checkups, canEdit, photos, photosOf, featuredOf, loadData } = useApp();
  const [deleting, setDeleting] = useState(null);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const { openAdd } = useOutletContext();
  const nav = useNavigate();
  const [filter, setFilter] = useState('all');
  const [showFilter, setShowFilter] = useState(false);

  const items = useMemo(() => [
    ...milestones.map(m => ({ type: 'm', id: 'm' + m.id, date: m.date, m })),
    ...checkups.map(c => ({ type: 'c', id: 'c' + c.id, date: c.date, c })),
  ].filter(i => filter === 'all' || (filter === 'm') === (i.type === 'm')).sort((a, b) => b.date.localeCompare(a.date)), [milestones, checkups, filter]);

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
      <header className="hidden lg:block">
        <div className="text-sm font-semibold text-muted">Diario de</div>
        <H1 className="!text-5xl">{baby.name}</H1>
        <div className="mt-3 text-base text-muted">{ageLong(baby.birth_date)} · {milestones.length} {milestones.length === 1 ? 'hito' : 'hitos'} · {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}</div>
      </header>

      <div className="mt-7 grid gap-7 lg:mt-10 lg:grid-cols-[1fr_320px] lg:items-start lg:gap-10">
        <NextCheckup className="lg:order-2" />

        <section className="min-w-0 lg:order-1">
          <div className="mb-4 flex items-center justify-between">
            <H2>Línea de tiempo</H2>
            <button onClick={() => setShowFilter(!showFilter)} aria-expanded={showFilter} className="min-h-11 px-1 text-sm font-semibold text-brand">Filtrar</button>
          </div>
          {showFilter && (
            <div className="mb-4 flex flex-wrap gap-2.5" role="group" aria-label="Filtrar línea de tiempo">
              {[['all', 'Todo'], ['m', 'Hitos'], ['c', 'Controles']].map(([k, l]) => (
                <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}
                  className={`min-h-11 rounded-full border px-4 text-sm ${filter === k ? 'border-brand bg-brand font-bold text-white' : 'border-field bg-white font-semibold'}`}>{l}</button>
              ))}
            </div>
          )}

          {items.length === 0 ? (
            <Card className="p-8 text-center">
              <div className="font-display text-xl font-semibold">Aquí empezará la historia de {baby.name}</div>
              <p className="mt-1 text-sm text-muted">Agrega el primer hito: una sonrisa, un diente, un paseo.</p>
              {canEdit && <button onClick={openAdd} className="mt-4 min-h-12 rounded-full bg-brand px-6 font-bold text-white shadow-[0_8px_18px_-8px_rgba(90,103,216,0.7)]">Agregar hito</button>}
            </Card>
          ) : (
            <div className="flex flex-col gap-4">
              {items.map(i => i.type === 'm' ? (
                <Card key={i.id} className="overflow-hidden md:flex">
                  {(() => { const f = featuredOf(i.m.id), n = photosOf(i.m.id).length; return (
                    <button onClick={() => setViewing(i.m)} aria-label={f ? `Ver fotos de ${i.m.title}` : `Agregar fotos a ${i.m.title}`} className="relative block h-[124px] w-full flex-none overflow-hidden md:h-auto md:min-h-[116px] md:w-48">
                      {f ? <img src={photoSrc(baby.id, f.id)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /> : <PhotoSlot className="size-full">{canEdit ? '+ Agregar foto' : 'Sin foto'}</PhotoSlot>}
                      {n > 1 && <span className="absolute bottom-2 right-2 rounded-full bg-ink/70 px-2 py-0.5 text-xs font-bold text-white">{n} fotos</span>}
                    </button>); })()}
                  <div className="min-w-0 flex-1 px-4 pb-4 pt-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-base font-bold leading-snug">{i.m.title}</div>
                      <div className="flex flex-none items-center gap-1.5">
                        <Pill>{ageShort(baby.birth_date, i.date)}</Pill>
                        {canEdit && <div className="-mr-2 flex">
                          <button aria-label={`Editar hito ${i.m.title}`} onClick={() => setEditing(i.m)} className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-brand"><Icon name="edit" size={18} /></button>
                          <button aria-label={`Eliminar hito ${i.m.title}`} onClick={() => setDeleting(i.m)} className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-red-700"><Icon name="trash" size={18} /></button>
                        </div>}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">{fmtDay(i.date)}{i.m.category && <Pill tone={toneFor(i.m.category)}>{i.m.category}</Pill>}</div>
                    {i.m.note && <p className="mt-3 text-sm leading-relaxed text-ink/80">{i.m.note}</p>}
                  </div>
                </Card>
              ) : (
                <Card key={i.id} onClick={() => nav('/controles')} className="flex cursor-pointer items-center gap-3.5 px-4 py-3.5 hover:bg-sand/60">
                  <IconBox name="chart" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-bold">Control · {ageShort(baby.birth_date, i.date)}</div>
                    <div className="text-[13px] text-muted">{[i.c.weight_kg != null && `Peso ${kg(i.c.weight_kg)}`, i.c.height_cm != null && `Talla ${cm(i.c.height_cm)}`].filter(Boolean).join(' · ') || fmtDay(i.date)}</div>
                  </div>
                  <Pill>Control</Pill>
                </Card>
              ))}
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
