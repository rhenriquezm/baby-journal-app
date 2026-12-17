import { Icon, initial } from './ui.jsx';

const REL_LABEL = {
  madre: 'Mamá', padre: 'Papá',
  abuela_materna: 'Abuela materna', abuelo_materno: 'Abuelo materno', abuela_paterna: 'Abuela paterna', abuelo_paterno: 'Abuelo paterno',
};
const SIDES = [
  { key: 'm', title: 'Lado materno', pill: 'bg-pink text-pink-ink', avatar: 'bg-pink text-pink-ink', ring: 'border-pink', parent: 'madre', grand: ['abuela_materna', 'abuelo_materno'] },
  { key: 'p', title: 'Lado paterno', pill: 'bg-mist text-mist-ink', avatar: 'bg-mist text-mist-ink', ring: 'border-mist', parent: 'padre', grand: ['abuela_paterna', 'abuelo_paterno'] },
];
const LINE = 'bg-[#CDBFE8]';

// Une dos tarjetas de arriba con la de abajo (centros al 25 % y 75 %)
function Bridge({ className = '' }) {
  return (
    <div aria-hidden="true" className={`relative h-7 w-full ${className}`}>
      <span className={`absolute left-1/4 top-0 h-1/2 w-0.5 -translate-x-1/2 ${LINE}`} />
      <span className={`absolute left-3/4 top-0 h-1/2 w-0.5 -translate-x-1/2 ${LINE}`} />
      <span className={`absolute left-1/4 right-1/4 top-1/2 h-0.5 -translate-y-1/2 ${LINE}`} />
      <span className={`absolute left-1/2 top-1/2 h-1/2 w-0.5 -translate-x-1/2 ${LINE}`} />
    </div>
  );
}

function Person({ person, relation, side, canEdit, onOpen, onAdd }) {
  if (!person) {
    const label = REL_LABEL[relation];
    return canEdit ? (
      <button onClick={() => onAdd(relation)} aria-label={`Agregar ${label.toLowerCase()}`}
        className="flex min-h-[92px] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-field bg-white/50 px-1 py-2 text-center text-muted transition-colors hover:border-brand hover:text-brand">
        <Icon name="plus" size={18} stroke={2.2} />
        <span className="text-[11px] font-bold leading-tight sm:text-xs">{label}</span>
      </button>
    ) : (
      <div className="flex min-h-[92px] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line px-1 py-2 text-center text-muted/70">
        <span className="text-[11px] font-semibold leading-tight sm:text-xs">{label}</span><span className="text-xs">—</span>
      </div>
    );
  }
  return (
    <button onClick={() => onOpen(person)} aria-label={`Ver a ${person.name}, ${REL_LABEL[relation]}`}
      className={`flex min-h-[92px] w-full min-w-0 flex-col items-center gap-1 rounded-2xl border-2 bg-white px-1 py-2 text-center shadow-[0_8px_20px_-14px_rgba(110,90,190,0.5)] transition-transform hover:-translate-y-0.5 ${side.ring}`}>
      <span className={`flex size-9 flex-none items-center justify-center rounded-full text-sm font-bold sm:size-11 sm:text-base ${side.avatar}`}>{initial(person.name)}</span>
      <span className="line-clamp-2 w-full break-words text-[12px] font-bold leading-tight sm:text-sm">{person.name}</span>
      <span className="text-[10px] font-semibold leading-tight text-muted sm:text-xs">{REL_LABEL[relation]}</span>
    </button>
  );
}

// Una casilla puede tener más de una persona (p. ej. dos abuelas maternas); se apilan.
function Slot({ relation, relatives, ...rest }) {
  const list = relatives.filter(r => r.relation === relation);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {list.length ? list.map(p => <Person key={p.id} person={p} relation={relation} {...rest} />) : <Person relation={relation} {...rest} />}
    </div>
  );
}

export default function FamilyTree({ relatives, babyName, canEdit, onOpen, onAdd }) {
  const common = { relatives, canEdit, onOpen, onAdd };
  return (
    <div className="w-full">
      <div className="grid grid-cols-2 gap-2 sm:gap-4">
        {SIDES.map(side => (
          <div key={side.key} className="flex min-w-0 flex-col items-center">
            <span className={`mb-3 rounded-full px-2.5 py-[3px] text-[11px] font-bold sm:text-xs ${side.pill}`}>{side.title}</span>
            <div className="grid w-full grid-cols-2 items-start gap-1.5 sm:gap-3">
              {side.grand.map(g => <Slot key={g} relation={g} side={side} {...common} />)}
            </div>
            <Bridge />
            <div className="w-1/2 min-w-0 self-center"><Slot relation={side.parent} side={side} {...common} /></div>
          </div>
        ))}
      </div>
      <Bridge />
      <div className="mx-auto w-[52%] max-w-[190px]">
        <div className="flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-butter bg-butter/60 px-2 py-2 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-white text-butter-ink sm:size-12"><Icon name="star" size={22} stroke={2} /></span>
          <span className="line-clamp-2 w-full break-words text-sm font-bold leading-tight text-butter-ink">{babyName}</span>
        </div>
      </div>
    </div>
  );
}
