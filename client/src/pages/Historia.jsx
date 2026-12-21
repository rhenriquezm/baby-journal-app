import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, uploadRelativePhoto } from '../lib/api.js';
import { fmtLong } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import FamilyTree from '../components/FamilyTree.jsx';
import { AMBIGUOUS, PersonAvatar } from '../components/PersonAvatar.jsx';
import { Button, Card, ConfirmModal, ErrorText, Field, H2, Icon, Modal, PageHeader, Pill, inputCls } from '../components/ui.jsx';

const REL = {
  madre: 'Madre', padre: 'Padre',
  abuela_materna: 'Abuela materna', abuelo_materno: 'Abuelo materno', abuela_paterna: 'Abuela paterna', abuelo_paterno: 'Abuelo paterno',
  hermano: 'Hermano/a', tio: 'Tío/a', padrino: 'Padrino', madrina: 'Madrina', otro: 'Otro familiar',
};
const GROUPS = [
  ['Hermanos, tíos y más', ['hermano', 'tio', 'padrino', 'madrina', 'otro']],
];
const comma = (v) => String(v).replace('.', ',');
const num = (v) => v === '' ? null : Number(String(v).replace(',', '.'));

const DATO_TONE = { peach: 'bg-peach text-peach-ink', mint: 'bg-mint text-mint-ink', lilac: 'bg-lilac text-lilac-ink', pink: 'bg-pink text-pink-ink' };
function Dato({ label, tone = 'peach', children }) {
  return (
    <div className={`min-w-0 rounded-2xl p-3.5 ${DATO_TONE[tone]}`}>
      <div className="text-xs font-bold opacity-80">{label}</div>
      <div className="mt-0.5 break-words font-display text-xl font-semibold text-ink">{children}</div>
    </div>
  );
}

