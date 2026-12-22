import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { fmtDay } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Card, H2, Loading } from '../components/ui.jsx';

const PERIODS = [7, 30, 90];
const nf = new Intl.NumberFormat('es-CL');
const KIND = { cumpleanos: 'Cumpleaños', babyshower: 'Baby shower', fiesta: 'Fiesta' };
const BG = { mist: 'bg-mist', mint: 'bg-mint', lilac: 'bg-lilac', peach: 'bg-peach', butter: 'bg-butter', pink: 'bg-pink' };
const INK = { mist: 'text-mist-ink', mint: 'text-mint-ink', lilac: 'text-lilac-ink', peach: 'text-peach-ink', butter: 'text-butter-ink', pink: 'text-pink-ink' };

// Variación frente al periodo anterior de la misma duración
function Delta({ t }) {
  const d = t.current - t.previous;
  if (!t.previous && !t.current) return <span className="text-xs text-muted">Sin movimiento</span>;
  const txt = t.previous === 0 ? `+${nf.format(d)} nuevo` : `${d > 0 ? '+' : ''}${Math.round((d / t.previous) * 100)} %`;
  const tone = d > 0 ? 'text-mint-ink' : d < 0 ? 'text-pink-ink' : 'text-muted';
  return <span className={`whitespace-nowrap text-xs font-bold ${tone}`} title="Frente al periodo anterior de la misma duración"><span aria-hidden="true">{d > 0 ? '▲' : d < 0 ? '▼' : '='} </span>{txt}{t.previous !== 0 && <span className="font-medium text-muted"> vs. anterior</span>}</span>;
}

function Kpi({ label, value, tone = 'mist', trend, hint }) {
  return (
    <div className={`flex flex-col rounded-[20px] px-3.5 py-3 lg:rounded-[22px] lg:p-4 ${BG[tone]}`}>
      <div className={`text-[13px] font-bold leading-tight ${INK[tone]}`}>{label}</div>
      <div className="mt-auto pt-1.5 font-display text-[30px] font-semibold leading-none text-ink lg:text-[34px]">{nf.format(value)}</div>
      <div className="mt-1 min-h-4">{trend ? <Delta t={trend} /> : hint && <span className="text-xs text-muted">{hint}</span>}</div>
    </div>
  );
}

