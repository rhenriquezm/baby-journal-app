import { Icon } from './ui.jsx';
import { PersonAvatar } from './PersonAvatar.jsx';

const REL_LABEL = {
  madre: 'Mamá', padre: 'Papá',
  abuela_materna: 'Abuela materna', abuelo_materno: 'Abuelo materno', abuela_paterna: 'Abuela paterna', abuelo_paterno: 'Abuelo paterno',
};
const SIDES = [
  { key: 'm', title: 'Lado materno', pill: 'bg-pink text-pink-ink', ring: 'border-pink', parent: 'madre', grand: ['abuela_materna', 'abuelo_materno'] },
  { key: 'p', title: 'Lado paterno', pill: 'bg-mist text-mist-ink', ring: 'border-mist', parent: 'padre', grand: ['abuela_paterna', 'abuelo_paterno'] },
];
const LINE = 'bg-[#CDBFE8]';

function Person({ item, side, babyId, canEdit, onOpen, onAdd }) {
  const { person, relation } = item;
  if (!person) {
    const label = REL_LABEL[relation];
    return canEdit ? (
      <button onClick={() => onAdd(relation)} aria-label={`Agregar ${label.toLowerCase()}`}
        className="flex h-full min-h-[96px] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-field bg-white/50 px-1 py-2 text-center text-muted transition-colors hover:border-brand hover:text-brand">
        <Icon name="plus" size={18} stroke={2.2} />
        <span className="text-[11px] font-bold leading-tight sm:text-xs">{label}</span>
      </button>
    ) : (
      <div className="flex h-full min-h-[96px] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line px-1 py-2 text-center text-muted/70">
        <span className="text-[11px] font-semibold leading-tight sm:text-xs">{label}</span><span className="text-xs">—</span>
      </div>
    );
  }
  const body = <>
      <PersonAvatar person={person} babyId={babyId} size={44} className="max-sm:!size-9" />
      <span className="line-clamp-2 w-full break-words text-[12px] font-bold leading-tight sm:text-sm">{person.name}</span>
      <span className="text-[10px] font-semibold leading-tight text-muted sm:text-xs">{REL_LABEL[relation]}</span>
  </>;
  // Sin onOpen (página pública) es solo lectura: sin botón ni fotos
  if (!onOpen) return <div className={`flex h-full min-h-[96px] w-full min-w-0 flex-col items-center gap-1 rounded-2xl border-2 bg-white px-1 py-2 text-center ${side.ring}`}>{body}</div>;
  return (
    <button onClick={() => onOpen(person.id)} aria-label={`Ver a ${person.name}, ${REL_LABEL[relation]}`}
      className={`flex h-full min-h-[96px] w-full min-w-0 flex-col items-center gap-1 rounded-2xl border-2 bg-white px-1 py-2 text-center shadow-[0_8px_20px_-14px_rgba(110,90,190,0.5)] transition-transform hover:-translate-y-0.5 ${side.ring}`}>{body}</button>
  );
}

// Una fila de tarjetas: cada una ocupa 2 "medias columnas" y se centra dentro de la columna de su lado.
// Las líneas se dibujan con las mismas coordenadas (en medias columnas), así siempre calzan.
function layout(items, colStart, W) {
  const n = items.length, off = W - n;
  return items.map((it, i) => ({ ...it, start: colStart + off + 2 * i, center: colStart + off + 2 * i + 1 }));
}

