import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, photoSrc, uploadEventPhoto } from '../lib/api.js';
import { fmtDayYear, fmtLong, fmtWeekday, today } from '../lib/dates.js';
import { STATUS, STATUS_TONE, THEMES, parseGuests } from '../lib/events.js';
import { useApp } from '../lib/store.jsx';
import { Button, Card, ConfirmModal, ErrorText, Field, H2, Icon, Modal, PageHeader, Pill, inputCls } from '../components/ui.jsx';

/* ───────────── Formulario de la invitación ───────────── */
function EventModal({ baby, ev, onClose, onSaved }) {
  const [f, setF] = useState(ev ? { title: ev.title, date: ev.date, time: ev.time || '', place: ev.place || '', address: ev.address || '', message: ev.message || '', theme: ev.theme, rsvp_deadline: ev.rsvp_deadline || '' }
    : { title: `Cumpleaños de ${baby.name}`, date: '', time: '', place: '', address: '', message: `¡Vamos a celebrar el cumpleaños de ${baby.name}! Nos encantaría que nos acompañaras.`, theme: 'pink', rsvp_deadline: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const th = THEMES[f.theme];
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!f.date) return setErr('Elige la fecha de la fiesta.');
    setBusy(true);
    try {
      const body = { kind: 'cumpleanos', title: f.title, date: f.date, time: f.time, place: f.place, address: f.address, message: f.message, theme: f.theme, rsvp_deadline: f.rsvp_deadline || '' };
      const r = await api(`/babies/${baby.id}/events${ev ? '/' + ev.id : ''}`, ev ? 'PATCH' : 'POST', body);
      await onSaved(r.id); onClose();
    } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <Modal title={ev ? 'Editar invitación' : 'Nueva invitación'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <div className="rounded-[20px] p-4 text-center" style={{ background: th.bg, color: th.ink }}>
          <div className="text-[11px] font-bold uppercase tracking-[0.1em]">Así se ve el encabezado</div>
          <div className="mt-1 font-display text-2xl font-semibold leading-tight">{f.title || 'Título'}</div>
        </div>
        <div>
          <div className="mb-2 text-[13px] font-semibold text-muted">Color</div>
          <div className="flex flex-wrap gap-2.5">{Object.entries(THEMES).map(([k, t]) => <button type="button" key={k} aria-pressed={f.theme === k} aria-label={t.label} title={t.label} onClick={() => setF({ ...f, theme: k })} className={`size-11 rounded-full border-2 ${f.theme === k ? 'border-brand ring-2 ring-brand/30' : 'border-white shadow-[0_0_0_1px_var(--color-line)]'}`} style={{ background: t.bg }} />)}</div>
        </div>
        <Field label="Título"><input className={inputCls} value={f.title} maxLength={160} onChange={e => setF({ ...f, title: e.target.value })} required /></Field>
        <div className="grid grid-cols-[1fr_auto] gap-3.5">
          <Field label="Fecha"><input className={inputCls} type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} required /></Field>
          <Field label="Hora (opcional)"><input className={`${inputCls} w-[132px]`} type="time" value={f.time} onChange={e => setF({ ...f, time: e.target.value })} /></Field>
        </div>
        <Field label="Lugar (opcional)"><input className={inputCls} value={f.place} maxLength={200} placeholder="Ej: Casa de los abuelos" onChange={e => setF({ ...f, place: e.target.value })} /></Field>
        <Field label="Dirección o cómo llegar (opcional)"><input className={inputCls} value={f.address} maxLength={300} onChange={e => setF({ ...f, address: e.target.value })} /></Field>
        <Field label="Mensaje para tus invitados"><textarea className={`${inputCls} min-h-32 py-3`} value={f.message} maxLength={3000} onChange={e => setF({ ...f, message: e.target.value })} /></Field>
        <Field label="Confirmar antes de (opcional)"><input className={inputCls} type="date" value={f.rsvp_deadline} onChange={e => setF({ ...f, rsvp_deadline: e.target.value })} /></Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>Guardar</Button>
      </form>
    </Modal>
  );
}

