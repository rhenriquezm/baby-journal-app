import { useCallback, useEffect, useRef, useState } from 'react';
import { api, photoSrc, uploadEventPhoto } from '../../lib/api.js';
import { fmtDayYear } from '../../lib/dates.js';
import { Button, Card, ConfirmModal, ErrorText, Field, H2, Icon, Modal, inputCls } from '../ui.jsx';

function ShowerModal({ baby, ev, onClose, onSaved }) {
  const [f, setF] = useState(ev ? { title: ev.title, date: ev.date, place: ev.place || '', message: ev.message || '' } : { title: 'Baby shower', date: '', place: '', message: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!f.date) return setErr('Elige la fecha.');
    setBusy(true);
    try {
      await api(`/babies/${baby.id}/events${ev ? '/' + ev.id : ''}`, ev ? 'PATCH' : 'POST', { kind: 'babyshower', title: f.title, date: f.date, place: f.place, message: f.message, theme: 'butter' });
      await onSaved(); onClose();
    } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <Modal title={ev ? 'Editar baby shower' : 'Agregar baby shower'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Nombre"><input className={inputCls} value={f.title} maxLength={160} onChange={e => setF({ ...f, title: e.target.value })} required /></Field>
        <Field label="Fecha"><input className={inputCls} type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} required /></Field>
        <Field label="Lugar (opcional)"><input className={inputCls} value={f.place} maxLength={200} placeholder="Ej: Casa de la abuela" onChange={e => setF({ ...f, place: e.target.value })} /></Field>
        <Field label="Quién lo organizó, regalos, recuerdos (opcional)"><textarea className={`${inputCls} min-h-28 py-3`} value={f.message} maxLength={3000} onChange={e => setF({ ...f, message: e.target.value })} /></Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>Guardar</Button>
      </form>
    </Modal>
  );
}

