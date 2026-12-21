import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, photoSrc, saveFrame, uploadPhoto } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { today } from '../lib/dates.js';
import Markdown from '../components/Markdown.jsx';
import { FrameEditor, FramedImg } from '../components/Framed.jsx';
import { Button, ConfirmModal, ErrorText, Field, Icon, Switch, inputCls, Loading } from '../components/ui.jsx';

const TOOLS = [
  ['B', 'Negrita', (t) => t.wrap('**', '**', 'texto')],
  ['I', 'Cursiva', (t) => t.wrap('*', '*', 'texto')],
  ['H', 'Título', (t) => t.line('## ')],
  ['•', 'Lista', (t) => t.line('- ')],
  ['“', 'Cita', (t) => t.line('> ')],
  ['🔗', 'Enlace', (t) => t.wrap('[', '](https://)', 'texto del enlace')],
];

export default function BlogEdit() {
  const { id: routeId } = useParams();
  const { baby, canEdit } = useApp();
  const nav = useNavigate();
  const owner = baby?.role === 'owner';
  const [id, setId] = useState(routeId ? +routeId : null);
  const [loaded, setLoaded] = useState(!routeId);
  const [f, setF] = useState({ title: '', body: '', post_date: today(), status: 'draft', is_public: false, tags: [], cover: null });
  const [photos, setPhotos] = useState([]);
  const [frames, setFrames] = useState({});
  const [framing, setFraming] = useState(false);
  const [tagText, setTagText] = useState('');
  const [tab, setTab] = useState('write');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState('');
  const [delPhoto, setDelPhoto] = useState(null);
  const [help, setHelp] = useState(false);
  const area = useRef(null);
  const [dirty, setDirty] = useState(false);
  const [leave, setLeave] = useState(false);
  const saved = useRef(false);
  const set = (k) => (e) => { setDirty(true); setF(p => ({ ...p, [k]: e.target.value })); };

  useEffect(() => {
    if (!routeId || !baby) return;
    api(`/babies/${baby.id}/blog/${routeId}`).then(p => {
      setF({ title: p.title, body: p.body, post_date: p.post_date, status: p.status, is_public: p.is_public, tags: p.tags, cover: p.cover_photo_id });
      setPhotos(p.photos); setFrames(p.frames || {}); setLoaded(true);
    }).catch(() => nav('/blog', { replace: true }));
  }, [routeId, baby?.id]);
  // Aviso del navegador si se cierra o recarga con cambios sin guardar
  useEffect(() => {
    if (!dirty) return;
    const h = (e) => { if (!saved.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  if (!baby) return null;
  if (!canEdit) return <div className="py-16 text-center text-muted">No tienes permiso para escribir en el blog.</div>;
  if (!loaded) return <Loading />;

  const payload = (over = {}) => { const v = { ...f, ...over }; return { title: v.title.trim() || 'Sin título', body: v.body, post_date: v.post_date, status: v.status, is_public: owner && v.status === 'published' && v.is_public, tags: v.tags, cover_photo_id: v.cover }; };
  // Para adjuntar fotos a una entrada nueva, primero se guarda como borrador
  const ensureSaved = async () => {
    if (id) return id;
    const p = await api(`/babies/${baby.id}/blog`, 'POST', { ...payload(), status: 'draft', is_public: false, cover_photo_id: null });
    setId(p.id); setF(v => ({ ...v, status: 'draft', is_public: false }));
    window.history.replaceState(null, '', `/blog/${p.id}/editar`);
    return p.id;
  };

  // Barra de formato sobre la selección del cuadro de texto
  const edit = (fn) => {
    const ta = area.current; if (!ta) return;
    const { selectionStart: a, selectionEnd: b, value } = ta;
    const apply = (next, from, to) => { setDirty(true); setF(p => ({ ...p, body: next })); requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(from, to); }); };
    fn({
      wrap: (pre, post, ph) => { const sel = value.slice(a, b) || ph; apply(value.slice(0, a) + pre + sel + post + value.slice(b), a + pre.length, a + pre.length + sel.length); },
      line: (pre) => { const s = value.lastIndexOf('\n', a - 1) + 1; apply(value.slice(0, s) + pre + value.slice(s), a + pre.length, b + pre.length); },
    });
  };
  const insertPhoto = (pid) => {
    const ta = area.current; const pos = ta ? ta.selectionStart : f.body.length;
    const snippet = `${pos && f.body[pos - 1] !== '\n' ? '\n\n' : ''}![](photo:${pid})\n\n`;
    setDirty(true); setF(p => ({ ...p, body: p.body.slice(0, pos) + snippet + p.body.slice(pos) })); setTab('write');
    requestAnimationFrame(() => ta?.focus());
  };

  const addFiles = async (files) => {
    setErr('');
    const list = [...files]; if (!list.length) return;
    try {
      const pid = await ensureSaved();
      const failed = [];
      for (let i = 0; i < list.length; i++) {
        setUp(`Subiendo foto ${i + 1} de ${list.length}…`);
        try { const r = await uploadPhoto(baby.id, list[i], null, pid); setPhotos(p => [...p, r.id]); setF(v => ({ ...v, cover: v.cover ?? r.id })); } catch (e) { failed.push(e.message); }
      }
      if (failed.length) setErr(`${failed.length} foto(s) no se pudieron subir: ${failed[0]}`);
    } catch (e) { setErr(e.message); }
    setUp('');
  };
  const removePhoto = async (pid) => {
    await api(`/babies/${baby.id}/photos/${pid}`, 'DELETE');
    setPhotos(p => p.filter(x => x !== pid));
    setF(v => ({ ...v, cover: v.cover === pid ? null : v.cover, body: v.body.replace(new RegExp(`\\n*!\\[[^\\]]*\\]\\(photo:${pid}\\)\\n*`, 'g'), '\n\n') }));
  };

  const addTag = (raw) => {
    const t = raw.trim().replace(/^#/, '').slice(0, 30);
    if (!t) return;
    if (f.tags.length >= 8) return setErr('Máximo 8 etiquetas.');
    setErr(''); setDirty(true); if (!f.tags.some(x => x.toLowerCase() === t.toLowerCase())) setF(p => ({ ...p, tags: [...p.tags, t] }));
    setTagText('');
  };
  const save = async (status) => {
    setErr('');
    if (!f.title.trim()) return setErr('Escribe un título.');
    setBusy(true);
    try {
      const body = payload({ status });
      const res = id ? await api(`/babies/${baby.id}/blog/${id}`, 'PATCH', body) : await api(`/babies/${baby.id}/blog`, 'POST', body);
      saved.current = true; nav(`/blog/${res.id}`);
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const url = (pid, full) => photoSrc(baby.id, pid, full ? 'file' : 'thumb');
  const published = f.status === 'published';
  const back = () => nav(id ? `/blog/${id}` : '/blog');
  const goBack = () => (dirty ? setLeave(true) : back());

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <button type="button" onClick={goBack} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand"><Icon name="back" size={18} />{id ? 'Volver a la entrada' : 'Blog'}</button>
        <span className="text-xs font-semibold text-muted" aria-live="polite">{dirty ? 'Cambios sin guardar' : routeId ? 'Editando' : 'Nueva entrada'}</span>
      </div>

      <div className="space-y-5">
        <input aria-label="Título" className="w-full border-0 border-b border-line bg-transparent px-0 pb-3 font-display text-[30px] font-medium leading-tight text-ink placeholder:text-muted/50 focus:border-brand focus:outline-none sm:text-[38px]" value={f.title} onChange={set('title')} maxLength={200} placeholder="Título de la entrada" autoFocus={!routeId} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fecha de la historia"><input type="date" className={`${inputCls} min-w-0 appearance-none text-left`} value={f.post_date} onChange={set('post_date')} /></Field>
          <Field label={`Etiquetas (${f.tags.length}/8)`}>
            <input className={inputCls} value={tagText} onChange={e => { const v = e.target.value; if (v.endsWith(',')) addTag(v.slice(0, -1)); else setTagText(v); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(tagText); } }} onBlur={() => addTag(tagText)} maxLength={30} placeholder="Escribe y pulsa Enter" />
          </Field>
        </div>
        {f.tags.length > 0 && <div className="-mt-2 flex flex-wrap gap-2">{f.tags.map(t => <button key={t} type="button" onClick={() => { setDirty(true); setF(p => ({ ...p, tags: p.tags.filter(x => x !== t) })); }} aria-label={`Quitar etiqueta ${t}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-lilac px-3 text-[13px] font-bold text-lilac-ink">{t}<Icon name="close" size={14} /></button>)}</div>}

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="Modo" className="inline-flex gap-1 rounded-full bg-sand p-1">
              {[['write', 'Escribir'], ['preview', 'Vista previa']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-11 rounded-full px-4 text-sm font-bold ${tab === k ? 'bg-white text-brand shadow-sm' : 'text-muted'}`}>{l}</button>)}
            </div>
            <button type="button" onClick={() => setHelp(!help)} aria-expanded={help} className="min-h-11 px-2 text-sm font-semibold text-brand">Ayuda de formato</button>
          </div>
          {help && <div className="mb-3 rounded-2xl bg-sand p-4 text-[13px] leading-relaxed text-ink/80">
            <code>**negrita**</code> · <code>*cursiva*</code> · <code>## Título</code> · <code>- lista</code> · <code>&gt; cita</code> · <code>[texto](https://enlace)</code> · <code>---</code> línea. Las fotos se insertan con el botón «Insertar» de cada foto; varias seguidas forman una galería.
          </div>}
          {tab === 'write' ? <>
            <div className="mb-2 flex flex-wrap gap-1.5" role="toolbar" aria-label="Formato">
              {TOOLS.map(([sym, label, fn]) => <button key={label} type="button" aria-label={label} title={label} onClick={() => edit(fn)} className="flex size-10 items-center justify-center rounded-xl border border-field bg-white text-[15px] font-bold text-ink hover:bg-sand">{sym}</button>)}
            </div>
            <textarea ref={area} value={f.body} onChange={set('body')} rows={14} maxLength={30000} aria-label="Texto de la entrada" placeholder="Cuenta la historia…" className={`${inputCls} min-h-[50vh] py-3 text-base leading-relaxed`} />
            <div className="mt-1 text-right text-xs text-muted">{f.body.length}/30000</div>
          </> : (
            <div className="min-h-[320px] rounded-2xl border border-line bg-white p-5">{f.body.trim() ? <Markdown source={f.body} photoUrl={url} /> : <p className="text-muted">Todavía no hay texto para mostrar.</p>}</div>
          )}
        </div>

        <section aria-label="Fotos" className="rounded-[22px] border border-line bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-display text-lg font-medium">Fotos</h2><p className="text-[13px] text-muted">Se muestran en la entrada; la portada es la foto grande de arriba.</p></div>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-field bg-white px-4 text-sm font-bold hover:bg-sand">
              <Icon name="camera" size={18} />Agregar fotos
              <input type="file" accept="image/*" multiple className="sr-only" disabled={!!up} onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
            </label>
          </div>
          {up && <p role="status" className="mt-3 text-sm font-semibold text-brand">{up}</p>}
          {f.cover && photos.includes(f.cover) && (
            <div className="mt-4">
              <FramedImg src={url(f.cover)} frame={frames[f.cover]} className="aspect-[2/1] w-full rounded-2xl bg-sand" />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] text-muted"><b className="text-ink">Portada de la entrada.</b> Así se ve en la lista.</span>
                <button type="button" onClick={() => setFraming(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-field bg-white px-4 text-sm font-bold hover:bg-sand"><Icon name="image" size={18} />Encuadrar portada</button>
              </div>
            </div>
          )}
          {photos.length > 0 && (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))]">
              {photos.map(pid => (
                <li key={pid} className="overflow-hidden rounded-2xl border border-line">
                  <div className="relative"><img src={url(pid)} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                    
                    <button type="button" aria-label="Eliminar foto" onClick={() => setDelPhoto(pid)} className="absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-full bg-white/90 text-muted shadow-sm hover:text-red-700"><Icon name="trash" size={17} /></button></div>
                  <div className="grid gap-1.5 p-1.5">
                    <button type="button" onClick={() => insertPhoto(pid)} className="min-h-11 whitespace-nowrap rounded-xl bg-sand px-2 text-[13px] font-bold text-ink hover:bg-lilac">Insertar</button>
                    <button type="button" aria-pressed={f.cover === pid} onClick={() => { setDirty(true); setF(p => ({ ...p, cover: p.cover === pid ? null : pid })); }} className={`min-h-11 whitespace-nowrap rounded-xl px-2 text-[13px] font-bold ${f.cover === pid ? 'bg-brand text-white hover:bg-brand-dark' : 'bg-sand text-ink hover:bg-lilac'}`}>{f.cover === pid ? '✓ Portada' : 'Portada'}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Publicación" className="rounded-[22px] border border-line bg-white p-4 sm:p-5">
          <h2 className="font-display text-lg font-medium">Publicación</h2>
          <div role="group" aria-label="Estado" className="mt-3 grid grid-cols-2 gap-2 rounded-full bg-sand p-1">
            {[['draft', 'Borrador'], ['published', 'Publicada']].map(([k, l]) => <button key={k} type="button" aria-pressed={f.status === k} onClick={() => { setDirty(true); setF(p => ({ ...p, status: k, is_public: k === 'draft' ? false : p.is_public })); }} className={`min-h-11 rounded-full text-[15px] font-bold ${f.status === k ? 'bg-white text-brand shadow-sm' : 'text-muted'}`}>{l}</button>)}
          </div>
          <p className="mt-2 text-[13px] text-muted">{published ? 'La ven las personas con acceso al diario.' : 'Solo la ven quienes pueden editar el diario.'}</p>
          <div className="mt-4 flex items-center justify-between gap-4">
            <div><div className="text-[15px] font-semibold">Mostrar en la página pública</div><div className="text-[13px] text-muted">{!owner ? 'Solo la persona dueña del diario puede hacerlo.' : !published ? 'Disponible al publicar la entrada.' : 'Cualquiera con el enlace podrá leerla, si la sección Blog está activa en «Público».'}</div></div>
            <Switch checked={f.is_public && published && owner} label="Mostrar en la página pública" onChange={(v) => { if (owner && published) { setDirty(true); setF(p => ({ ...p, is_public: v })); } }} />
          </div>
        </section>

        <ErrorText>{err}</ErrorText>
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <div className="flex items-center justify-end gap-3">
          <span className="mr-auto hidden text-xs text-muted sm:inline">{dirty ? 'Tienes cambios sin guardar' : published ? 'Publicada' : 'Borrador'}</span>
          <Button variant="ghost" className="!min-h-11" disabled={busy || !!up} onClick={goBack}>Cancelar</Button>
          <Button className="!min-h-11" disabled={busy || !!up} onClick={() => save(f.status)}>{busy ? 'Guardando…' : published ? 'Guardar y publicar' : 'Guardar borrador'}</Button>
        </div>
      </div>

      {framing && f.cover && <FrameEditor title="Encuadrar la portada" src={url(f.cover, true)} frame={frames[f.cover]} aspect={3 / 2}
        previews={[{ label: 'En la lista', aspect: 2 / 1 }, { label: 'En la entrada (celular)', aspect: 16 / 9 }]}
        onSave={async (fr) => { await saveFrame(baby.id, f.cover, fr); setFrames(m => ({ ...m, [f.cover]: fr })); }} onClose={() => setFraming(false)} />}
      {leave && <ConfirmModal title="¿Salir sin guardar?" confirmLabel="Salir sin guardar" busyLabel="Saliendo…" onClose={() => setLeave(false)} onConfirm={async () => { saved.current = true; back(); }}>Los cambios que hiciste en esta entrada se perderán.</ConfirmModal>}
      {delPhoto && <ConfirmModal title="¿Eliminar esta foto?" onClose={() => setDelPhoto(null)} onConfirm={() => removePhoto(delPhoto)}>Se quitará la foto de la entrada y del texto si la usabas. Esta acción no se puede deshacer.</ConfirmModal>}
    </div>
  );
}
