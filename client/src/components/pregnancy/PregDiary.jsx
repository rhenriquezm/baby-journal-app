import { useRef, useState } from 'react';
import { api, photoSrc, uploadBellyPhoto } from '../../lib/api.js';
import { fmtWeekday, today } from '../../lib/dates.js';
import { MOODS, MOOD_TONE, SYMPTOMS, weekOf } from '../../lib/pregnancy.js';
import { Button, Card, ConfirmModal, ErrorText, Field, H2, Icon, Modal, Pill, inputCls } from '../ui.jsx';

function EntryModal({ baby, e, onClose, onSaved }) {
  const have = e?.symptoms ? e.symptoms.split(', ').filter(Boolean) : [];
  const [f, setF] = useState(e ? { date: e.date, mood: e.mood || '', sy: have.filter(s => SYMPTOMS.includes(s)), extra: have.filter(s => !SYMPTOMS.includes(s)).join(', '), note: e.note || '' } : { date: today(), mood: '', sy: [], extra: '', note: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const tog = (s) => setF({ ...f, sy: f.sy.includes(s) ? f.sy.filter(x => x !== s) : [...f.sy, s] });
  const submit = async (ev) => {
    ev.preventDefault(); setErr('');
    const symptoms = [...f.sy, ...f.extra.split(',').map(x => x.trim()).filter(Boolean)].join(', ');
    if (!f.mood && !symptoms && !f.note.trim()) return setErr('Cuéntanos algo: cómo te sentiste, un síntoma o una nota.');
    setBusy(true);
    try {
      await api(`/babies/${baby.id}/pregnancy/entries${e ? '/' + e.id : ''}`, e ? 'PATCH' : 'POST', { date: f.date, mood: f.mood, symptoms, note: f.note });
      await onSaved(); onClose();
    } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <Modal title={e ? 'Editar entrada' : 'Nueva entrada del diario'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Fecha"><input className={inputCls} type="date" max={today()} value={f.date} onChange={x => setF({ ...f, date: x.target.value })} required /></Field>
        <div>
          <div className="mb-2 text-[13px] font-semibold text-muted">¿Cómo te sientes?</div>
          <div className="flex flex-wrap gap-2">{Object.entries(MOODS).map(([k, v]) => <button type="button" key={k} aria-pressed={f.mood === k} onClick={() => setF({ ...f, mood: f.mood === k ? '' : k })} className={`min-h-10 rounded-full border px-4 text-sm ${f.mood === k ? 'border-brand bg-brand font-bold text-white' : 'border-field bg-white font-semibold'}`}>{v}</button>)}</div>
        </div>
        <div>
          <div className="mb-2 text-[13px] font-semibold text-muted">Síntomas</div>
          <div className="flex flex-wrap gap-2">{SYMPTOMS.map(s => <button type="button" key={s} aria-pressed={f.sy.includes(s)} onClick={() => tog(s)} className={`min-h-10 rounded-full border px-3.5 text-sm ${f.sy.includes(s) ? 'border-brand bg-brand font-bold text-white' : 'border-field bg-white font-semibold'}`}>{s}</button>)}</div>
          <input className={`${inputCls} mt-3`} placeholder="Otros (separados por coma)" value={f.extra} maxLength={120} onChange={x => setF({ ...f, extra: x.target.value })} />
        </div>
        <Field label="Nota (opcional)"><textarea className={`${inputCls} min-h-32 py-3`} value={f.note} maxLength={5000} placeholder="Lo que quieras recordar de hoy…" onChange={x => setF({ ...f, note: x.target.value })} /></Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>Guardar</Button>
      </form>
    </Modal>
  );
}

export default function PregDiary({ baby, d, canEdit, reload }) {
  const [modal, setModal] = useState(null);
  const [del, setDel] = useState(null);
  const [view, setView] = useState(null);
  const [delPhoto, setDelPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [day, setDay] = useState(today());
  const file = useRef(null);
  const due = d.pregnancy.due_date;
  const pick = async (ev) => {
    const f = ev.target.files?.[0]; ev.target.value = '';
    if (!f) return;
    setBusy(true); setErr('');
    try { await uploadBellyPhoto(baby.id, f, day); await reload(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-center justify-between gap-3"><H2>Fotos de la panza</H2>
          {canEdit && <><input ref={file} type="file" accept="image/*" className="sr-only" onChange={pick} aria-label="Elegir foto de la panza" />
            <Button variant="ghost" className="min-h-11 px-5 text-sm" disabled={busy} onClick={() => file.current?.click()}>{busy ? 'Subiendo…' : 'Agregar foto'}</Button></>}
        </div>
        {canEdit && <div className="mt-3 flex items-center gap-3"><label htmlFor="bellyday" className="text-[13px] font-semibold text-muted">Fecha de la foto</label><input id="bellyday" className={`${inputCls} !min-h-10 max-w-[180px]`} type="date" max={today()} value={day} onChange={e => setDay(e.target.value || today())} /></div>}
        <ErrorText>{err}</ErrorText>
        {d.belly.length === 0 ? <p className="mt-3 text-sm text-muted">Una foto por semana permite ver cómo va creciendo la panza. Quedan guardadas solo en tu cuenta.</p> : (
          <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {d.belly.map(p => (
              <button key={p.id} onClick={() => setView(p)} className="group relative aspect-[3/4] overflow-hidden rounded-2xl bg-sand" aria-label={`Foto de la semana ${weekOf(due, p.belly_date)}`}>
                <img src={photoSrc(baby.id, p.id, 'thumb')} alt="" loading="lazy" className="size-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent px-2 pb-1.5 pt-6 text-left text-[12px] font-bold text-white">Sem {weekOf(due, p.belly_date)}</span>
              </button>
            ))}
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between gap-3"><H2>Diario</H2>{canEdit && <Button className="min-h-11 px-5 text-sm" onClick={() => setModal('new')}>Agregar</Button>}</div>
      {d.entries.length === 0 ? <Card className="p-6 text-center text-sm text-muted">Anota cómo te sientes, tus antojos, lo que dijo el doctor… Un día lo vas a querer leer con tu bebé.</Card> : d.entries.map(e => (
        <Card key={e.id} className="p-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-[15px] font-bold">{fmtWeekday(e.date)}</span><span className="text-[13px] text-muted">semana {weekOf(due, e.date)}</span>{e.mood && <Pill tone={MOOD_TONE[e.mood]}>{MOODS[e.mood]}</Pill>}</div>
              {e.symptoms && <div className="mt-2 flex flex-wrap gap-1.5">{e.symptoms.split(', ').filter(Boolean).map(s => <span key={s} className="rounded-full bg-sand px-2.5 py-1 text-[12px] font-semibold text-muted">{s}</span>)}</div>}
              {e.note && <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{e.note}</p>}
            </div>
            {canEdit && <div className="flex flex-none">
              <button aria-label="Editar entrada" onClick={() => setModal(e)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="edit" size={20} /></button>
              <button aria-label="Eliminar entrada" onClick={() => setDel(e)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="trash" size={20} /></button>
            </div>}
          </div>
        </Card>
      ))}

      {view && (
        <Modal title={`Semana ${weekOf(due, view.belly_date)}`} onClose={() => setView(null)}>
          <img src={photoSrc(baby.id, view.id, 'file')} alt={`Panza en la semana ${weekOf(due, view.belly_date)}`} className="max-h-[60vh] w-full rounded-2xl object-contain" />
          <div className="mt-3 flex items-center justify-between gap-3"><span className="text-sm text-muted">{fmtWeekday(view.belly_date)}</span>{canEdit && <button onClick={() => { setDelPhoto(view); setView(null); }} className="min-h-11 text-sm font-bold text-red-700">Eliminar foto</button>}</div>
        </Modal>
      )}
      {modal && <EntryModal baby={baby} e={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSaved={reload} />}
      {del && <ConfirmModal title="Eliminar entrada" onConfirm={async () => { await api(`/babies/${baby.id}/pregnancy/entries/${del.id}`, 'DELETE', {}); await reload(); }} onClose={() => setDel(null)}>¿Eliminar la entrada del {fmtWeekday(del.date)}? No se puede deshacer.</ConfirmModal>}
      {delPhoto && <ConfirmModal title="Eliminar foto" onConfirm={async () => { await api(`/babies/${baby.id}/photos/${delPhoto.id}`, 'DELETE', {}); await reload(); }} onClose={() => setDelPhoto(null)}>¿Eliminar la foto de la semana {weekOf(due, delPhoto.belly_date)}? No se puede deshacer.</ConfirmModal>}
    </div>
  );
}
