import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, photoSrc, relativePhotoSrc, saveFrame, uploadPhoto } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import PublicPage from '../components/PublicPage.jsx';
import { FrameEditor, FramedImg } from '../components/Framed.jsx';
import { Card, ConfirmModal, ErrorText, H2, Icon, PageHeader, Pill, Switch, inputCls } from '../components/ui.jsx';

export default function Publico() {
  const { baby, milestones, loadData, photos, coverId, coverFrame, canEdit } = useApp();
  const [pub, setPub] = useState(null);
  const [upCover, setUpCover] = useState(false);
  const [ask, setAsk] = useState(null);   // { kind: 'cover' | 'on' | 'off' }
  const [prev, setPrev] = useState(null);
  const [msg, setMsg] = useState(null);
  const [framing, setFraming] = useState(false);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const owner = baby?.role === 'owner';

  useEffect(() => { if (baby) { setPub(null); setMsg(null); api(`/babies/${baby.id}/public`).then(p => { setPub(p); setMsg(p.sections.message || ''); }); } }, [baby?.id]);
  // La vista previa es el mismo contenido que verá el público (aunque la página esté pausada)
  const loadPreview = () => baby && api(`/babies/${baby.id}/public/preview`).then(setPrev).catch(() => {});
  useEffect(() => { loadPreview(); }, [baby?.id, pub?.sections, milestones, coverId, coverFrame?.x, coverFrame?.y, coverFrame?.z]);
  if (!baby || !pub) return null;
  const ownCover = coverId != null && !photos.some(p => p.id === coverId);

  const save = async (next) => {
    setErr('');
    try { setPub(await api(`/babies/${baby.id}/public`, 'PUT', { active: next.active, sections: { ...next.sections, message: next.sections.message || '' } })); } catch (e) { setErr(e.message); }
  };
  const setCover = async (id) => {
    setErr('');
    try { await (id == null ? api(`/babies/${baby.id}/photos/cover`, 'DELETE') : api(`/babies/${baby.id}/photos/${id}`, 'PATCH', { cover: true })); await loadData(); } catch (e) { setErr(e.message); }
  };
  const uploadCover = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setErr(''); setUpCover(true);
    try { await uploadPhoto(baby.id, f, null, null, true); await loadData(); } catch (er) { setErr(er.message); } finally { setUpCover(false); }
  };
  const toggleMilestone = async (m) => { await api(`/babies/${baby.id}/milestones/${m.id}`, 'PATCH', { is_public: !m.is_public }); loadData(); };
  const toggleFavorite = async (m) => { setErr(''); try { await api(`/babies/${baby.id}/milestones/${m.id}`, 'PATCH', { is_favorite: !m.is_favorite }); await loadData(); } catch (e) { setErr(e.message); } };
  const url = pub.slug ? `${location.origin}/b/${pub.slug}` : '';
  const copy = async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const shown = milestones.filter(m => m.is_public);
  const setSection = (k) => (v) => owner && save({ ...pub, sections: { ...pub.sections, [k]: v } });
  const st = prev?.stats;
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  // Qué hay disponible para cada sección y qué falta si está vacía
  const INFO = !st ? {} : {
    growth: st.checkups ? { ok: true, text: n(st.checkups, 'control registrado', 'controles registrados') } : { text: 'Aún no hay controles.', to: '/controles', cta: 'Agregar un control' },
    birth: st.birth_fields ? { ok: true, text: `${st.birth_fields} de 5 datos completos` } : { text: 'Falta la hora, el peso o la talla.', to: '/historia', cta: 'Completar nacimiento' },
    family: st.relatives ? { ok: true, text: n(st.relatives, 'persona', 'personas') } : { text: 'Aún no hay familiares.', to: '/historia?ver=familia', cta: 'Agregar familia' },
    gallery: st.gallery_photos ? { ok: true, text: n(st.gallery_photos, 'foto de hitos públicos', 'fotos de hitos públicos') } : { text: 'Hace falta marcar hitos como públicos y que tengan fotos.' },
    blog: st.blog_public ? { ok: true, text: `${n(st.blog_public, 'entrada pública', 'entradas públicas')}${st.blog_published_private ? ` · ${st.blog_published_private} publicadas sin marcar como públicas` : ''}` }
      : { text: st.blog_published_private ? `${n(st.blog_published_private, 'entrada publicada no está', 'entradas publicadas no están')} marcada${st.blog_published_private === 1 ? '' : 's'} como pública${st.blog_published_private === 1 ? '' : 's'}.` : st.blog_drafts ? `Solo hay ${n(st.blog_drafts, 'borrador', 'borradores')}: publícalos y márcalos como públicos.` : 'Aún no hay entradas.', to: '/blog', cta: 'Ir al blog' },
    sleep: st.sleep_days ? { ok: true, text: `Promedio de ${n(st.sleep_days, 'día', 'días')} con registro` } : { text: 'No hay registros de sueño en los últimos 14 días.', to: '/sueno', cta: 'Registrar sueño' },
  };
  const OPTIONS = [
    ['growth', 'Resumen de crecimiento', 'Último peso, talla y cabeza.'],
    ['birth', 'Datos del nacimiento', 'Hora, peso, talla y semanas. No incluye el lugar ni tus notas.'],
    ['family', 'Familia', 'Nombre, parentesco y foto. No incluye las notas.'],
    ['gallery', 'Álbum de fotos', 'Todas las fotos de los hitos públicos, no solo la destacada.'],
    ['blog', 'Blog', 'Solo las entradas publicadas que marques como públicas.'],
    ['sleep', 'Rutina de sueño', 'Solo promedios de los últimos 14 días, sin horarios.'],
  ];

  return (
    <div>
      <PageHeader title="Página pública" subtitle="Privada por defecto. Solo se muestra lo que tú elijas." />

      <div className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start lg:gap-10">
        <div className="min-w-0 space-y-6">
          <Card className="space-y-5 p-5 lg:p-6">
            <div className="flex items-center justify-between gap-3">
              <div><div className="text-base font-bold">Compartir página pública</div><div className="mt-0.5 text-[13px] text-muted">{pub.active ? 'Cualquiera con el enlace puede verla' : 'Pausada: nadie puede verla'}</div></div>
              <Switch checked={pub.active} label="Página pública activa" onChange={(v) => (owner && (!v || consent || pub.slug)) ? setAsk({ kind: v ? 'on' : 'off' }) : setErr(owner ? 'Marca la casilla de consentimiento para activarla.' : 'Solo el dueño puede cambiar esto.')} />
            </div>
            {!pub.active && !pub.slug && (
              <label className="flex items-start gap-3 rounded-xl bg-peach p-3 text-sm text-peach-deep">
                <input type="checkbox" className="mt-0.5 size-5 flex-none accent-brand" checked={consent} onChange={e => setConsent(e.target.checked)} />
                Entiendo que cualquier persona con el enlace verá lo que elija mostrar de {baby.name} y que tengo derecho a compartirlo.
              </label>
            )}
            {pub.slug && (
              <div>
                <div className="mb-2 text-[13px] font-semibold text-muted">Enlace (largo y difícil de adivinar)</div>
                <div className="flex items-center gap-2">
                  <div className="min-h-12 min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-xl bg-mist px-3.5 py-3 text-[13px] font-semibold text-mist-ink">{url}</div>
                  <button onClick={copy} aria-label="Copiar enlace" className="flex size-12 flex-none items-center justify-center rounded-xl border border-field hover:bg-sand"><Icon name="copy" size={20} /></button>
                </div>
                <div className="mt-2 flex items-center gap-4 text-sm">{copied && <span className="font-semibold text-brand">¡Copiado!</span>}
                  {pub.active && <a href={url} target="_blank" rel="noreferrer" className="font-bold text-brand underline">Abrir página</a>}</div>
              </div>
            )}
            <ErrorText>{err}</ErrorText>
          </Card>

          <Card className="p-5 lg:p-6">
            <H2>¿Qué se muestra?</H2>
            <div className="mt-2 divide-y divide-line">
              {OPTIONS.map(([k, label, hint]) => (
                <label key={k} className="flex min-h-14 items-center justify-between gap-4 py-2.5">
                  <span className="min-w-0"><span className="block text-[15px] font-semibold">{label}</span><span className="block text-[13px] leading-snug text-muted">{hint}</span>
                    {INFO[k] && (INFO[k].ok
                      ? <span className="mt-0.5 block text-[13px] font-semibold text-mint-ink">✓ {INFO[k].text}</span>
                      : <span className={`mt-0.5 block text-[13px] font-semibold ${pub.sections[k] ? 'text-peach-ink' : 'text-muted'}`}>{pub.sections[k] ? 'No se muestra todavía: ' : 'Sin datos: '}{INFO[k].text}{INFO[k].to && <> <Link to={INFO[k].to} className="font-bold text-brand underline">{INFO[k].cta}</Link></>}</span>)}
                  </span>
                  <Switch checked={!!pub.sections[k]} label={`Mostrar: ${label}`} onChange={setSection(k)} />
                </label>
              ))}
            </div>
            <div className="mt-4">
              <label className="mb-2 block text-[13px] font-semibold text-muted" htmlFor="pub-msg">Mensaje de la familia (opcional)</label>
              <textarea id="pub-msg" rows={3} maxLength={500} disabled={!owner} value={msg ?? ''} onChange={e => setMsg(e.target.value)}
                onBlur={() => msg !== (pub.sections.message || '') && owner && save({ ...pub, sections: { ...pub.sections, message: msg } })}
                placeholder="Ej.: ¡Gracias por acompañarnos en esta etapa!" className={`${inputCls} py-3`} />
              <div className="mt-1 text-right text-xs text-muted">{(msg ?? '').length}/500</div>
            </div>
            <div className="mt-6 border-t border-line pt-5 text-[13px] font-semibold text-muted">Hitos visibles ({shown.length} de {milestones.length})</div>
            {milestones.length > 0 && shown.length === 0 && <p className="mt-2 text-[13px] font-semibold text-peach-ink">Ningún hito es público todavía: marca los que quieras mostrar.</p>}
            <div className="mt-3 flex max-h-[360px] flex-col gap-1 overflow-y-auto">
              {milestones.length === 0 && <p className="text-sm text-muted">Aún no hay hitos. Agrega uno desde Inicio.</p>}
              {milestones.map(m => (
                <div key={m.id} className="flex min-h-11 items-center gap-1 rounded-xl px-2 hover:bg-sand">
                  <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
                    <input type="checkbox" className="size-5 accent-brand" disabled={!owner} checked={!!m.is_public} onChange={() => toggleMilestone(m)} />
                    <span className="flex-1 text-[15px] font-semibold">{m.title}</span>
                    {!!m.is_public && <Pill>Público</Pill>}
                  </label>
                  {!!m.is_public && <button type="button" disabled={!owner} onClick={() => toggleFavorite(m)} aria-pressed={!!m.is_favorite} aria-label={m.is_favorite ? `Quitar «${m.title}» de los favoritos` : `Marcar «${m.title}» como favorito`}
                    className={`flex size-11 flex-none items-center justify-center rounded-full disabled:opacity-50 ${m.is_favorite ? 'text-butter-ink' : 'text-muted hover:text-ink'}`}><Icon name="star" size={22} className={m.is_favorite ? 'fill-butter' : ''} /></button>}
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">La estrella marca los favoritos: la portada muestra hasta 6 (los favoritos primero y, si faltan, los más recientes). La página de momentos muestra todos los públicos.</p>
            <p className="mt-3 text-xs leading-relaxed text-muted">Cada hito público muestra su fecha, su nota y todas sus fotos. Las fotos se guardan sin metadatos (EXIF/GPS).</p>
          </Card>

          <Card className="p-5 lg:p-6">
            <div className="flex items-center justify-between gap-3"><H2>Foto de portada</H2>
              {coverId && canEdit && <button onClick={() => setAsk({ kind: 'cover' })} className="min-h-11 px-2 text-sm font-bold text-brand">Quitar portada</button>}</div>
            <p className="mb-3 mt-1 text-[13px] text-muted">{coverId ? 'Sube una foto propia o elige otra de tus hitos.' : 'Sin portada: se muestra un fondo de colores. Sube una foto propia o elige una de tus hitos.'}</p>
            {coverId && <div className="mb-3">
              <FramedImg src={photoSrc(baby.id, coverId, 'file')} frame={coverFrame} alt="Portada actual" className="aspect-[2/1] w-full rounded-2xl bg-sand" />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 text-[13px] text-muted">{ownCover ? <><b className="text-ink">Portada propia.</b> No aparece en ningún hito.</> : 'Foto de un hito.'}</div>
                {canEdit && <button type="button" onClick={() => setFraming(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-bold text-ink hover:bg-field"><Icon name="image" size={18} />Encuadrar</button>}
              </div>
            </div>}
            {canEdit && <label className={`mb-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-bold text-ink hover:bg-field ${upCover ? 'pointer-events-none opacity-60' : ''}`}>
              <Icon name="image" size={18} />{upCover ? 'Subiendo…' : ownCover ? 'Cambiar portada propia' : 'Subir portada propia'}
              <input type="file" accept="image/*" className="sr-only" onChange={uploadCover} />
            </label>}
            {photos.length > 0 && <>
              <div className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">O elige de tus hitos</div>
              <div className="grid max-h-[300px] grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6">
                {photos.map(p => (
                  <button key={p.id} type="button" disabled={!canEdit} aria-pressed={coverId === p.id} aria-label="Usar esta foto como portada" onClick={() => setCover(p.id)}
                    className="relative aspect-square overflow-hidden rounded-xl outline-none hover:opacity-85 focus-visible:ring-2 focus-visible:ring-brand/60">
                    <img src={photoSrc(baby.id, p.id)} alt="" loading="lazy" className="size-full object-cover" />
                    {coverId === p.id && <span className="absolute inset-0 rounded-xl ring-[3px] ring-inset ring-brand"><span className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">✓</span></span>}
                  </button>
                ))}
              </div></>}
          </Card>
        </div>

        <div className="min-w-0 lg:sticky lg:top-6">
          <div className="mb-3 text-[13px] font-semibold text-muted">Vista previa</div>
          <div className="max-h-[720px] overflow-y-auto rounded-[28px] border-[6px] border-ink/90 bg-cream">
            {prev && <PublicPage preview baby={prev.baby} milestones={prev.milestones} milestonesTotal={prev.milestones_total} growth={prev.growth} extras={prev.extras} slug={pub.slug} photoUrl={(id, full) => photoSrc(baby.id, id, full ? 'file' : 'thumb')} relativePhotoUrl={(p) => relativePhotoSrc(baby.id, p.id, 'x')} />}
          </div>
        </div>
      </div>
      {framing && coverId && <FrameEditor title="Encuadrar la portada" src={photoSrc(baby.id, coverId, 'file')} frame={coverFrame} aspect={3 / 2}
        previews={[{ label: 'En el celular', aspect: 4 / 3 }, { label: 'En computador', aspect: 2 / 1 }]}
        onSave={async (fr) => { await saveFrame(baby.id, coverId, fr); await loadData(); }} onClose={() => setFraming(false)} />}
      {ask?.kind === 'cover' && <ConfirmModal title="Quitar la portada" confirmLabel="Quitar portada" busyLabel="Quitando…" onConfirm={() => setCover(null)} onClose={() => setAsk(null)}>¿Quitar la portada de la página pública?{ownCover ? ' Tu foto de portada propia se eliminará.' : ''}</ConfirmModal>}
      {ask?.kind === 'on' && <ConfirmModal danger={false} title="Activar la página pública" confirmLabel="Activar" busyLabel="Activando…" onConfirm={() => save({ ...pub, active: true })} onClose={() => setAsk(null)}>Cualquier persona que tenga el enlace podrá ver lo que hayas elegido mostrar. Puedes pausarla cuando quieras.</ConfirmModal>}
      {ask?.kind === 'off' && <ConfirmModal danger={false} title="Pausar la página pública" confirmLabel="Pausar" busyLabel="Pausando…" onConfirm={() => save({ ...pub, active: false })} onClose={() => setAsk(null)}>Nadie podrá ver la página hasta que la actives de nuevo. El enlace se conserva.</ConfirmModal>}
    </div>
  );
}
