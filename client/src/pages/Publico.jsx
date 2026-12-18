import { useEffect, useState } from 'react';
import { api, photoSrc, relativePhotoSrc } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import PublicPage from '../components/PublicPage.jsx';
import { Card, ErrorText, H2, Icon, PageHeader, Pill, Switch, inputCls } from '../components/ui.jsx';

export default function Publico() {
  const { baby, milestones, loadData } = useApp();
  const [pub, setPub] = useState(null);
  const [prev, setPrev] = useState(null);
  const [msg, setMsg] = useState(null);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const owner = baby?.role === 'owner';

  useEffect(() => { if (baby) { setPub(null); setMsg(null); api(`/babies/${baby.id}/public`).then(p => { setPub(p); setMsg(p.sections.message || ''); }); } }, [baby?.id]);
  // La vista previa es el mismo contenido que verá el público (aunque la página esté pausada)
  const loadPreview = () => baby && api(`/babies/${baby.id}/public/preview`).then(setPrev).catch(() => {});
  useEffect(() => { loadPreview(); }, [baby?.id, pub?.sections, milestones]);
  if (!baby || !pub) return null;

  const save = async (next) => {
    setErr('');
    try { setPub(await api(`/babies/${baby.id}/public`, 'PUT', { active: next.active, sections: { ...next.sections, message: next.sections.message || '' } })); } catch (e) { setErr(e.message); }
  };
  const toggleMilestone = async (m) => { await api(`/babies/${baby.id}/milestones/${m.id}`, 'PATCH', { is_public: !m.is_public }); loadData(); };
  const url = pub.slug ? `${location.origin}/b/${pub.slug}` : '';
  const copy = async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const shown = milestones.filter(m => m.is_public);
  const setSection = (k) => (v) => owner && save({ ...pub, sections: { ...pub.sections, [k]: v } });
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
              <Switch checked={pub.active} label="Página pública activa" onChange={(v) => (owner && (!v || consent || pub.slug)) ? save({ ...pub, active: v }) : setErr(owner ? 'Marca la casilla de consentimiento para activarla.' : 'Solo el dueño puede cambiar esto.')} />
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
                  <span className="min-w-0"><span className="block text-[15px] font-semibold">{label}</span><span className="block text-[13px] leading-snug text-muted">{hint}</span></span>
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
            <div className="mt-3 flex max-h-[360px] flex-col gap-1 overflow-y-auto">
              {milestones.length === 0 && <p className="text-sm text-muted">Aún no hay hitos. Agrega uno desde Inicio.</p>}
              {milestones.map(m => (
                <label key={m.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-sand">
                  <input type="checkbox" className="size-5 accent-brand" disabled={!owner} checked={!!m.is_public} onChange={() => toggleMilestone(m)} />
                  <span className="flex-1 text-[15px] font-semibold">{m.title}</span>
                  {!!m.is_public && <Pill>Público</Pill>}
                </label>
              ))}
            </div>
            <p className="mt-5 text-xs leading-relaxed text-muted">Se muestra la foto destacada de cada hito público y la portada. Todas las fotos se guardan sin metadatos (EXIF/GPS). Elige la portada desde la foto de un hito, con “Usar como portada”.</p>
          </Card>
        </div>

        <div className="min-w-0 lg:sticky lg:top-6">
          <div className="mb-3 text-[13px] font-semibold text-muted">Vista previa</div>
          <div className="max-h-[720px] overflow-y-auto rounded-[28px] border-[6px] border-ink/90 bg-cream">
            {prev && <PublicPage preview baby={prev.baby} milestones={prev.milestones} growth={prev.growth} extras={prev.extras} slug={pub.slug} photoUrl={(id, full) => photoSrc(baby.id, id, full ? 'file' : 'thumb')} relativePhotoUrl={(p) => relativePhotoSrc(baby.id, p.id, 'x')} />}
          </div>
        </div>
      </div>
    </div>
  );
}
