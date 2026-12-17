import { useEffect, useState } from 'react';
import { api, photoSrc } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import PublicPage from '../components/PublicPage.jsx';
import { Card, ErrorText, H2, Icon, PageHeader, Pill, Switch } from '../components/ui.jsx';

export default function Publico() {
  const { baby, milestones, checkups, loadData, featuredOf, coverId } = useApp();
  const [pub, setPub] = useState(null);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const owner = baby?.role === 'owner';

  useEffect(() => { if (baby) { setPub(null); api(`/babies/${baby.id}/public`).then(setPub); } }, [baby?.id]);
  if (!baby || !pub) return null;

  const save = async (next) => {
    setErr('');
    try { setPub(await api(`/babies/${baby.id}/public`, 'PUT', { active: next.active, sections: next.sections })); } catch (e) { setErr(e.message); }
  };
  const toggleMilestone = async (m) => { await api(`/babies/${baby.id}/milestones/${m.id}`, 'PATCH', { is_public: !m.is_public }); loadData(); };
  const url = pub.slug ? `${location.origin}/b/${pub.slug}` : '';
  const copy = async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const shown = milestones.filter(m => m.is_public);
  const lastCheck = checkups[0];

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
                <input type="checkbox" className="mt-0.5 size-5 flex-none accent-[#2F6F5E]" checked={consent} onChange={e => setConsent(e.target.checked)} />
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
            <label className="mt-4 flex min-h-11 items-center justify-between gap-3">
              <span className="text-[15px] font-semibold">Resumen de crecimiento</span>
              <Switch checked={!!pub.sections.growth} label="Mostrar resumen de crecimiento" onChange={(v) => owner && save({ ...pub, sections: { ...pub.sections, growth: v } })} />
            </label>
            <div className="mt-6 border-t border-line pt-5 text-[13px] font-semibold text-muted">Hitos visibles ({shown.length} de {milestones.length})</div>
            <div className="mt-3 flex max-h-[360px] flex-col gap-1 overflow-y-auto">
              {milestones.length === 0 && <p className="text-sm text-muted">Aún no hay hitos. Agrega uno desde Inicio.</p>}
              {milestones.map(m => (
                <label key={m.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-sand">
                  <input type="checkbox" className="size-5 accent-[#2F6F5E]" disabled={!owner} checked={!!m.is_public} onChange={() => toggleMilestone(m)} />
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
            <PublicPage preview baby={{ ...baby, cover_photo_id: coverId }} milestones={shown.map(m => ({ ...m, photo_id: featuredOf(m.id)?.id }))} growth={pub.sections.growth ? (lastCheck || {}) : null} photoUrl={(id, full) => photoSrc(baby.id, id, full ? 'file' : 'thumb')} />
          </div>
        </div>
      </div>
    </div>
  );
}
