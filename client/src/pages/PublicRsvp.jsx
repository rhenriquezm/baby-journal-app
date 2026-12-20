import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { fmtLong } from '../lib/dates.js';
import { THEMES } from '../lib/events.js';
import { Doodles, LogoMark } from '../components/Brand.jsx';
import { ErrorText, inputCls } from '../components/ui.jsx';

const CHOICES = [['yes', 'Sí, ahí estaré'], ['maybe', 'Quizás'], ['no', 'No podré ir']];

export default function PublicRsvp() {
  const { token } = useParams();
  const [d, setD] = useState(undefined);        // undefined = cargando · null = no existe
  const [f, setF] = useState({ status: '', party_size: 1, note: '' });
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Invitación';
    api(`/rsvp/${token}`).then(r => { setD(r); setF({ status: r.guest.status === 'pending' ? '' : r.guest.status, party_size: r.guest.party_size || 1, note: r.guest.note || '' }); setDone(r.guest.status !== 'pending'); }).catch(() => setD(null));
  }, [token]);

  if (d === undefined) return null;
  if (d === null) return <div className="flex min-h-screen items-center justify-center bg-cream p-6 text-center"><div><LogoMark size={56} /><h1 className="mt-4 font-display text-2xl font-semibold">Invitación no encontrada</h1><p className="mt-2 text-muted">El enlace no es válido. Pídele a quien te invitó que lo envíe de nuevo.</p></div></div>;

  const th = THEMES[d.event.theme] || THEMES.pink;
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!f.status) return setErr('Elige una opción.');
    setBusy(true);
    try { await api(`/rsvp/${token}`, 'POST', { status: f.status, party_size: f.status === 'no' ? 1 : f.party_size, note: f.note }); setDone(true); } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  const first = d.guest.name.split(' ')[0];

  return (
    <div className="min-h-screen px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-md">
        <div className="mb-4 flex items-center justify-center gap-2 text-sm font-bold text-lilac-ink"><LogoMark size={28} />Diario de mi bebé</div>
        <div className="relative overflow-hidden rounded-[28px] border border-white p-7 text-center shadow-[0_20px_44px_-24px_rgba(110,90,190,0.55)]" style={{ background: th.bg, color: th.ink }}>
          <Doodles className="absolute right-2 top-2 h-16 w-20 opacity-70" />
          <div className="text-xs font-bold uppercase tracking-[0.12em]">Estás invitado, {first}</div>
          <h1 className="mt-3 font-display text-[34px] font-semibold leading-[1.1]">{d.event.title}</h1>
          <div className="mt-5 inline-block rounded-full bg-white px-5 py-2 text-[15px] font-bold">{fmtLong(d.event.date)}{d.event.time ? ` · ${d.event.time} h` : ''}</div>
          {(d.event.place || d.event.address) && <div className="mt-3 text-[15px] font-semibold">{[d.event.place, d.event.address].filter(Boolean).join(' · ')}</div>}
        </div>

        {d.event.message && <p className="mt-6 whitespace-pre-line px-2 text-center text-[16px] leading-relaxed text-ink">{d.event.message}</p>}

        <div className="mt-6 rounded-[24px] border border-line bg-white p-5 shadow-[0_10px_28px_-16px_rgba(110,90,190,0.4)]">
          {done ? (
            <div className="text-center" role="status">
              <div className="font-display text-2xl font-semibold">{f.status === 'yes' ? '¡Gracias por confirmar!' : f.status === 'maybe' ? '¡Gracias por avisar!' : 'Gracias por avisarnos'}</div>
              <p className="mt-2 text-muted">{f.status === 'yes' ? `Te esperamos${f.party_size > 1 ? ` a ti y a ${f.party_size - 1} ${f.party_size === 2 ? 'acompañante' : 'acompañantes'}` : ''}.` : f.status === 'maybe' ? 'Quedó registrado como «quizás». Puedes cambiarlo cuando lo sepas.' : 'Lamentamos que no puedas venir. Puedes cambiar tu respuesta si algo cambia.'}</p>
              {!d.closed && <button onClick={() => setDone(false)} className="mt-4 min-h-11 text-sm font-bold text-brand">Cambiar mi respuesta</button>}
            </div>
          ) : d.closed ? (
            <p className="text-center text-muted">El plazo para confirmar ya terminó. Si aún quieres avisar, escríbele directamente a quien te invitó.</p>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              <div className="text-center font-display text-xl font-semibold">¿Vas a poder asistir?</div>
              <div className="grid gap-2.5">
                {CHOICES.map(([k, l]) => <button type="button" key={k} aria-pressed={f.status === k} onClick={() => setF({ ...f, status: k })} className={`min-h-12 rounded-full border px-4 text-[15px] ${f.status === k ? 'border-brand bg-brand font-bold text-white' : 'border-field bg-white font-semibold'}`}>{l}</button>)}
              </div>
              {(f.status === 'yes' || f.status === 'maybe') && (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-sand/70 px-4 py-3">
                  <div><div className="text-[15px] font-semibold">¿Cuántas personas?</div><div className="text-[12px] text-muted">Contándote a ti</div></div>
                  <div className="flex items-center gap-3">
                    <button type="button" aria-label="Una persona menos" disabled={f.party_size <= 1} onClick={() => setF({ ...f, party_size: f.party_size - 1 })} className="flex size-11 items-center justify-center rounded-full border border-field bg-white text-xl font-bold disabled:opacity-40">−</button>
                    <span className="w-6 text-center text-xl font-semibold tabular-nums">{f.party_size}</span>
                    <button type="button" aria-label="Una persona más" disabled={f.party_size >= 10} onClick={() => setF({ ...f, party_size: f.party_size + 1 })} className="flex size-11 items-center justify-center rounded-full border border-field bg-white text-xl font-bold disabled:opacity-40">+</button>
                  </div>
                </div>
              )}
              {f.status && <label className="block"><span className="mb-2 block text-[13px] font-semibold text-muted">Un mensaje (opcional)</span><textarea className={`${inputCls} min-h-24 py-3`} maxLength={500} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} placeholder="Alergias, un cariño para el cumpleañero…" /></label>}
              <ErrorText>{err}</ErrorText>
              <button disabled={busy || !f.status} className="min-h-12 w-full rounded-full bg-brand px-6 text-base font-bold text-white shadow-[0_8px_18px_-8px_rgba(90,103,216,0.7)] hover:bg-brand-dark disabled:opacity-50">{busy ? 'Enviando…' : 'Enviar respuesta'}</button>
              {d.event.rsvp_deadline && <p className="text-center text-[12px] text-muted">Puedes responder hasta el {fmtLong(d.event.rsvp_deadline).toLowerCase()}.</p>}
            </form>
          )}
        </div>
        <p className="mt-6 text-center text-xs text-muted">Invitación de la familia de {d.baby.name}</p>
      </div>
    </div>
  );
}
