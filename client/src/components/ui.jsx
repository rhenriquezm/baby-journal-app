import { useEffect, useId, useRef, useState } from 'react';

const P = {
  home: <path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  chart: <><path d="M3 4v16h18" /><path d="M7 15l4-5 3 3 5-7" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  heart: <path d="M12 21s-8-4.9-9.5-10A5 5 0 0 1 12 7a5 5 0 0 1 9.500 4C20 16.100 12 21 12 21z" />,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10 21a2 2 0 0 0 4 0" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  doc: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>,
  edit: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="M14 6l4 4" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3" /></>,
  star: <path d="M12 3l2.600 5.600 6.100.7-4.500 4.200 1.200 6L12 16.500 6.600 19.500l1.200-6L3.300 9.300l6.100-.7z" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.500" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 21V5M9 7h6M9 11h6" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.800" /><path d="M21 16l-5-5-8 8" /></>,
  moon: <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400" /></>,
  more: <><circle cx="5" cy="12" r="1.200" /><circle cx="12" cy="12" r="1.200" /><circle cx="19" cy="12" r="1.200" /></>,
  pregnant: <><circle cx="10" cy="4.500" r="2.300" /><path d="M9.500 8C7.500 9 7 12 8 14.500c.5 1.500.5 3 .5 6.500H13c1.500-3.500 5-3.500 5-7 0-3-3-3.500-4.500-6C12.500 6.500 11 7.500 9.500 8z" /></>,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13" /><path d="M12 8C10 8 7.500 7 7.500 5.200 7.500 3.500 10 3.500 12 8c2-4.500 4.500-4.500 4.500-2.800C16.500 7 14 8 12 8z" /></>,
  out: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></>,
};
export const Icon = ({ name, size = 24, stroke = 1.8, className = '' }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className={className}>{P[name]}</svg>
);

export const Card = ({ className = '', children, ...p }) => <div className={`rounded-[22px] border border-line bg-white shadow-[0_10px_28px_-16px_rgba(110,90,190,0.4)] ${className}`} {...p}>{children}</div>;
const TONES = {
  mist: 'bg-mist text-mist-ink', peach: 'bg-peach text-peach-ink', lilac: 'bg-lilac text-lilac-ink',
  mint: 'bg-mint text-mint-ink', butter: 'bg-butter text-butter-ink', pink: 'bg-pink text-pink-ink',
};
const TONE_KEYS = ['lilac', 'mint', 'butter', 'pink', 'mist', 'peach'];
// Un color pastel estable por texto (p. ej. por categoría)
export const toneFor = (s = '') => TONE_KEYS[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % TONE_KEYS.length];
export const Pill = ({ tone = 'mist', className = '', children, ...rest }) => (
  <span {...rest} className={`inline-block whitespace-nowrap rounded-full px-2.5 py-[3px] text-xs font-bold ${TONES[tone] || TONES.mist} ${className}`}>{children}</span>
);
export const IconBox = ({ name, tone = 'mist' }) => (
  <div className={`flex size-10 flex-none items-center justify-center rounded-2xl ${tone === 'peach' ? 'bg-white text-peach-ink' : 'bg-mist text-mist-ink'}`}><Icon name={name} size={22} /></div>
);
export const PageHeader = ({ title, subtitle, children }) => (
  <header className="mb-7 lg:mb-9">
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[32px] font-semibold leading-[1.1] lg:text-5xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm leading-relaxed text-muted lg:text-base">{subtitle}</p>}
      </div>
      {children && <div data-page-actions className="relative z-10 flex-none">{children}</div>}
    </div>
  </header>
);
export const H1 = ({ children, className = '' }) => <h1 className={`font-display text-[32px] font-semibold leading-[1.1] ${className}`}>{children}</h1>;
export const H2 = ({ children, className = '' }) => <h2 className={`font-display text-xl font-semibold ${className}`}>{children}</h2>;
export const PhotoSlot = ({ children = 'Foto', className = '', tone = 'mist' }) => (
  <div className={`flex items-center justify-center text-[13px] ${tone === 'mist' ? 'bg-mist text-mist-ink' : 'bg-lilac text-lilac-ink'} ${className}`}>{children}</div>
);

const btn = {
  primary: 'bg-brand text-white shadow-[0_8px_18px_-8px_rgba(90,103,216,0.7)] hover:bg-brand-dark',
  soft: 'bg-white text-peach-ink hover:bg-white/80',
  ghost: 'border border-field bg-white text-ink hover:bg-sand',
};
export const Button = ({ variant = 'primary', className = '', ...p }) => (
  <button className={`min-h-12 rounded-full px-6 text-base font-bold transition-colors disabled:opacity-50 ${btn[variant]} ${className}`} {...p} />
);

export const Field = ({ label, children }) => (
  <label className="block min-w-0"><span className="mb-2 block text-[13px] font-semibold text-muted">{label}</span>{children}</label>
);
export const inputCls = 'min-h-12 w-full rounded-2xl border border-field bg-white px-3.5 text-[15px] text-ink placeholder:text-muted/70';

export function Switch({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative h-8 w-[52px] flex-none rounded-2xl transition-colors ${checked ? 'bg-brand' : 'bg-field'}`}>
      <span className={`absolute top-[3px] size-[26px] rounded-full bg-white transition-all ${checked ? 'left-[23px]' : 'left-[3px]'}`} />
    </button>
  );
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
export function Modal({ title, onClose, children }) {
  const box = useRef(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement;
    const el = box.current;
    // En pantallas táctiles no se enfoca ningún campo (abriría el teclado y taparía el formulario)
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    (coarse ? el : el.querySelector('input:not([type=hidden]),select,textarea') || el).focus({ preventScroll: true });
    const k = (e) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll(FOCUSABLE)].filter(n => n.offsetParent !== null);
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1];
      if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
  return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; if (prev && prev.isConnected) prev.focus({ preventScroll: true }); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="max-h-[92vh] max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[32px] bg-cream p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none sm:max-w-lg sm:rounded-[32px] sm:p-7">
        <div className="mb-6 flex items-center justify-between gap-3">
          <H2 className="!text-2xl"><span id={titleId}>{title}</span></H2>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-sand"><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Indicador de carga accesible
export const Loading = ({ label = 'Cargando…', className = 'py-16' }) => (
  <div role="status" className={`flex items-center justify-center gap-3 text-muted ${className}`}>
    <span aria-hidden="true" className="dh-spin size-5 rounded-full border-[3px] border-field border-t-brand" />{label}
  </div>
);

export function ConfirmModal({ title, children, confirmLabel = 'Eliminar', busyLabel = 'Eliminando…', danger = true, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => { setBusy(true); setErr(''); try { await onConfirm(); onClose(); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <Modal title={title} onClose={onClose}>
      <div className="text-[15px] leading-relaxed text-ink/80">{children}</div>
      {err && <div className="mt-3"><ErrorText>{err}</ErrorText></div>}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancelar</Button>
        <button onClick={go} disabled={busy} className={`min-h-12 rounded-full px-6 text-base font-bold text-white disabled:opacity-50 ${danger ? 'bg-red-700 hover:bg-red-800' : 'bg-brand hover:bg-brand-dark'}`}>{busy ? busyLabel : confirmLabel}</button>
      </div>
    </Modal>
  );
}
export const ErrorText = ({ children }) => children ? <p role="alert" className="text-sm font-medium text-red-700">{children}</p> : null;
export const initial = (s = '?') => s.trim().charAt(0).toUpperCase();
