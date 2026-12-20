import { useRef, useState } from 'react';
import { Button, ErrorText, Modal } from './ui.jsx';

// Encuadre de una foto de portada: foco (x, y en %) y zoom (%). La foto original no se toca: solo se muestra distinto.
export const DEFAULT_FRAME = { x: 50, y: 50, z: 100 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Imagen que llena su caja (la clase de tamaño va en `className`) aplicando el encuadre guardado
export function FramedImg({ src, frame, alt = '', className = '', style, ...rest }) {
  const f = frame || DEFAULT_FRAME;
  const pos = `${f.x}% ${f.y}%`;
  return (
    <div className={`relative overflow-hidden ${className}`} style={style}>
      <img src={src} alt={alt} draggable={false} {...rest} className="absolute inset-0 size-full object-cover"
        style={{ objectPosition: pos, transformOrigin: pos, transform: f.z > 100 ? `scale(${f.z / 100})` : undefined }} />
    </div>
  );
}

// Editor de encuadre: arrastrar (o flechas) para mover, pellizco / control / + y − para acercar.
// `aspect` es la proporción de la caja de edición; `previews` muestra cómo quedará en otros lugares.
export function FrameEditor({ src, frame, aspect = 3 / 2, previews = [], title = 'Encuadrar foto', onSave, onClose }) {
  const [f, setF] = useState(frame || DEFAULT_FRAME);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef(null);
  const nat = useRef(null);
  const pts = useRef(new Map());
  const pinch = useRef(0);

  // Cuántos px se mueve el contenido por cada 1 % de foco, según el tamaño de la caja, de la foto y el zoom
  const pan = (dx, dy) => setF(p => {
    const el = box.current, n = nat.current;
    if (!el || !n) return p;
    const bw = el.clientWidth, bh = el.clientHeight, s = Math.max(bw / n.w, bh / n.h), z = p.z / 100;
    const mx = (bw * (z - 1) + Math.max(0, n.w * s - bw) * z) / 100, my = (bh * (z - 1) + Math.max(0, n.h * s - bh) * z) / 100;
    return { ...p, x: mx > 0.01 ? clamp(p.x - dx / mx, 0, 100) : p.x, y: my > 0.01 ? clamp(p.y - dy / my, 0, 100) : p.y };
  });
  const zoom = (z) => setF(p => ({ ...p, z: clamp(z, 100, 300) }));

  const down = (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch.current = 0; };
  const move = (e) => {
    const prev = pts.current.get(e.pointerId); if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pts.current.set(e.pointerId, cur);
    if (pts.current.size >= 2) {
      const [a, b] = [...pts.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current > 0 && d > 0) setF(p => ({ ...p, z: clamp(p.z * (d / pinch.current), 100, 300) }));
      pinch.current = d;
    } else pan(cur.x - prev.x, cur.y - prev.y);
  };
  const up = (e) => { pts.current.delete(e.pointerId); pinch.current = 0; };
  const key = (e) => {
    const step = 12, m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (m) { e.preventDefault(); pan(m[0], m[1]); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoom(f.z + 10); }
    else if (e.key === '-') { e.preventDefault(); zoom(f.z - 10); }
  };
  const save = async () => {
    setBusy(true); setErr('');
    try { await onSave({ x: Math.round(f.x), y: Math.round(f.y), z: Math.round(f.z) }); onClose(); } catch (er) { setErr(er.message); setBusy(false); }
  };
  const same = Math.round(f.x) === (frame || DEFAULT_FRAME).x && Math.round(f.y) === (frame || DEFAULT_FRAME).y && Math.round(f.z) === (frame || DEFAULT_FRAME).z;

  return (
    <Modal title={title} onClose={onClose}>
      <p className="mb-3 text-[13px] text-muted">Arrastra la foto para moverla y usa el control para acercarla. La foto original no se modifica.</p>
      <div ref={box} tabIndex={0} role="group" aria-label="Zona de encuadre. Usa las flechas para mover la foto y más o menos para acercarla."
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
        style={{ aspectRatio: aspect }} className="relative w-full cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-sand outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-brand/70">
        <img src={src} alt="" draggable={false} onLoad={(e) => { nat.current = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight }; }}
          className="pointer-events-none absolute inset-0 size-full object-cover" style={{ objectPosition: `${f.x}% ${f.y}%`, transformOrigin: `${f.x}% ${f.y}%`, transform: f.z > 100 ? `scale(${f.z / 100})` : undefined }} />
        <span aria-hidden="true" className="pointer-events-none absolute left-2 top-2 rounded-full bg-ink/60 px-2.5 py-1 text-xs font-bold text-white">Arrastra para mover</span>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button type="button" aria-label="Alejar" onClick={() => zoom(f.z - 10)} disabled={f.z <= 100} className="flex size-11 flex-none items-center justify-center rounded-full border border-field bg-white text-xl font-bold hover:bg-sand disabled:opacity-40">−</button>
        <input type="range" min={100} max={300} step={1} value={Math.round(f.z)} onChange={e => zoom(+e.target.value)} aria-label="Zoom" aria-valuetext={`${Math.round(f.z)} %`} className="h-11 min-w-0 flex-1 accent-brand" />
        <button type="button" aria-label="Acercar" onClick={() => zoom(f.z + 10)} disabled={f.z >= 300} className="flex size-11 flex-none items-center justify-center rounded-full border border-field bg-white text-xl font-bold hover:bg-sand disabled:opacity-40">+</button>
      </div>

      {previews.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Así se verá</div>
          <div className="grid grid-cols-2 gap-3">
            {previews.map(p => (
              <div key={p.label}>
                <FramedImg src={src} frame={f} className="w-full rounded-xl bg-sand" style={{ aspectRatio: p.aspect }} />
                <div className="mt-1 text-xs font-semibold text-muted">{p.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4"><ErrorText>{err}</ErrorText></div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:flex sm:justify-end">
        <Button variant="ghost" className="whitespace-nowrap px-4" onClick={() => setF({ ...DEFAULT_FRAME })} disabled={busy}>Restablecer</Button>
        <Button variant="ghost" className="whitespace-nowrap px-4" onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button className="order-first col-span-2 whitespace-nowrap sm:order-none sm:col-span-1" onClick={save} disabled={busy || same}>{busy ? 'Guardando…' : 'Guardar encuadre'}</Button>
      </div>
    </Modal>
  );
}