function SignupsChart({ series }) {
  const max = Math.max(1, ...series.map(s => s.count)), total = series.reduce((a, s) => a + s.count, 0);
  const W = 600, H = 150, gap = series.length > 40 ? 1 : 3, bw = W / series.length - gap;
  const first = series[0].date, last = series[series.length - 1].date;
  return (
    <figure>
      <svg role="img" aria-label={`Altas de usuarios por día entre ${fmtDay(first)} y ${fmtDay(last)}: ${total} en total, máximo ${max} en un día.`} viewBox={`0 0 ${W} ${H + 4}`} preserveAspectRatio="none" className="block h-36 w-full lg:h-40">
        {[0.5, 1].map(f => <line key={f} x1="0" x2={W} y1={H - (H - 6) * f} y2={H - (H - 6) * f} stroke="#F0E4EC" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        <line x1="0" x2={W} y1={H} y2={H} stroke="#D9CCDC" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {series.map((s, i) => {
          const h = s.count ? Math.max(3, (s.count / max) * (H - 6)) : 0;
          return <rect key={s.date} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx="2" fill="#5A67D8"><title>{`${fmtDay(s.date)}: ${s.count}`}</title></rect>;
        })}
      </svg>
      <figcaption className="mt-1.5 flex justify-between gap-2 text-xs text-muted"><span>{fmtDay(first)}</span><span className="text-center">Máx. por día: {max}</span><span>{fmtDay(last)}</span></figcaption>
      <table className="sr-only"><caption>Altas por día</caption><thead><tr><th>Día</th><th>Altas</th></tr></thead><tbody>{series.map(s => <tr key={s.date}><td>{s.date}</td><td>{s.count}</td></tr>)}</tbody></table>
    </figure>
  );
}

const Stat = ({ label, value }) => (
  <div className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-0"><dt className="text-sm text-muted">{label}</dt><dd className="text-[15px] font-bold">{typeof value === 'number' ? nf.format(value) : value}</dd></div>
);

export default function Admin() {
  const { user } = useApp();
  const [days, setDays] = useState(30);
  const [m, setM] = useState(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!user.is_admin) return;
    let dead = false;
    setErr('');
    api(`/admin/metrics?days=${days}`).then(r => !dead && setM(r)).catch(e => !dead && setErr(e.message));
    return () => { dead = true; };
  }, [days, tick, user.is_admin]);

  if (!user.is_admin) return <Navigate to="/" replace />;

  const picker = (
    <div role="group" aria-label="Periodo" className="grid w-full grid-cols-3 rounded-full bg-white p-1 sm:inline-grid sm:w-auto shadow-[0_0_0_1px_var(--color-line)]">
      {PERIODS.map(p => <button key={p} type="button" aria-pressed={days === p} onClick={() => setDays(p)} className={`min-h-11 rounded-full px-4 text-sm font-bold ${days === p ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}>{p} días</button>)}
    </div>
  );

  return (
    <div>
      <header className="mb-5 flex flex-col gap-4 lg:mb-9 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
        <div className="min-w-0">
          <h1 className="font-display text-[32px] font-semibold leading-[1.1] lg:text-5xl">Métricas</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted lg:text-base">Uso del sitio en conjunto, solo cantidades.</p>
        </div>
        <div className="flex-none">{picker}</div>
      </header>
      {err && <Card className="p-4 sm:p-5"><p role="alert" className="text-sm font-medium text-red-700">{err}</p><button type="button" onClick={() => setTick(t => t + 1)} className="mt-3 min-h-11 rounded-full bg-brand px-5 text-sm font-bold text-white">Reintentar</button></Card>}
      {!err && !m && <Loading />}
      {!err && m && (
        <div className="flex flex-col gap-4 lg:gap-6">
          <section aria-label="Resumen" className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <Kpi label="Usuarios registrados" value={m.users.total} tone="lilac" hint={`${m.users.new_today} hoy`} />
            <Kpi label={`Altas en ${days} días`} value={m.users.new_period.current} tone="mint" trend={m.users.new_period} />
            <Kpi label={`Activos en ${days} días`} value={m.activity.active_period.current} tone="mist" trend={m.activity.active_period} />
            <Kpi label="Bebés" value={m.content.babies} tone="peach" hint={`${m.content.babies_pregnancy} en embarazo`} />
            <Kpi label="Hitos" value={m.content.milestones} tone="pink" />
            <Kpi label="Fotos" value={m.content.photos} tone="butter" />
            <Kpi label={`Entradas nuevas (${days} d)`} value={m.content.posts_period.current} tone="mint" trend={m.content.posts_period} />
            <Kpi label="Páginas públicas activas" value={m.content.public_pages} tone="mist" />
          </section>

          <Card className="p-4 sm:p-5">
            <H2>Altas de usuarios</H2>
            <p className="mb-3 mt-1 text-sm text-muted">Nuevas cuentas por día, últimos {days} días.</p>
            {m.users.signups_series.every(s => s.count === 0) ? <p className="rounded-2xl bg-sand p-4 text-sm text-muted">Nadie se registró en este periodo.</p> : <SignupsChart series={m.users.signups_series} />}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
            <Card className="p-4 sm:p-5">
              <H2>Usuarios</H2>
              <dl className="mt-2">
                <Stat label="Nuevos hoy" value={m.users.new_today} />
                <Stat label="Nuevos en 7 días" value={m.users.new_7d} />
                <Stat label="Nuevos en 30 días" value={m.users.new_30d} />
                <Stat label="Con Google" value={m.users.by_method.with_google} />
                <Stat label="Con correo y contraseña" value={m.users.by_method.with_email_login} />
                <Stat label="Dueños de algún diario" value={m.roles.owners} />
                <Stat label="Familiares (editan)" value={m.roles.editors} />
                <Stat label="Familiares (solo ven)" value={m.roles.viewers} />
                <Stat label="Administradores" value={m.users.admins} />
              </dl>
              <p className="mt-2 text-xs text-muted">Una cuenta puede tener varios roles según el bebé.</p>
            </Card>
            <Card className="p-4 sm:p-5">
              <H2>Actividad</H2>
              <dl className="mt-2">
                <Stat label="Activos en 24 horas" value={m.activity.active_1d} />
                <Stat label="Activos en 7 días" value={m.activity.active_7d} />
                <Stat label="Activos en 30 días" value={m.activity.active_30d} />
              </dl>
              <p className="mt-2 text-xs text-muted">«Activo» = entró al diario. Se mide desde que existe este panel; cuentas medidas hasta ahora: {nf.format(m.activity.tracked_users)}.</p>
            </Card>
            <Card className="p-4 sm:p-5">
              <H2>Contenido</H2>
              <dl className="mt-2">
                <Stat label="Controles de salud" value={m.content.checkups} />
                <Stat label="Registros de sueño" value={m.content.sleep_sessions} />
                <Stat label="Entradas de blog publicadas" value={m.content.posts_published} />
                <Stat label="Borradores" value={m.content.posts_draft} />
                <Stat label="Entradas públicas" value={m.content.posts_public} />
                <Stat label="«Me gusta» recibidos" value={m.content.likes} />
              </dl>
            </Card>
            <Card className="p-4 sm:p-5">
              <H2>Eventos y avisos</H2>
              <dl className="mt-2">
                <Stat label="Eventos creados" value={m.events.total} />
                {Object.entries(m.events.by_kind).map(([k, v]) => <Stat key={k} label={`· ${KIND[k] || k}`} value={v} />)}
                <Stat label="Invitados / con respuesta" value={`${nf.format(m.events.guests)} / ${nf.format(m.events.guests_replied)}`} />
                <Stat label="Notificaciones generadas" value={m.notifications.total} />
                <Stat label="Avisos por correo programados" value={m.notifications.reminders} />
                <Stat label="Avisos por correo enviados" value={m.notifications.reminders_sent} />
              </dl>
            </Card>
          </div>

          <Card className="p-4 sm:p-5">
            <H2>Actividad reciente</H2>
            <p className="mb-3 mt-1 text-sm text-muted">Últimos 7 días, por día.</p>
            <div className="-mx-1 overflow-x-auto px-1">
              <table className="w-full text-left text-[13px] sm:text-sm">
                <thead><tr className="border-b border-line text-xs text-muted">
                  <th scope="col" className="py-2 pr-2 font-bold">Día</th>
                  {[['Altas', 'Altas'], ['Activos', 'Usuarios activos (última visita)'], ['Entradas', 'Entradas de blog'], ['Eventos', 'Eventos'], ['Avisos', 'Notificaciones']].map(([t, full]) => <th key={t} scope="col" className="px-1.5 text-right font-bold"><abbr title={full} className="no-underline"><span aria-hidden="true">{t}</span><span className="sr-only">{full}</span></abbr></th>)}
                </tr></thead>
                <tbody>{m.activity.recent_days.map(r => (
                  <tr key={r.date} className="border-b border-line last:border-0">
                    <th scope="row" className="py-2.5 pr-2 font-semibold whitespace-nowrap">{fmtDay(r.date)}</th>
                    {[r.signups, r.active_users, r.blog_posts, r.events, r.notifications].map((v, i) => <td key={i} className={`px-1.5 text-right tabular-nums ${v ? 'font-bold' : 'text-muted'}`}>{v}</td>)}
                  </tr>))}</tbody>
              </table>
            </div>
          </Card>
          <p className="text-xs text-muted">Los datos se actualizan cada minuto. El almacenamiento de fotos aún no se mide: no se registra el tamaño de cada archivo.</p>
        </div>
      )}
    </div>
  );
}
