import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, photoSrc } from '../lib/api.js';
import { ageShort, cm, daysBetween, fmtDay, fmtWeekday, kg, today } from '../lib/dates.js';
import { addDays, dayOf, fmtDur, fmtHours, nowStamp, perDay, stats, withEnd } from '../lib/sleep.js';
import { useApp } from '../lib/store.jsx';
import { Card, H2, Icon } from './ui.jsx';

const dec = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

function Block({ to, title, icon, children }) {
  return (
    <Link to={to} className="block rounded-[22px] border border-line bg-white p-4 shadow-[0_8px_22px_-18px_rgba(110,90,190,0.45)] transition-colors hover:bg-sand/50">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-muted"><Icon name={icon} size={18} />{title}</div>
        <span aria-hidden="true" className="text-lg leading-none text-field">›</span>
      </div>
      {children}
    </Link>
  );
}

function Delta({ now, before, unit }) {
  if (now == null || before == null) return null;
  const d = Math.round((now - before) * 100) / 100;
  if (!d) return null;
  return <span className="text-[12px] font-semibold text-mint-ink">{d > 0 ? '+' : '−'}{String(Math.abs(d)).replace('.', ',')} {unit}</span>;
}

export default function HomeSummary() {
  const { baby, checkups, milestones, photos, upcoming } = useApp();
  const [sleep, setSleep] = useState(undefined);
  const [events, setEvents] = useState([]);
  const now = nowStamp(), day = dayOf(now);

  useEffect(() => {
    let dead = false;
    api(`/babies/${baby.id}/sleep?from=${addDays(day, -8)}&to=${day}`).then(r => !dead && setSleep(r)).catch(() => !dead && setSleep([]));
    api(`/babies/${baby.id}/events?kind=cumpleanos`).then(r => !dead && setEvents(r)).catch(() => {});
    return () => { dead = true; };
  }, [baby.id, day]);

  const st = useMemo(() => {
    if (!sleep) return null;
    const days = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));
    const list = withEnd(sleep, now).filter(s => dayOf(s.to) >= days[0] && dayOf(s.start) <= day);
    return stats(list, perDay(list, days), day, now);
  }, [sleep, day, now]);

  const growth = useMemo(() => [...checkups].filter(c => c.weight_kg != null || c.height_cm != null).sort((a, b) => b.date.localeCompare(a.date)), [checkups]);
  const [g, g2] = growth;
  const lastMs = useMemo(() => [...milestones].sort((a, b) => b.date.localeCompare(a.date))[0], [milestones]);
  const lastPhoto = lastMs && photos.find(p => p.milestone_id === lastMs.id);
  const nextParty = useMemo(() => events.filter(e => e.date >= today()).sort((a, b) => a.date.localeCompare(b.date))[0], [events]);
  const month = today().slice(0, 7);
  const thisMonth = milestones.filter(m => m.date.startsWith(month)).length;

  return (
    <aside aria-label="Resumen" className="min-w-0 space-y-3.5">
      <H2 className="hidden lg:block">Resumen</H2>

      <Block to="/sueno" title="Sueño · 7 días" icon="moon">
        {st === null || sleep === undefined ? <div className="text-sm text-muted">Cargando…</div> : st.total == null ? (
          <div className="text-sm text-muted">Aún no hay registros de sueño.</div>
        ) : (
          <div className="flex flex-wrap items-end gap-x-5 gap-y-1">
            <div><div className="text-[28px] font-semibold leading-none">{fmtHours(st.total)}</div><div className="mt-1 text-[12px] text-muted">por día en promedio</div></div>
            <div className="text-[13px] leading-snug text-muted">
              <div>Noche {fmtHours(st.night)}</div>
              <div>{st.napsPerDay == null ? 'Sin siestas' : `${dec(st.napsPerDay)} ${st.napsPerDay === 1 ? 'siesta' : 'siestas'} al día${st.napAvg != null ? ` · ${fmtDur(st.napAvg)}` : ''}`}</div>
            </div>
          </div>
        )}
      </Block>

      <Block to="/controles" title="Crecimiento" icon="chart">
        {!g ? <div className="text-sm text-muted">Aún no hay peso ni talla registrados.</div> : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div><div className="text-[12px] font-semibold text-muted">Peso</div><div className="text-[22px] font-semibold leading-tight">{kg(g.weight_kg)}</div><Delta now={g.weight_kg} before={g2?.weight_kg} unit="kg" /></div>
              <div><div className="text-[12px] font-semibold text-muted">Talla</div><div className="text-[22px] font-semibold leading-tight">{cm(g.height_cm)}</div><Delta now={g.height_cm} before={g2?.height_cm} unit="cm" /></div>
            </div>
            <div className="mt-1.5 text-[12px] text-muted">Control del {fmtDay(g.date)} · {ageShort(baby.birth_date, g.date)}</div>
          </>
        )}
      </Block>

      <Block to="/historia" title="Últimos recuerdos" icon="heart">
        {!lastMs ? <div className="text-sm text-muted">Aún no hay hitos.</div> : (
          <div className="flex items-center gap-3">
            {lastPhoto && <img src={photoSrc(baby.id, lastPhoto.id, 'thumb')} alt="" loading="lazy" className="size-16 flex-none rounded-2xl bg-sand object-cover" />}
            <div className="min-w-0">
              <div className="truncate text-[15px] font-bold">{lastMs.title}</div>
              <div className="text-[13px] text-muted">{fmtDay(lastMs.date)}{daysBetween(lastMs.date, today()) > 0 ? ` · hace ${daysBetween(lastMs.date, today())} ${daysBetween(lastMs.date, today()) === 1 ? 'día' : 'días'}` : ''}</div>
              <div className="mt-0.5 text-[12px] text-muted">{thisMonth} {thisMonth === 1 ? 'hito' : 'hitos'} este mes · {photos.length} {photos.length === 1 ? 'foto' : 'fotos'} en total</div>
            </div>
          </div>
        )}
      </Block>

      <Block to={nextParty ? `/cumpleanos/${nextParty.id}` : '/cumpleanos'} title="Fiesta" icon="gift">
        {nextParty ? (
          <>
            <div className="truncate text-[15px] font-bold">{nextParty.title}</div>
            <div className="text-[13px] text-muted">{fmtWeekday(nextParty.date)}{nextParty.time ? ` · ${nextParty.time} h` : ''}</div>
            <div className="mt-0.5 text-[12px] text-muted"><b className="text-ink">{nextParty.yes}</b> {nextParty.yes === 1 ? 'persona confirmada' : 'personas confirmadas'} · {nextParty.pending} sin respuesta</div>
          </>
        ) : <div className="text-sm text-muted">Crea una invitación por correo para el próximo cumpleaños.</div>}
      </Block>
    </aside>
  );
}
