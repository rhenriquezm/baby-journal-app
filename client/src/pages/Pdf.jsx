import { useMemo, useState } from 'react';
import { useApp } from '../lib/store.jsx';
import { photoSrc } from '../lib/api.js';
import { ageLongAt, cm, fmtDay, fmtDayYear, kg, mes, cap, today } from '../lib/dates.js';
import { Button, Card, H1, PhotoSlot } from '../components/ui.jsx';

// Hoja tipo A4 imprimible. "Descargar PDF" abre el diálogo de impresión → Guardar como PDF.
export default function Pdf() {
  const { baby, milestones, checkups, coverId, featuredOf } = useApp();
  const Img = ({ id, className, kind = 'thumb' }) => <img src={photoSrc(baby.id, id, kind)} alt="" className={`object-cover ${className}`} />;
  const [from, setFrom] = useState(baby?.birth_date || '');
  const [to, setTo] = useState(today());
  const [sec, setSec] = useState({ growth: true, highlights: true, timeline: true });

  const inRange = (d) => (!from || d >= from) && (!to || d <= to);
  const ms = useMemo(() => milestones.filter(m => inRange(m.date)), [milestones, from, to]);
  const cs = useMemo(() => checkups.filter(c => inRange(c.date)).sort((a, b) => a.date.localeCompare(b.date)), [checkups, from, to]);
  const timeline = useMemo(() => [...ms.map(m => ({ d: m.date, t: m.title + (m.note ? `. ${m.note}` : '') })), ...cs.map(c => ({ d: c.date, t: 'Control médico' + (c.notes ? `. ${c.notes}` : '') }))].sort((a, b) => b.d.localeCompare(a.d)), [ms, cs]);
  if (!baby) return null;
  const h2 = 'mb-2 font-display text-lg font-semibold';
  const toggle = (k, l) => <label className="flex min-h-11 items-center gap-2.5 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[#2F6F5E]" checked={sec[k]} onChange={e => setSec({ ...sec, [k]: e.target.checked })} />{l}</label>;

  return (
    <div className="lg:grid lg:grid-cols-[300px_1fr] lg:gap-8 print:block">
      <aside className="mb-8 space-y-5 lg:sticky lg:top-6 lg:mb-0 lg:self-start print:hidden">
        <H1 className="!text-3xl">PDF del historial</H1>
        <Card className="space-y-5 p-5">
          <div className="grid gap-3">
            <label className="block text-[13px] font-semibold text-muted">Desde<input type="date" value={from} onChange={e => setFrom(e.target.value)} className="mt-1.5 min-h-12 w-full rounded-xl border border-field px-2.5 text-[15px] text-ink" /></label>
            <label className="block text-[13px] font-semibold text-muted">Hasta<input type="date" value={to} max={today()} onChange={e => setTo(e.target.value)} className="mt-1.5 min-h-12 w-full rounded-xl border border-field px-2.5 text-[15px] text-ink" /></label>
          </div>
          <div>{toggle('growth', 'Crecimiento')}{toggle('highlights', 'Hitos destacados')}{toggle('timeline', 'Cronología')}</div>
          <Button className="w-full" onClick={() => window.print()}>Descargar PDF</Button>
          <p className="text-xs text-muted">Se abre el diálogo de impresión: elige “Guardar como PDF”. No se guarda nada en el servidor.</p>
        </Card>
      </aside>

      <div className="overflow-x-auto pb-4 print:overflow-visible print:pb-0">
        <div className="mx-auto flex min-h-[842px] w-[595px] flex-col gap-[18px] bg-white px-11 pb-9 pt-11 shadow-[0_2px_20px_rgba(38,50,58,0.12)] print:m-0 print:min-h-0 print:w-full print:shadow-none lg:w-[595px]">
          <div className="flex items-end gap-5">
            {coverId ? <Img id={coverId} kind="file" className="size-[150px] flex-none rounded-2xl" /> : <PhotoSlot className="size-[150px] flex-none rounded-2xl !text-xs">Foto de portada</PhotoSlot>}
            <div>
              <div className="text-[11px] font-bold tracking-[0.08em] text-muted">HISTORIAL DE HITOS Y CONTROLES</div>
              <h1 className="mt-1 font-display text-[40px] font-semibold leading-[1.05]">{baby.name}</h1>
              <div className="mt-2 text-[13px] text-muted">{from <= baby.birth_date ? 'Del nacimiento' : `Desde el ${fmtDay(from)}`} a {ageLongAt(baby.birth_date, to)} · Generado el {fmtDayYear(today())}</div>
            </div>
          </div>
          <div className="h-px bg-line" />

          {sec.growth && (
            <div>
              <h2 className={h2}>Crecimiento</h2>
              {cs.length === 0 ? <p className="text-[12.5px] text-muted">Sin controles en este rango.</p> : (
                <table className="w-full border-collapse text-[12.5px]">
                  <thead><tr className="bg-sand text-left">{['Control', 'Fecha', 'Peso', 'Talla', 'Perímetro cefálico'].map(h => <th key={h} className="px-2.5 py-2 font-bold">{h}</th>)}</tr></thead>
                  <tbody>{cs.map(c => <tr key={c.id} className="border-b border-line"><td className="px-2.5 py-2">{ageLongAt(baby.birth_date, c.date)}</td><td className="px-2.5 py-2">{cap(mes(c.date))}</td><td className="px-2.5 py-2">{kg(c.weight_kg)}</td><td className="px-2.5 py-2">{cm(c.height_cm)}</td><td className="px-2.5 py-2">{cm(c.head_cm)}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          )}

          {sec.highlights && ms.length > 0 && (
            <div>
              <h2 className={h2}>Hitos destacados</h2>
              <div className="grid grid-cols-3 gap-3">
                {ms.slice(0, 6).map(m => (
                  <div key={m.id}>{featuredOf(m.id) ? <Img id={featuredOf(m.id).id} className="h-24 w-full rounded-[10px]" /> : <PhotoSlot tone="sand" className="h-24 rounded-[10px] !text-[11px]">Foto</PhotoSlot>}
                    <div className="mt-1.5 text-[13px] font-bold">{m.title}</div><div className="text-[11.5px] text-muted">{ageLongAt(baby.birth_date, m.date)}</div></div>
                ))}
              </div>
            </div>
          )}

          {sec.timeline && (
            <div>
              <h2 className={h2}>Cronología</h2>
              {timeline.length === 0 ? <p className="text-[12.5px] text-muted">Sin registros en este rango.</p> : (
                <div className="flex flex-col gap-2 text-[12.5px]">
                  {timeline.map((t, i) => <div key={i} className="flex gap-3"><div className="w-[92px] flex-none font-bold text-brand">{fmtDay(t.d).replace(/ de /, ' ')}</div><div>{t.t}</div></div>)}
                </div>
              )}
            </div>
          )}

          <div className="mt-auto flex justify-between border-t border-line pt-2.5 text-[11px] text-muted"><span>Diario de hitos · Documento privado</span><span>{baby.name}</span></div>
        </div>
      </div>
    </div>
  );
}
