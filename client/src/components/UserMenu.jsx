import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, initial } from './ui.jsx';

export const Avatar = ({ name, size = 40 }) => (
  <span aria-hidden="true" style={{ width: size, height: size }} className="flex flex-none items-center justify-center rounded-full bg-mist text-base font-bold text-mist-ink">{initial(name || '?')}</span>
);

// Menú de usuario de la barra lateral: avatar con iniciales y nombre; abre «Mi cuenta» y «Cerrar sesión»
export default function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const btn = useRef(null);
  const nav = useNavigate();
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector('[role="menuitem"]')?.focus();
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  // Flechas arriba/abajo entre los elementos del menú
  const arrows = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...box.current.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };
  const row = 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold hover:bg-sand focus-visible:bg-sand';
  return (
    <div className="relative" ref={box} onKeyDown={open ? arrows : undefined}>
      <button ref={btn} aria-haspopup="menu" aria-expanded={open} aria-label={`Menú de ${user.name}`} onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-white/70">
        <Avatar name={user.name} />
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{user.name}</span><span className="block truncate text-[12px] text-muted">{user.email}</span></span>
        <Icon name="chevron" size={16} className={open ? '-rotate-90' : 'rotate-90'} />
      </button>
      {open && (
        <div role="menu" aria-label="Mi cuenta" className="absolute inset-x-0 bottom-full z-30 mb-2 rounded-2xl border border-line bg-white p-1.5 shadow-lg">
          <button role="menuitem" className={row} onClick={() => { setOpen(false); nav('/cuenta'); }}><Icon name="user" size={18} />Mi cuenta</button>
          <button role="menuitem" className={row} onClick={() => { setOpen(false); onLogout(); }}><Icon name="out" size={18} />Cerrar sesión</button>
        </div>
      )}
    </div>
  );
}