function Shower({ baby, ev, canEdit, reload }) {
  const input = useRef(null);
  const [open, setOpen] = useState(false);
  const [photos, setPhotos] = useState(null);
  const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const [view, setView] = useState(null); const [delPhoto, setDelPhoto] = useState(null);
  const [edit, setEdit] = useState(false); const [del, setDel] = useState(false);
  const loadPhotos = useCallback(() => api(`/babies/${baby.id}/events/${ev.id}`).then(r => setPhotos(r.photos)).catch(() => setPhotos([])), [baby.id, ev.id]);
  useEffect(() => { if (open) loadPhotos(); }, [open, loadPhotos]);
  const pick = async (e) => {
    const files = [...(e.target.files || [])].slice(0, 30); e.target.value = '';
    if (!files.length) return;
    setErr(''); const failed = [];
    for (let i = 0; i < files.length; i++) {
      setBusy(`Subiendo foto ${i + 1} de ${files.length}…`);
      try { await uploadEventPhoto(baby.id, files[i], ev.id); } catch (x) { failed.push(x.message); }
    }
    setBusy(''); if (failed.length) setErr(`${failed.length} foto(s) no se pudieron subir: ${failed[0]}`);
    await loadPhotos(); await reload();
  };
  return (
    <Card className="overflow-hidden">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3.5 p-4 text-left">
        {ev.cover ? <img src={photoSrc(baby.id, ev.cover, 'thumb')} alt="" loading="lazy" className="size-16 flex-none rounded-2xl bg-sand object-cover" /> : <div className="flex size-16 flex-none items-center justify-center rounded-2xl bg-butter text-butter-ink"><Icon name="gift" size={26} /></div>}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16px] font-bold">{ev.title}</div>
          <div className="text-[13px] text-muted">{fmtDayYear(ev.date)}{ev.place ? ` · ${ev.place}` : ''}</div>
          <div className="text-[12px] text-muted">{ev.photos} {ev.photos === 1 ? 'foto' : 'fotos'}</div>
        </div>
        <span aria-hidden="true" className={`text-xl text-field transition-transform ${open ? 'rotate-90' : ''}`}>›</span>
      </button>
      {open && (
        <div className="border-t border-line px-4 pb-4 pt-3">
          {ev.message && <p className="mb-3 whitespace-pre-line text-[14px] leading-relaxed text-ink/85">{ev.message}</p>}
          {canEdit && <div className="mb-2 flex flex-wrap items-center gap-x-4">
            <input ref={input} type="file" accept="image/*" multiple className="sr-only" onChange={pick} aria-label="Elegir fotos del baby shower" />
            <Button className="min-h-11 px-5 text-sm" disabled={!!busy} onClick={() => input.current?.click()}>{busy || 'Subir fotos'}</Button>
            <button onClick={() => setEdit(true)} className="min-h-11 text-sm font-bold text-brand">Editar</button>
            <button onClick={() => setDel(true)} className="min-h-11 text-sm font-semibold text-red-700">Eliminar</button>
          </div>}
          <ErrorText>{err}</ErrorText>
          {photos === null ? <div className="py-3 text-sm text-muted">Cargando…</div> : photos.length === 0 ? <p className="py-2 text-sm text-muted">Aún no hay fotos.</p> : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((pid, i) => <button key={pid} onClick={() => setView(i)} aria-label={`Ver foto ${i + 1}`} className="aspect-square overflow-hidden rounded-2xl bg-sand"><img src={photoSrc(baby.id, pid, 'thumb')} alt="" loading="lazy" className="size-full object-cover" /></button>)}
            </div>
          )}
        </div>
      )}
      {view != null && photos?.[view] && (
        <Modal title={`Foto ${view + 1} de ${photos.length}`} onClose={() => setView(null)}>
          <img src={photoSrc(baby.id, photos[view], 'file')} alt={`Foto ${view + 1} de ${ev.title}`} className="max-h-[60vh] w-full rounded-2xl bg-sand object-contain" />
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex gap-2">
              <button disabled={view === 0} onClick={() => setView(view - 1)} aria-label="Foto anterior" className="flex size-11 items-center justify-center rounded-full border border-field bg-white disabled:opacity-40"><Icon name="back" size={20} /></button>
              <button disabled={view >= photos.length - 1} onClick={() => setView(view + 1)} aria-label="Foto siguiente" className="flex size-11 items-center justify-center rounded-full border border-field bg-white disabled:opacity-40"><Icon name="back" size={20} className="rotate-180" /></button>
            </div>
            {canEdit && <button onClick={() => setDelPhoto(photos[view])} className="min-h-11 text-sm font-bold text-red-700">Eliminar foto</button>}
          </div>
        </Modal>
      )}
      {delPhoto && <ConfirmModal title="Eliminar foto" onConfirm={async () => { await api(`/babies/${baby.id}/photos/${delPhoto}`, 'DELETE'); setView(null); await loadPhotos(); await reload(); }} onClose={() => setDelPhoto(null)}>¿Eliminar esta foto? No se puede deshacer.</ConfirmModal>}
      {edit && <ShowerModal baby={baby} ev={ev} onClose={() => setEdit(false)} onSaved={reload} />}
      {del && <ConfirmModal title="Eliminar baby shower" onConfirm={async () => { await api(`/babies/${baby.id}/events/${ev.id}`, 'DELETE', {}); await reload(); }} onClose={() => setDel(false)}>¿Eliminar «{ev.title}» con sus {ev.photos} fotos? No se puede deshacer.</ConfirmModal>}
    </Card>
  );
}

export default function PregShowers({ baby, canEdit }) {
  const [list, setList] = useState(null);
  const [modal, setModal] = useState(false);
  const load = useCallback(() => api(`/babies/${baby.id}/events?kind=babyshower`).then(setList).catch(() => setList([])), [baby.id]);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><H2>Baby shower</H2><div className="text-[13px] text-muted">Los que se han hecho, con sus fotos</div></div>
        {canEdit && <Button className="min-h-11 px-5 text-sm" onClick={() => setModal(true)}>Agregar baby shower</Button>}
      </div>
      {list === null ? <div className="py-10 text-center text-muted">Cargando…</div> : list.length === 0 ? (
        <Card className="p-7 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-butter text-butter-ink"><Icon name="gift" size={28} /></div>
          <p className="mx-auto max-w-sm text-muted">Registra cada baby shower que se haga (puede haber varios: de la familia, del trabajo, de amigas) y guarda aquí sus fotos.</p>
        </Card>
      ) : list.map(e => <Shower key={e.id} baby={baby} ev={e} canEdit={canEdit} reload={load} />)}
      {modal && <ShowerModal baby={baby} onClose={() => setModal(false)} onSaved={load} />}
    </div>
  );
}