function BirthModal({ baby, birth, onClose, onSaved }) {
  const [f, setF] = useState({
    birth_place: birth.birth_place || '', birth_time: birth.birth_time || '',
    weight_kg: birth.birth_weight_g ? comma(birth.birth_weight_g / 1000) : '',
    birth_length_cm: birth.birth_length_cm ? comma(birth.birth_length_cm) : '', birth_head_cm: birth.birth_head_cm ? comma(birth.birth_head_cm) : '',
    birth_gestation_weeks: birth.birth_gestation_weeks ?? '', birth_notes: birth.birth_notes || '',
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const dec = { className: inputCls, type: 'text', inputMode: 'decimal' };
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const kg = num(f.weight_kg);
    try {
      await api(`/babies/${baby.id}/birth`, 'PUT', {
        birth_place: f.birth_place || null, birth_time: f.birth_time || null,
        birth_weight_g: kg == null ? null : Math.round(kg * 1000),
        birth_length_cm: num(f.birth_length_cm), birth_head_cm: num(f.birth_head_cm),
        birth_gestation_weeks: f.birth_gestation_weeks === '' ? null : Number(f.birth_gestation_weeks),
        birth_notes: f.birth_notes || null,
      });
      await onSaved(); onClose();
    } catch (e) { setErr(e.message.includes('inválidos') ? 'Revisa los valores: peso entre 0,3 y 7 kg, talla entre 20 y 70 cm, semanas entre 22 y 45.' : e.message); setBusy(false); }
  };
  return (
    <Modal title="Datos de mi nacimiento" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Lugar (clínica u hospital, ciudad)"><input className={inputCls} placeholder="Hospital Sótero del Río, Santiago" value={f.birth_place} onChange={set('birth_place')} maxLength={200} /></Field>
        <div className="grid grid-cols-2 gap-3.5">
          <Field label="Hora"><input className={`${inputCls} appearance-none text-left`} type="time" value={f.birth_time} onChange={set('birth_time')} /></Field>
          <Field label="Gestación (sem.)"><input className={inputCls} type="number" inputMode="numeric" min="22" max="45" placeholder="39" value={f.birth_gestation_weeks} onChange={set('birth_gestation_weeks')} /></Field>
        </div>
        <div className="grid grid-cols-3 gap-3.5">
          <Field label="Peso (kg)"><input {...dec} placeholder="3,45" value={f.weight_kg} onChange={set('weight_kg')} /></Field>
          <Field label="Talla (cm)"><input {...dec} placeholder="50" value={f.birth_length_cm} onChange={set('birth_length_cm')} /></Field>
          <Field label="Cabeza (cm)"><input {...dec} placeholder="34" value={f.birth_head_cm} onChange={set('birth_head_cm')} /></Field>
        </div>
        <Field label="Cómo fue (opcional)"><textarea className={`${inputCls} py-3`} rows={4} placeholder="Quién estuvo, la anécdota del día, el origen del nombre…" value={f.birth_notes} onChange={set('birth_notes')} maxLength={5000} /></Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>Guardar</Button>
      </form>
    </Modal>
  );
}

function RelativeModal({ baby, relative, defaultRelation, onClose, onSaved }) {
  const editing = !!relative;
  const [f, setF] = useState({ relation: relative?.relation || defaultRelation || 'madre', name: relative?.name || '', note: relative?.note || '', sex: relative?.sex || '' });
  const [file, setFile] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = useRef(null);
  const preview = useMemo(() => file ? URL.createObjectURL(file) : null, [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ambiguous = AMBIGUOUS.includes(f.relation);
  const hasPhoto = !removePhoto && (file || relative?.photo_v);
  const shown = { ...(relative || {}), relation: f.relation, sex: ambiguous ? f.sex || null : null, photo_v: removePhoto || file ? null : relative?.photo_v };
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { relation: f.relation, name: f.name, note: f.note || null, sex: ambiguous && f.sex ? f.sex : null };
      let rid = relative?.id;
      if (editing) await api(`/babies/${baby.id}/relatives/${rid}`, 'PATCH', body);
      else rid = (await api(`/babies/${baby.id}/relatives`, 'POST', body)).id;
      if (removePhoto && editing && !file) await api(`/babies/${baby.id}/relatives/${rid}/photo`, 'DELETE');
      if (file) await uploadRelativePhoto(baby.id, rid, file);
      await onSaved(); onClose();
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Modal title={editing ? 'Editar familiar' : 'Agregar familiar'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => pick.current?.click()} aria-label="Elegir foto" className="relative flex-none rounded-full">
            {preview ? <img src={preview} alt="" className="size-20 rounded-full object-cover" /> : <PersonAvatar person={shown} babyId={baby.id} size={80} />}
            <span className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full border-2 border-white bg-brand text-white"><Icon name="camera" size={16} /></span>
          </button>
          <input ref={pick} type="file" accept="image/*" hidden onChange={e => { const x = e.target.files?.[0]; if (x) { setFile(x); setRemovePhoto(false); } e.target.value = ''; }} />
          <div className="min-w-0">
            <button type="button" onClick={() => pick.current?.click()} className="min-h-11 text-sm font-bold text-brand">{hasPhoto ? 'Cambiar foto' : 'Agregar foto'}</button>
            {hasPhoto && <button type="button" onClick={() => { setFile(null); setRemovePhoto(true); }} className="ml-3 min-h-11 text-sm font-semibold text-muted">Quitar</button>}
          </div>
        </div>
        <Field label="Parentesco"><select className={inputCls} value={f.relation} onChange={set('relation')}>
          {Object.entries(REL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></Field>
        {ambiguous && (
          <Field label="Imagen si no hay foto"><select className={inputCls} value={f.sex} onChange={set('sex')}>
            <option value="">Neutra</option><option value="f">Mujer</option><option value="m">Hombre</option>
          </select></Field>
        )}
        <Field label="Nombre"><input className={inputCls} value={f.name} onChange={set('name')} maxLength={160} required autoFocus /></Field>
        <Field label="Algo sobre esta persona (opcional)"><textarea className={`${inputCls} py-3`} rows={3} placeholder="De dónde es, a qué se dedica, qué le gusta hacer contigo…" value={f.note} onChange={set('note')} maxLength={1000} /></Field>
        <ErrorText>{err}</ErrorText>
        <Button className="w-full" disabled={busy}>{editing ? 'Guardar cambios' : 'Agregar'}</Button>
      </form>
    </Modal>
  );
}

function RelativeDetail({ baby, relative, canEdit, onChanged, onEdit, onDelete, onClose }) {
  const pick = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const upload = async (file) => {
    setBusy(true); setErr('');
    try { await uploadRelativePhoto(baby.id, relative.id, file); await onChanged(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={relative.name} onClose={onClose}>
      <div className="flex items-center gap-4">
        {canEdit ? (
          <button type="button" onClick={() => pick.current?.click()} disabled={busy} aria-label={relative.photo_v ? 'Cambiar foto' : 'Agregar foto'} className="relative flex-none rounded-full disabled:opacity-60">
            <PersonAvatar person={relative} babyId={baby.id} size={80} />
            <span className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full border-2 border-white bg-brand text-white"><Icon name="camera" size={16} /></span>
          </button>
        ) : <PersonAvatar person={relative} babyId={baby.id} size={80} />}
        <input ref={pick} type="file" accept="image/*" hidden onChange={e => { const x = e.target.files?.[0]; if (x) upload(x); e.target.value = ''; }} />
        <div className="min-w-0"><Pill tone="lilac">{REL[relative.relation]}</Pill>{canEdit && <div className="mt-1 text-xs text-muted">{busy ? 'Subiendo foto…' : 'Toca el círculo para cambiar la foto'}</div>}</div>
      </div>
      <div className="mt-3"><ErrorText>{err}</ErrorText></div>
      {relative.note ? <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-ink/80">{relative.note}</p>
        : <p className="mt-4 text-sm text-muted">Sin notas todavía.</p>}
      {canEdit && (
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button onClick={onDelete} className="min-h-12 rounded-full px-5 text-base font-bold text-red-700 hover:bg-white/60">Eliminar</button>
          <Button onClick={onEdit}>Editar</Button>
        </div>
      )}
    </Modal>
  );
}

export default function Historia() {
  const { baby, canEdit } = useApp();
  const [story, setStory] = useState(null);
  const [err, setErr] = useState('');
  const [birthOpen, setBirthOpen] = useState(false);
  const [rel, setRel] = useState(null); // { relative?, defaultRelation? }
  const [deleting, setDeleting] = useState(null);
  const [viewing, setViewing] = useState(null); // id del familiar abierto
  const [params, setParams] = useSearchParams();
  const tab = params.get('ver') === 'familia' ? 'familia' : 'nacimiento';
  const goTab = (t) => setParams(t === 'familia' ? { ver: 'familia' } : {}, { replace: true });
  const id = baby?.id;
  const load = useCallback(async () => {
    if (!id) return;
    try { setStory(await api(`/babies/${id}/story`)); setErr(''); } catch (e) { setErr(e.message); }
  }, [id]);
  useEffect(() => { setStory(null); load(); }, [load]);
  if (!baby) return null;
  const b = story?.birth;
  const viewingRel = viewing ? story?.relatives.find(r => r.id === viewing) : null;
  const hasBirth = b && BIRTH_FIELDS.some(k => b[k] != null && b[k] !== '');

  return (
    <div>
      <PageHeader title={tab === 'familia' ? 'Mi familia' : 'Mi nacimiento'} subtitle={tab === 'familia' ? `Quiénes son los papás, abuelos y demás familia de ${baby.name}` : `Cómo fue la llegada de ${baby.name}`} />
      <div role="tablist" aria-label="Sección" className="mb-7 flex max-w-sm gap-1 rounded-full bg-lilac/60 p-1">
        {[['nacimiento', 'Nacimiento'], ['familia', 'Familia']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => goTab(k)}
            className={`min-h-11 flex-1 rounded-full text-sm ${tab === k ? 'bg-white font-bold shadow-[0_1px_2px_rgba(38,50,58,0.12)]' : 'font-semibold text-muted'}`}>{l}</button>
        ))}
      </div>
      <ErrorText>{err}</ErrorText>
      {story && (
        <div className="grid gap-8 lg:items-start lg:gap-10">
          {tab === 'nacimiento' && <section className="mx-auto w-full min-w-0 max-w-2xl lg:mx-0">
            <div className="mb-4 flex items-center justify-between gap-3">
              <H2>Datos del nacimiento</H2>
              {canEdit && <button onClick={() => setBirthOpen(true)} className="flex min-h-11 items-center gap-1.5 px-1 text-sm font-bold text-brand"><Icon name="edit" size={18} />{hasBirth ? 'Editar' : 'Agregar datos'}</button>}
            </div>
            <Card className="overflow-hidden">
              <div className="flex items-center gap-4 bg-gradient-to-br from-peach via-butter/60 to-pink/50 p-5 lg:p-6">
                <div className="flex size-14 flex-none items-center justify-center rounded-full bg-white/80 text-pink-ink" aria-hidden="true"><Icon name="heart" size={28} /></div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ink/70">Nací el</div>
                  <div className="font-display text-2xl font-semibold leading-snug">{fmtLong(baby.birth_date)}{b.birth_time && <span className="text-ink/60"> · {b.birth_time} h</span>}</div>
                  {b.birth_place && <div className="mt-1 text-[15px] font-bold text-ink/80">En {b.birth_place}</div>}
                </div>
              </div>
              {hasBirth ? (
                <div className="p-5 lg:p-6">
                  {(b.birth_weight_g != null || b.birth_length_cm != null || b.birth_head_cm != null || b.birth_gestation_weeks != null) && (
                    <div className="grid grid-cols-2 gap-3">
                      {b.birth_weight_g != null && <Dato label="Peso" tone="peach">{comma(b.birth_weight_g / 1000)} kg</Dato>}
                      {b.birth_length_cm != null && <Dato label="Talla" tone="mint">{comma(b.birth_length_cm)} cm</Dato>}
                      {b.birth_head_cm != null && <Dato label="Cabeza" tone="lilac">{comma(b.birth_head_cm)} cm</Dato>}
                      {b.birth_gestation_weeks != null && <Dato label="Gestación" tone="pink">{b.birth_gestation_weeks} semanas</Dato>}
                    </div>
                  )}
                  {b.birth_notes && (
                    <div className="mt-5 rounded-2xl bg-butter/50 p-4">
                      <div className="text-xs font-bold text-butter-ink">Cómo fue</div>
                      <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed text-ink/85">{b.birth_notes}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-5 text-center lg:p-6">
                  <p className="font-display text-lg font-semibold">Cuenta cómo fue mi llegada</p>
                  <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted">Dónde nací, cuánto pesé y medí, quién estuvo ahí… Son los detalles que más te van a gustar recordar.</p>
                  {canEdit && <Button className="mt-4" onClick={() => setBirthOpen(true)}>Agregar los datos</Button>}
                </div>
              )}
            </Card>
          </section>}

          {tab === 'familia' && <section className="mx-auto w-full min-w-0 max-w-3xl space-y-8 lg:mx-0">
            <div>
              <H2>Árbol genealógico</H2>
              <p className="mb-5 mt-1 text-sm text-muted">{canEdit ? 'Toca un espacio vacío para agregar a alguien, o a una persona para ver más.' : 'Toca a una persona para ver más.'}</p>
              <Card className="p-3 sm:p-5">
                <FamilyTree relatives={story.relatives} babyName={baby.name} babyId={baby.id} canEdit={canEdit} onOpen={setViewing} onAdd={(r) => setRel({ defaultRelation: r })} />
              </Card>
            </div>
            {GROUPS.map(([title, keys]) => {
              const list = story.relatives.filter(r => keys.includes(r.relation));
              return (
                <div key={title}>
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <H2>{title}</H2>
                    {canEdit && <button onClick={() => setRel({ defaultRelation: keys[0] })} className="flex min-h-11 items-center gap-1.5 px-1 text-sm font-bold text-brand"><Icon name="plus" size={18} stroke={2.2} />Agregar familiar</button>}
                  </div>
                  {list.length === 0 ? <div className="rounded-2xl bg-lilac/40 px-4 py-5 text-center"><p className="font-display text-base font-semibold">Aquí va el resto de la familia</p><p className="mt-1 text-sm text-muted">{canEdit ? 'Hermanos, tíos y padrinos: agrégalos para que también estén en la historia.' : 'Todavía no hay nadie agregado.'}</p></div> : (
                    <div className="flex flex-col gap-3">
                      {list.map(r => (
                        <Card key={r.id} className="flex items-start gap-3.5 px-4 py-3.5">
                          <button type="button" onClick={() => setViewing(r.id)} aria-label={`Ver a ${r.name}`} className="flex-none rounded-full"><PersonAvatar person={r} babyId={baby.id} size={44} /></button>
                          <div className="min-w-0 flex-1">
                            <div className="break-words text-[15px] font-bold">{r.name}</div>
                            <Pill className="mt-1">{REL[r.relation]}</Pill>
                            {r.note && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink/75">{r.note}</p>}
                          </div>
                          {canEdit && (
                            <div className="flex flex-none gap-1">
                              <button aria-label={`Editar a ${r.name}`} onClick={() => setRel({ relative: r })} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="edit" size={20} /></button>
                              <button aria-label={`Eliminar a ${r.name}`} onClick={() => setDeleting(r)} className="flex size-11 items-center justify-center rounded-full text-red-700 hover:bg-sand"><Icon name="trash" size={20} /></button>
                            </div>
                          )}
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>}
        </div>
      )}

      {birthOpen && <BirthModal baby={baby} birth={b} onClose={() => setBirthOpen(false)} onSaved={load} />}
      {viewingRel && <RelativeDetail baby={baby} relative={viewingRel} canEdit={canEdit} onChanged={load} onClose={() => setViewing(null)}
        onEdit={() => { setRel({ relative: viewingRel }); setViewing(null); }} onDelete={() => { setDeleting(viewingRel); setViewing(null); }} />}
      {rel && <RelativeModal baby={baby} relative={rel.relative} defaultRelation={rel.defaultRelation} onClose={() => setRel(null)} onSaved={load} />}
      {deleting && (
        <ConfirmModal title="Eliminar familiar" onClose={() => setDeleting(null)}
          onConfirm={async () => { await api(`/babies/${baby.id}/relatives/${deleting.id}`, 'DELETE'); await load(); }}>
          ¿Eliminar a <b>{deleting.name}</b> de la familia?
        </ConfirmModal>
      )}
    </div>
  );
}
const BIRTH_FIELDS = ['birth_place', 'birth_time', 'birth_weight_g', 'birth_length_cm', 'birth_head_cm', 'birth_gestation_weeks', 'birth_notes'];
