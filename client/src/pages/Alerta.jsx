import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { fmtDayYear, fmtLong, today } from '../lib/dates.js';
import { useApp } from '../lib/store.jsx';
import { Button, Card, ConfirmModal, H1, Icon, Pill } from '../components/ui.jsx';
import ReminderModal from '../components/ReminderModal.jsx';

const dias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
const faltan = (d) => {
  const n = Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5);
  return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días`;
};

export default function Alerta() {
  const { baby, loaded, upcoming, loadData, canEdit } = useApp();
  const nav = useNavigate();
  const [edit, setEdit] = useState(null); // { reminder? }
  const [deleting, setDeleting] = useState(null);
  if (!baby || !loaded) return null;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="-ml-2 flex items-center gap-1">
        <button aria-label="Volver" onClick={() => nav(-1)} className="flex size-11 items-center justify-center rounded-full hover:bg-white/60"><Icon name="back" /></button>
        <H1 className="!text-2xl lg:!text-4xl">Próximos controles</H1>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">Programa todos los controles que vengan. Cada uno tiene su propio aviso por correo.</p>

      <div className="mt-6 flex flex-col gap-3">
        {upcoming.length === 0 && (
          <Card className="p-8 text-center">
            <div className="font-display text-xl font-semibold">Aún no hay controles programados</div>
            <p className="mt-1 text-sm text-muted">Agrega el próximo control de {baby.name} y te avisamos por correo.</p>
          </Card>
        )}
        {upcoming.map(r => (
          <Card key={r.id} className="flex items-start gap-3 px-4 py-4">
            <div className="hidden size-11 flex-none items-center justify-center rounded-2xl bg-peach text-peach-ink sm:flex"><Icon name="bell" size={22} /></div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="break-words text-[15px] font-bold">{r.title}</span><Pill tone="peach">{faltan(r.due_date)}</Pill></div>
              <div className="mt-1 text-sm text-muted">{fmtDayYear(r.due_date)}{r.due_time && <span className="font-semibold text-ink/80"> · {r.due_time} h</span>}</div>
              {r.notes && <div className="mt-2 rounded-2xl bg-sand/80 px-3.5 py-2.5"><div className="text-[12px] font-bold uppercase tracking-wide text-lilac-ink">Para consultar</div><p className="mt-1 whitespace-pre-line break-words text-[14px] leading-snug text-ink/85">{r.notes}</p></div>}
              <div className="mt-1.5 text-[13px] font-semibold text-mist-ink">
                {r.enabled ? `Avisa ${r.days_before.map(dias).join(', ').replace(/, ([^,]*)$/, ' y $1')} antes · ${r.recipients.length} ${r.recipients.length === 1 ? 'persona' : 'personas'}` : 'Sin aviso por correo'}
              </div>
            </div>
            {canEdit && (
              <div className="-mr-2 -mt-1 flex flex-none">
                <button aria-label={`Editar ${r.title}`} onClick={() => setEdit({ reminder: r })} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-brand"><Icon name="edit" size={20} /></button>
                <button aria-label={`Eliminar ${r.title}`} onClick={() => setDeleting(r)} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-red-700"><Icon name="trash" size={20} /></button>
              </div>
            )}
          </Card>
        ))}
      </div>

      {canEdit && <div className="pt-8"><Button className="w-full sm:w-auto" onClick={() => setEdit({})}>+ Programar un control</Button></div>}
      <p className="mt-4 text-xs leading-relaxed text-muted">Los avisos los envía una tarea programada cada 15 minutos.</p>

      {edit && <ReminderModal reminder={edit.reminder} onClose={() => setEdit(null)} />}
      {deleting && (
        <ConfirmModal title="¿Eliminar este control?" onClose={() => setDeleting(null)}
          onConfirm={async () => { await api(`/babies/${baby.id}/reminders/${deleting.id}`, 'DELETE'); await loadData(); }}>
          Se eliminará <strong>{deleting.title}</strong> del {fmtLong(deleting.due_date)} y dejará de avisarse por correo.
        </ConfirmModal>
      )}
    </div>
  );
}