export default function FamilyTree({ relatives, babyName, babyId, canEdit, onOpen, onAdd }) {
  const by = (rel) => relatives.filter(r => r.relation === rel);
  // Por lado: abuelos (todos los que haya; si falta alguno de los dos parentescos, un espacio para agregarlo) y padres.
  const sides = SIDES.map(side => {
    const grand = side.grand.flatMap(rel => { const l = by(rel); return l.length ? l.map(p => ({ person: p, relation: rel })) : [{ person: null, relation: rel }]; });
    const parents = (() => { const l = by(side.parent); return l.length ? l.map(p => ({ person: p, relation: side.parent })) : [{ person: null, relation: side.parent }]; })();
    return { ...side, grand, parents, W: Math.max(2, grand.length, parents.length) };
  });
  const T = sides[0].W + sides[1].W;           // ancho total en columnas
  const cols = 2 * T;                           // y en medias columnas
  let at = 0;
  const placed = sides.map(s => { const c = at; at += 2 * s.W; return { ...s, colStart: c, mid: c + s.W, g: layout(s.grand, c, s.W), p: layout(s.parents, c, s.W) }; });
  const pct = (h) => `${(h / cols) * 100}%`;
  const grid = { display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` };
  const place = (start, span = 2) => ({ gridColumn: `${start + 1} / span ${span}` });
  const needsFan = placed.some(s => s.p.length > 1);
  const vline = (x, top, bottom) => <span key={`${x}-${top}-${bottom}`} className={`absolute w-0.5 -translate-x-1/2 ${LINE}`} style={{ left: pct(x), top, bottom }} />;
  const hline = (a, b, y) => <span className={`absolute h-0.5 -translate-y-1/2 ${LINE}`} style={{ left: pct(a), right: pct(cols - b), top: y }} />;
  const common = { babyId, canEdit, onOpen, onAdd };
  const parentCenters = placed.flatMap(s => s.p.map(i => i.center));

  return (
    <div className="w-full overflow-x-auto">
      <div style={{ minWidth: T * 58 }}>
        {/* Lados */}
        <div style={grid} className="mb-3">
          {placed.map(s => <div key={s.key} style={place(s.colStart, 2 * s.W)} className="flex justify-center"><span className={`rounded-full px-2.5 py-[3px] text-[11px] font-bold sm:text-xs ${s.pill}`}>{s.title}</span></div>)}
        </div>
        {/* Abuelos */}
        <div style={grid} className="gap-y-0">
          {placed.flatMap(s => s.g.map((it, i) => <div key={`${s.key}g${i}`} style={place(it.start)} className="min-w-0 px-0.5 sm:px-1"><Person item={it} side={s} {...common} /></div>))}
        </div>
        {/* Abuelos → padres */}
        <div aria-hidden="true" className="relative h-7">
          {placed.map(s => (
            <span key={s.key}>
              {s.g.map(it => vline(it.center, 0, '50%'))}
              {hline(s.g[0].center, s.g[s.g.length - 1].center, '50%')}
              {vline(s.mid, '50%', 0)}
            </span>
          ))}
        </div>
        {needsFan && (
          <div aria-hidden="true" className="relative h-5">
            {placed.map(s => (
              <span key={s.key}>
                {s.p.length === 1 ? vline(s.mid, 0, 0) : <>{vline(s.mid, 0, '50%')}{hline(s.p[0].center, s.p[s.p.length - 1].center, '50%')}{s.p.map(it => vline(it.center, '50%', 0))}</>}
              </span>
            ))}
          </div>
        )}
        {/* Padres */}
        <div style={grid}>
          {placed.flatMap(s => s.p.map((it, i) => <div key={`${s.key}p${i}`} style={place(it.start)} className="min-w-0 px-0.5 sm:px-1"><Person item={it} side={s} {...common} /></div>))}
        </div>
        {/* Padres → bebé */}
        <div aria-hidden="true" className="relative h-7">
          {parentCenters.map(c => vline(c, 0, '50%'))}
          {hline(Math.min(...parentCenters), Math.max(...parentCenters), '50%')}
          {vline(T, '50%', 0)}
        </div>
        <div style={grid}>
          <div style={place(T - 2, 4)} className="min-w-0 px-0.5 sm:px-1">
            <div className="flex min-h-[96px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-butter bg-butter/60 px-2 py-2 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-white text-butter-ink sm:size-12"><Icon name="star" size={22} stroke={2} /></span>
              <span className="line-clamp-2 w-full break-words text-sm font-bold leading-tight text-butter-ink">{babyName}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
