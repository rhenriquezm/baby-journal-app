import { useEffect, useRef } from 'react';
import { Icon } from './ui.jsx';

const FOCUSABLE = 'button:not([disabled])';

// Visor de álbum a pantalla completa: anterior/siguiente, flechas, deslizar, contador y Escape.
// items: [{ id, title, caption }]; src(id) devuelve la URL grande.
export default function Lightbox({ items, index, onIndex, onClose, src }) {
  const box = useRef(null);
  const touch = useRef(null);
  const n = items.length;
  const cur = items[index];
  const st = useRef({});
  st.current = { index, n, onIndex, onClose };
  const go = (d) => { const { index: i, n: len, onIndex: set } = st.current; if (len > 1) set((i + d + len) % len); };

  useEffect(() => {
    const prev = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus({ preventScroll: true });
    const k = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); st.current.onClose(); }
      else if (e.key === 'ArrowLeft') { e.stopPropagation(); go(-1); }
      else if (e.key === 'ArrowRight') { e.stopPropagation(); go(1); }
      else if (e.key === 'Tab') {
        e.stopPropagation();
        const f = [...box.current.querySelectorAll(FOCUSABLE)];
        if (!f.length) { e.preventDefault(); return; }
        const first = f[0], last = f[f.length - 1], a = document.activeElement;
        if (!box.current.contains(a) || (e.shiftKey && (a === first || a === box.current))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', k, true);
    return () => {
      window.removeEventListener('keydown', k, true);
      document.body.style.overflow = overflow;
      if (prev && prev.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);

  // Precarga las vecinas para que el cambio sea inmediato
  useEffect(() => {
    if (n < 2) return;
    [-1, 1].forEach(d => { const it = items[(index + d + n) % n]; if (it) new Image().src = src(it.id); });
  }, [index]);

  if (!cur) return null;
  const onTouchStart = (e) => { const t = e.touches[0]; touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; };
  const onTouchEnd = (e) => {
    const s = touch.current; touch.current = null;
    if (!s) return;
    const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  };
  const nav = 'absolute top-1/2 hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink sm:flex';
  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Álbum de fotos" onClick={onClose} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      className="fixed inset-0 z-[60] flex touch-pan-y flex-col bg-ink/90 outline-none">
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))] text-white">
        <span aria-live="polite" className="rounded-full bg-white/15 px-3 py-1 text-sm font-bold">{index + 1} / {n}</span>
        <button type="button" aria-label="Cerrar" onClick={(e) => { e.stopPropagation(); onClose(); }} className="flex size-11 items-center justify-center rounded-full bg-white/90 text-ink"><Icon name="close" /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16">
        <img key={cur.id} src={src(cur.id)} alt={cur.title || ''} onClick={(e) => e.stopPropagation()} draggable={false} className="max-h-full max-w-full select-none rounded-2xl object-contain" />
        {n > 1 && <>
          <button type="button" aria-label="Foto anterior" onClick={(e) => { e.stopPropagation(); go(-1); }} className={`${nav} left-3`}><Icon name="back" /></button>
          <button type="button" aria-label="Foto siguiente" onClick={(e) => { e.stopPropagation(); go(1); }} className={`${nav} right-3`}><Icon name="back" className="rotate-180" /></button>
        </>}
      </div>
      <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-center text-white">
        {cur.title && <div className="text-base font-bold">{cur.title}</div>}
        {cur.caption && <div className="mt-0.5 text-xs font-semibold text-white/80">{cur.caption}</div>}
        {n > 1 && <div className="mt-1 text-xs text-white/60 sm:hidden">Desliza para ver más fotos</div>}
      </div>
    </div>
  );
}