/* ───────────── Lista de eventos ───────────── */
function List({ baby, canEdit }) {
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [modal, setModal] = useState(false);
  const load = useCallback(() => api(`/babies/${baby.id}/events?kind=cumpleanos`).then(setList).catch(() => setList([])), [baby.id]);
  useEffect(() => { setList(null); load(); }, [load]);
  useEffect(() => { window.addEventListener('rsvp-update', load); return () => window.removeEventListener('rsvp-update', load); }, [load]);
  return (
    <div>
      <PageHeader title="Cumpleaños" subtitle={`Invitaciones y recuerdos de las fiestas de ${baby.name}`}>
        {canEdit && <Button className="hidden sm:block" onClick={() => setModal(true)}>Nueva invitación</Button>}
      </PageHeader>
      {canEdit && <Button className="mb-5 w-full sm:hidden" onClick={() => setModal(true)}>Nueva invitación</Button>}
      {list === null ? <div className="py-16 text-center text-muted">Cargando…</div> : list.length === 0 ? (
        <Card className="p-8 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-pink text-pink-ink"><Icon name="gift" size={28} /></div>
          <H2>Aún no hay fiestas</H2>
          <p className="mx-auto mt-2 max-w-sm text-muted">Crea la invitación, envíala por correo a quien quieras y recibe sus confirmaciones. Después de la fiesta, sube aquí las fotos.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map(e => {
            const th = THEMES[e.theme] || THEMES.pink, past = e.date < today();
            return (
              <button key={e.id} onClick={() => nav(`/cumpleanos/${e.id}`)} className="overflow-hidden rounded-[22px] border border-line bg-white text-left shadow-[0_10px_28px_-16px_rgba(110,90,190,0.4)] transition-transform hover:-translate-y-0.5">
                <div className="px-5 py-5" style={{ background: th.bg, color: th.ink }}>
                  <div className="text-[11px] font-bold uppercase tracking-[0.1em]">{past ? 'Ya pasó' : 'Próximamente'}</div>
                  <div className="mt-1 font-display text-2xl font-semibold leading-tight">{e.title}</div>
                  <div className="mt-2 text-sm font-semibold">{fmtDayYear(e.date)}{e.time ? ` · ${e.time} h` : ''}</div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 px-5 py-3.5 text-[13px] text-muted">
                  <span><b className="text-ink">{e.yes}</b> {e.yes === 1 ? 'persona confirmada' : 'personas confirmadas'}</span>
                  <span>{e.pending} sin respuesta</span>
                  <span>{e.photos} {e.photos === 1 ? 'foto' : 'fotos'}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
      {modal && <EventModal baby={baby} onClose={() => setModal(false)} onSaved={(id) => nav(`/cumpleanos/${id}`)} />}
    </div>
  );
}

/* ───────────── Invitados ───────────── */
function Guests({ baby, id, d, canEdit, reload }) {
  const [one, setOne] = useState({ name: '', email: '' });
  const [bulk, setBulk] = useState(''); const [showBulk, setShowBulk] = useState(false);
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(null);
  const url = `/babies/${baby.id}/events/${id}`;
  const add = async (guests) => {
    setErr(''); setMsg(''); setBusy(true);
    try { const r = await api(`${url}/guests`, 'POST', { guests }); setMsg(`${r.added} ${r.added === 1 ? 'invitado agregado' : 'invitados agregados'}${r.duplicated ? ` · ${r.duplicated} ya estaban` : ''}.`); await reload(); return true; }
    catch (e) { setErr(e.message); return false; } finally { setBusy(false); }
  };
  const addOne = async (e) => { e.preventDefault(); const em = one.email.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(em)) return setErr('Escribe un correo válido.'); if (await add([{ name: one.name.trim() || em.split('@')[0], email: em }])) setOne({ name: '', email: '' }); };
  const parsed = parseGuests(bulk);
  const send = async (ids) => {
    setErr(''); setMsg(''); setBusy(true);
    try { const r = await api(`${url}/invite`, 'POST', ids ? { guest_ids: ids } : {}); setMsg(`Enviamos ${r.sent} ${r.sent === 1 ? 'invitación' : 'invitaciones'}.${r.failed.length ? ` No se pudo enviar a: ${r.failed.join(', ')}.` : ''}`); await reload(); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const copyLink = async (x) => {
    setErr(''); setMsg('');
    try { const r = await api(`${url}/guests/${x.id}/link`); await navigator.clipboard.writeText(r.url); setMsg(`Copiamos el enlace de ${x.name}. Puedes pegarlo en WhatsApp o donde quieras.`); } catch (e) { setErr('No se pudo copiar el enlace.'); }
  };
  const g = d.guests, notInvited = g.filter(x => !x.invited).length;
  const count = (s) => g.filter(x => x.status === s).length;
  const people = g.filter(x => x.status === 'yes').reduce((a, x) => a + x.party_size, 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[[people, 'personas confirmadas', 'mint'], [count('maybe'), 'quizás', 'butter'], [count('no'), 'no pueden', 'pink'], [count('pending'), 'sin respuesta', 'sand']].map(([n, l, t]) => (
          <Card key={l} className="p-3.5"><div className="text-[26px] font-semibold leading-tight">{n}</div><div className="text-[12px] font-semibold text-muted">{l}</div></Card>
        ))}
      </div>

      {canEdit && <Card className="p-5">
        <H2 className="mb-3">Agregar invitados</H2>
        <form onSubmit={addOne} className="grid gap-3 sm:grid-cols-[1fr_1.3fr_auto]">
          <input className={inputCls} placeholder="Nombre" aria-label="Nombre del invitado" value={one.name} maxLength={120} onChange={e => setOne({ ...one, name: e.target.value })} />
          <input className={inputCls} type="email" placeholder="Correo" aria-label="Correo del invitado" value={one.email} onChange={e => setOne({ ...one, email: e.target.value })} required />
          <Button disabled={busy} className="sm:px-6">Agregar</Button>
        </form>
        <button type="button" onClick={() => setShowBulk(!showBulk)} className="mt-3 min-h-11 text-sm font-bold text-brand">{showBulk ? 'Ocultar' : 'Pegar varios a la vez'}</button>
        {showBulk && <div className="mt-1">
          <textarea className={`${inputCls} min-h-32 py-3`} value={bulk} onChange={e => setBulk(e.target.value)} placeholder={'Una persona por línea:\nAna Pérez, ana@correo.com\nJuan <juan@correo.com>\nmaria@correo.com'} aria-label="Lista de invitados" />
          <div className="mt-2 flex items-center justify-between gap-3"><span className="text-[13px] text-muted">{parsed.length ? `${parsed.length} ${parsed.length === 1 ? 'invitado detectado' : 'invitados detectados'}` : 'Aún no detectamos correos.'}</span>
            <Button variant="ghost" className="min-h-11 px-5 text-sm" disabled={!parsed.length || busy} onClick={async () => { if (await add(parsed)) { setBulk(''); setShowBulk(false); } }}>Agregar {parsed.length || ''}</Button></div>
        </div>}
      </Card>}

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <H2>Invitados</H2>
          {canEdit && g.length > 0 && <Button className="min-h-11 px-5 text-sm" disabled={busy || !notInvited} onClick={() => send(null)}>{notInvited ? `Enviar invitación a ${notInvited}` : 'Todos invitados'}</Button>}
        </div>
        {msg && <p role="status" className="mt-3 rounded-2xl bg-mint/60 px-3.5 py-2.5 text-[14px] font-semibold text-mint-ink">{msg}</p>}
        <div className="mt-2"><ErrorText>{err}</ErrorText></div>
        {g.length === 0 ? <p className="py-4 text-sm text-muted">Agrega a quienes quieras invitar. Cada uno recibirá un enlace propio para confirmar.</p> : (
          <ul className="mt-1 divide-y divide-line">{g.map(x => (
            <li key={x.id} className="flex items-start gap-3 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-[15px] font-bold">{x.name}</span><Pill tone={STATUS_TONE[x.status]}>{STATUS[x.status]}{x.status === 'yes' && x.party_size > 1 ? ` · ${x.party_size}` : ''}</Pill></div>
                <div className="mt-0.5 break-all text-[13px] text-muted">{x.email}</div>
                {!x.invited && <div className="text-[12px] font-semibold text-muted">Aún sin invitación</div>}
                {x.reply_note && <p className="mt-1.5 rounded-xl bg-sand/70 px-3 py-2 text-[14px] leading-snug">“{x.reply_note}”</p>}
              </div>
              {canEdit && <div className="flex flex-none">
                <button aria-label={`${x.invited ? 'Reenviar' : 'Enviar'} invitación a ${x.name}`} title={x.invited ? 'Reenviar invitación' : 'Enviar invitación'} disabled={busy} onClick={() => send([x.id])} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand disabled:opacity-40"><Icon name="bell" size={20} /></button>
                <button aria-label={`Copiar el enlace de ${x.name}`} title="Copiar su enlace personal" onClick={() => copyLink(x)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="copy" size={20} /></button>
                <button aria-label={`Quitar a ${x.name}`} onClick={() => setDel(x)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="trash" size={20} /></button>
              </div>}
            </li>))}</ul>
        )}
      </Card>
      {del && <ConfirmModal title="Quitar invitado" confirmLabel="Quitar" busyLabel="Quitando…" onConfirm={async () => { await api(`${url}/guests/${del.id}`, 'DELETE', {}); await reload(); }} onClose={() => setDel(null)}>¿Quitar a {del.name} de la lista? Su enlace de confirmación dejará de funcionar.</ConfirmModal>}
    </div>
  );
}

/* ───────────── Fotos de la fiesta ───────────── */
function Photos({ baby, id, d, canEdit, reload }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const [view, setView] = useState(null); const [del, setDel] = useState(null);
  const pick = async (e) => {
    const files = [...(e.target.files || [])].slice(0, 30); e.target.value = '';
    if (!files.length) return;
    setErr(''); const failed = [];
    for (let i = 0; i < files.length; i++) {
      setBusy(`Subiendo foto ${i + 1} de ${files.length}…`);
      try { await uploadEventPhoto(baby.id, files[i], id); } catch (x) { failed.push(x.message); }
    }
    setBusy(''); if (failed.length) setErr(`${failed.length} foto(s) no se pudieron subir: ${failed[0]}`);
    await reload();
  };
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><H2>Fotos de la fiesta</H2><div className="text-[13px] text-muted">{d.photos.length} {d.photos.length === 1 ? 'foto' : 'fotos'} · solo tú y quienes tienen acceso al diario</div></div>
        {canEdit && <><input ref={input} type="file" accept="image/*" multiple className="sr-only" onChange={pick} aria-label="Elegir fotos de la fiesta" />
          <Button className="min-h-11 px-5 text-sm" disabled={!!busy} onClick={() => input.current?.click()}>{busy || 'Subir fotos'}</Button></>}
      </div>
      <div className="mt-2"><ErrorText>{err}</ErrorText></div>
      {d.photos.length === 0 ? <p className="py-5 text-sm text-muted">Cuando pase la fiesta, sube aquí las fotos para guardarlas junto al diario.</p> : (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
          {d.photos.map((pid, i) => (
            <button key={pid} onClick={() => setView(i)} aria-label={`Ver foto ${i + 1}`} className="aspect-square overflow-hidden rounded-2xl bg-sand"><img src={photoSrc(baby.id, pid, 'thumb')} alt="" loading="lazy" className="size-full object-cover" /></button>
          ))}
        </div>
      )}
      {view != null && d.photos[view] && (
        <Modal title={`Foto ${view + 1} de ${d.photos.length}`} onClose={() => setView(null)}>
          <img src={photoSrc(baby.id, d.photos[view], 'file')} alt={`Foto ${view + 1} de la fiesta`} className="max-h-[60vh] w-full rounded-2xl bg-sand object-contain" />
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex gap-2">
              <button disabled={view === 0} onClick={() => setView(view - 1)} aria-label="Foto anterior" className="flex size-11 items-center justify-center rounded-full border border-field bg-white disabled:opacity-40"><Icon name="back" size={20} /></button>
              <button disabled={view >= d.photos.length - 1} onClick={() => setView(view + 1)} aria-label="Foto siguiente" className="flex size-11 items-center justify-center rounded-full border border-field bg-white disabled:opacity-40"><Icon name="back" size={20} className="rotate-180" /></button>
            </div>
            {canEdit && <button onClick={() => setDel(d.photos[view])} className="min-h-11 text-sm font-bold text-red-700">Eliminar foto</button>}
          </div>
        </Modal>
      )}
      {del && <ConfirmModal title="Eliminar foto" onConfirm={async () => { await api(`/babies/${baby.id}/photos/${del}`, 'DELETE'); setView(null); await reload(); }} onClose={() => setDel(null)}>¿Eliminar esta foto de la fiesta? No se puede deshacer.</ConfirmModal>}
    </Card>
  );
}

/* ───────────── Detalle ───────────── */
function Detail({ baby, canEdit }) {
  const { id } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState(undefined);
  const [tab, setTab] = useState('invitacion');
  const [edit, setEdit] = useState(false); const [del, setDel] = useState(false);
  const load = useCallback(() => api(`/babies/${baby.id}/events/${id}`).then(setD).catch(() => setD(null)), [baby.id, id]);
  useEffect(() => { setD(undefined); load(); }, [load]);
  useEffect(() => { window.addEventListener('rsvp-update', load); return () => window.removeEventListener('rsvp-update', load); }, [load]);
  if (d === undefined) return <div className="py-16 text-center text-muted">Cargando…</div>;
  if (d === null) return <Card className="mx-auto max-w-md p-7 text-center"><H2>No encontramos esta fiesta</H2><Link to="/cumpleanos" className="mt-4 inline-block min-h-11 font-bold text-brand">Volver a Cumpleaños</Link></Card>;
  const e = d.event, th = THEMES[e.theme] || THEMES.pink;
  const TABS = [['invitacion', 'Invitación'], ['invitados', `Invitados · ${d.guests.length}`], ['fotos', `Fotos · ${d.photos.length}`]];
  return (
    <div>
      <Link to="/cumpleanos" className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-brand"><Icon name="back" size={18} />Cumpleaños</Link>
      <div role="tablist" aria-label="Secciones" className="mb-5 flex gap-2 overflow-x-auto py-1.5 [scrollbar-width:none]">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-10 flex-none rounded-full border px-4 text-sm font-bold ${tab === k ? 'border-brand bg-brand text-white' : 'border-line bg-white text-muted hover:bg-sand'}`}>{l}</button>)}
      </div>

      {tab === 'invitacion' && (
        <div className="mx-auto max-w-md space-y-4 lg:mx-0">
          <div className="overflow-hidden rounded-[28px] border border-white p-7 text-center shadow-[0_20px_44px_-24px_rgba(110,90,190,0.55)]" style={{ background: th.bg, color: th.ink }}>
            <div className="text-xs font-bold uppercase tracking-[0.12em]">Estás invitado</div>
            <h1 className="mt-3 font-display text-[32px] font-semibold leading-[1.1]">{e.title}</h1>
            <div className="mt-5 inline-block rounded-full bg-white px-5 py-2 text-[15px] font-bold">{fmtLong(e.date)}{e.time ? ` · ${e.time} h` : ''}</div>
            {(e.place || e.address) && <div className="mt-3 text-[15px] font-semibold">{[e.place, e.address].filter(Boolean).join(' · ')}</div>}
          </div>
          {e.message && <p className="whitespace-pre-line px-2 text-center text-[16px] leading-relaxed">{e.message}</p>}
          {e.rsvp_deadline && <p className="text-center text-[13px] text-muted">Se puede confirmar hasta el {fmtLong(e.rsvp_deadline).toLowerCase()}.</p>}
          <p className="px-2 text-center text-[13px] leading-snug text-muted">Así llega por correo, con un botón «Confirmar asistencia» distinto para cada invitado. Las respuestas aparecen en la pestaña Invitados.</p>
          {canEdit && <div className="flex flex-wrap justify-center gap-x-5"><button onClick={() => setEdit(true)} className="min-h-11 text-sm font-bold text-brand">Editar invitación</button><button onClick={() => setDel(true)} className="min-h-11 text-sm font-semibold text-red-700">Eliminar fiesta</button></div>}
        </div>
      )}
      {tab === 'invitados' && <Guests baby={baby} id={id} d={d} canEdit={canEdit} reload={load} />}
      {tab === 'fotos' && <Photos baby={baby} id={id} d={d} canEdit={canEdit} reload={load} />}

      {edit && <EventModal baby={baby} ev={e} onClose={() => setEdit(false)} onSaved={load} />}
      {del && <ConfirmModal title="Eliminar fiesta" onConfirm={async () => { await api(`/babies/${baby.id}/events/${e.id}`, 'DELETE', {}); nav('/cumpleanos'); }} onClose={() => setDel(false)}>¿Eliminar «{e.title}» con sus invitados y las {d.photos.length} fotos? Los enlaces de confirmación dejarán de funcionar. No se puede deshacer.</ConfirmModal>}
    </div>
  );
}

export default function Cumpleanos() {
  const { baby, canEdit } = useApp();
  const { id } = useParams();
  if (!baby) return null;
  return id ? <Detail baby={baby} canEdit={canEdit} /> : <List baby={baby} canEdit={canEdit} />;
}
