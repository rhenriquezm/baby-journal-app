import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/store.jsx';
import { ageMonthsFloat, ageShort, cm, fmtDayYear, fmtShort, kg } from '../lib/dates.js';
import { METRICS, status } from '../lib/growth.js';
import GrowthChart from '../components/GrowthChart.jsx';
import AddCheckup from '../components/AddCheckup.jsx';
import ReminderModal from '../components/ReminderModal.jsx';
import { NextCheckup } from './Home.jsx';
import { api } from '../lib/api.js';
import { Button, Card, ConfirmModal, Icon, PageHeader } from '../components/ui.jsx';

export default function Controles() {
  const { baby, checkups, canEdit, loadData } = useApp();
  const [deleting, setDeleting] = useState(null);
  const [editing, setEditing] = useState(null);
  const [metric, setMetric] = useState('weight');
  const [adding, setAdding] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const nav = useNavigate();
  if (!baby) return null;
  const latest = (key) => checkups.find(c => c[key] != null);
  const tiles = [
    ['weight', 'Peso', latest('weight_kg'), 'weight_kg', kg],
    ['height', 'Talla', latest('height_cm'), 'height_cm', cm],
    ['head', 'Cabeza', latest('head_cm'), 'head_cm', cm],
  ];
  return (
    <div>
      <PageHeader title="Controles" subtitle={`Crecimiento según curvas de la OMS${baby.sex ? '' : ' (sin sexo indicado: se usa la referencia de niño)'}`} />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start lg:gap-8">
        <div className="min-w-0">
          <div role="tablist" aria-label="Medida" className="flex gap-1 rounded-full bg-lilac/60 p-1">
            {Object.entries(METRICS).map(([k, m]) => (
              <button key={k} role="tab" aria-selected={metric === k} onClick={() => setMetric(k)}
                className={`min-h-11 flex-1 rounded-full text-sm ${metric === k ? 'bg-white font-bold shadow-[0_1px_2px_rgba(38,50,58,0.12)]' : 'font-semibold text-muted'}`}>{m.label}</button>
            ))}
          </div>
          <Card className="mt-4 px-4 pb-3 pt-4">
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-[15px] font-bold">{METRICS[metric].title}</div>
              <div className="text-xs text-muted">Zona sombreada: percentil 3 a 97</div>
            </div>
            <GrowthChart metric={metric} baby={baby} checkups={checkups} />
          </Card>

        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <div className="grid grid-cols-3 gap-3 lg:grid-cols-1">
            {tiles.map(([m, label, c, key, fmt]) => (
              <Card key={m} className="rounded-2xl p-3.5 lg:flex lg:items-center lg:justify-between lg:px-5 lg:py-4">
                <div><div className="text-xs font-semibold text-muted">{label}</div><div className="mt-0.5 text-xl font-bold">{c ? fmt(c[key]) : '—'}</div></div>
                <div className="mt-0.5 text-xs font-semibold text-mist-ink">{c ? status(m, baby.sex, ageMonthsFloat(baby.birth_date, c.date), c[key]) : 'Sin datos'}</div>
              </Card>
            ))}
          </div>
          <NextCheckup />
          {canEdit && <Button className="w-full" onClick={() => setAdding(true)}>Registrar control</Button>}
          {canEdit && <Button variant="ghost" className="w-full" onClick={() => setScheduling(true)}>Programar otro control</Button>}
        </aside>
      </div>
      <section className="min-w-0">
        <h2 className="mb-4 mt-10 font-display text-xl font-semibold lg:mt-12">Historial de controles</h2>
        {checkups.length > 0 && (
          <div className="flex flex-col gap-3 sm:hidden">
            {checkups.map(c => (
              <Card key={c.id} className="px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0"><div className="text-[15px] font-bold">{fmtDayYear(c.date)}{c.time && <span className="font-semibold text-muted"> · {c.time}</span>}</div><div className="mt-0.5 text-xs font-semibold text-muted">{ageShort(baby.birth_date, c.date)}</div></div>
                  {canEdit && <div className="-mr-2 flex flex-none">
                    <button aria-label={`Editar control del ${fmtDayYear(c.date)}`} onClick={() => setEditing(c)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-brand"><Icon name="edit" size={20} /></button>
                    <button aria-label={`Eliminar control del ${fmtDayYear(c.date)}`} onClick={() => setDeleting(c)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-red-700"><Icon name="trash" size={20} /></button>
                  </div>}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[['Peso', kg(c.weight_kg)], ['Talla', cm(c.height_cm)], ['Cabeza', cm(c.head_cm)]].map(([l, v]) => (
                    <div key={l} className="rounded-2xl bg-sand/70 px-3 py-2"><div className="text-[11px] font-semibold text-muted">{l}</div><div className="text-sm font-bold">{v}</div></div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        )}
        {checkups.length > 0 && (
          <Card className="relative hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[340px] border-collapse text-[13px] sm:text-sm">
              <thead><tr className="bg-sand text-left"><th className="px-2.5 py-3 sm:px-4 font-bold">Fecha</th><th className="px-2.5 py-3 sm:px-4 font-bold">Edad</th><th className="px-2.5 py-3 sm:px-4 font-bold">Peso</th><th className="px-2.5 py-3 sm:px-4 font-bold">Talla</th><th className="px-2.5 py-3 sm:px-4 font-bold">Cabeza</th>{canEdit && <th className="w-20 px-1 py-3"><span className="sr-only">Acciones</span></th>}</tr></thead>
              <tbody>{checkups.map(c => (
                <tr key={c.id} className="border-t border-line"><td className="whitespace-nowrap px-2.5 py-3 sm:px-4">{fmtShort(c.date)}{c.time && <span className="ml-1.5 text-muted">{c.time}</span>}</td><td className="px-2.5 py-3 sm:px-4">{ageShort(baby.birth_date, c.date)}</td><td className="whitespace-nowrap px-2.5 py-3 sm:px-4">{kg(c.weight_kg)}</td><td className="whitespace-nowrap px-2.5 py-3 sm:px-4">{cm(c.height_cm)}</td><td className="whitespace-nowrap px-2.5 py-3 sm:px-4">{cm(c.head_cm)}</td>{canEdit && <td className="px-2 py-1.5"><div className="flex justify-end">
                  <button aria-label={`Editar control del ${fmtDayYear(c.date)}`} onClick={() => setEditing(c)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-brand"><Icon name="edit" size={18} /></button>
                  <button aria-label={`Eliminar control del ${fmtDayYear(c.date)}`} onClick={() => setDeleting(c)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-red-700"><Icon name="trash" size={18} /></button>
                </div></td>}</tr>
              ))}</tbody>
            </table>
          </Card>
        )}
      </section>
      {deleting && (
        <ConfirmModal title="¿Eliminar este control?" onClose={() => setDeleting(null)}
          onConfirm={async () => { await api(`/babies/${baby.id}/checkups/${deleting.id}`, 'DELETE'); await loadData(); }}>
          Se eliminará el control del <strong>{fmtDayYear(deleting.date)}</strong> y sus medidas. Esta acción no se puede deshacer.
        </ConfirmModal>
      )}
      {adding && <AddCheckup onClose={() => setAdding(false)} />}
      {scheduling && <ReminderModal onClose={() => setScheduling(false)} />}
      {editing && <AddCheckup checkup={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
