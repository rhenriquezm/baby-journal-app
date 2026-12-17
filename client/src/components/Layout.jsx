import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/store.jsx';
import { Icon, initial } from './ui.jsx';
import AddMilestone from './AddMilestone.jsx';

const NAV = [
  { to: '/', label: 'Inicio', icon: 'home', end: true },
  { to: '/controles', label: 'Controles', icon: 'chart' },
  { to: '/historia', label: 'Mi historia', icon: 'heart' },
  { to: '/publico', label: 'Público', icon: 'globe' },
  { to: '/familia', label: 'Familia', icon: 'user' },
];

function BabySwitcher({ align = 'right' }) {
  const { babies, baby, selectBaby } = useApp();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  if (!baby) return null;
  return (
    <div className="relative">
      <button aria-label="Cambiar de bebé" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex size-11 items-center justify-center rounded-full border-2 border-white bg-peach text-base font-bold text-peach-ink shadow-[0_0_0_1px_#EDE4DA]">{initial(baby.name)}</button>
      {open && (
        <div className={`absolute z-30 mt-2 w-56 rounded-2xl border border-line bg-white p-1.5 shadow-lg ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {babies.map(b => (
            <button key={b.id} onClick={() => { selectBaby(b.id); setOpen(false); nav('/'); }}
              className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold hover:bg-sand ${b.id === baby.id ? 'text-brand' : ''}`}>
              <span className="flex size-7 items-center justify-center rounded-full bg-peach text-xs font-bold text-peach-ink">{initial(b.name)}</span>{b.name}
            </button>
          ))}
          <button onClick={() => { setOpen(false); nav('/nuevo-bebe'); }} className="min-h-11 w-full rounded-xl px-3 text-left text-sm font-bold text-brand hover:bg-sand">+ Agregar bebé</button>
        </div>
      )}
    </div>
  );
}
export { BabySwitcher };

export default function Layout() {
  const { baby, canEdit, user, onLogout } = useApp();
  const [adding, setAdding] = useState(false);
  const link = ({ isActive }) => `flex min-h-[52px] min-w-12 flex-col items-center justify-center gap-[3px] text-[11px] ${isActive ? 'font-bold text-brand' : 'font-semibold text-muted'}`;
  const side = ({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-[15px] font-semibold transition-colors ${isActive ? 'bg-white text-brand shadow-[0_0_0_1px_#EDE4DA]' : 'text-muted hover:bg-sand'}`;

  return (
    <div className="min-h-screen lg:flex">
      {/* Barra lateral (escritorio) */}
      <aside className="sticky top-0 hidden h-screen w-[264px] flex-none flex-col border-r border-line bg-[#F7F1E9] p-5 lg:flex print:hidden">
        <div className="font-display text-xl font-semibold">Diario de hitos</div>
        {baby && <div className="mt-5 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_0_0_1px_#EDE4DA]">
          <BabySwitcher align="left" />
          <div className="min-w-0"><div className="text-xs font-semibold text-muted">Diario de</div><div className="truncate text-[15px] font-bold">{baby.name}</div></div>
        </div>}
        <nav aria-label="Navegación principal" className="mt-6 flex flex-col gap-1">
          {NAV.map(n => <NavLink key={n.to} to={n.to} end={n.end} className={side}><Icon name={n.icon} size={22} />{n.label}</NavLink>)}
          <NavLink to="/pdf" className={side}><Icon name="doc" size={22} />PDF del historial</NavLink>
        </nav>
        {canEdit && <button onClick={() => setAdding(true)} className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-brand text-[15px] font-bold text-white hover:bg-brand-dark"><Icon name="plus" size={20} stroke={2.2} />Agregar hito</button>}
        <div className="mt-auto border-t border-line pt-4">
          <div className="truncate text-xs text-muted">{user.email}</div>
          <button onClick={onLogout} className="mt-1 flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-ink"><Icon name="out" size={18} />Cerrar sesión</button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 pb-28 lg:pb-12">
        <div className="mx-auto w-full max-w-[1080px] px-5 pt-8 lg:px-12 lg:pt-12"><Outlet context={{ openAdd: () => setAdding(true) }} /></div>
      </main>

      {/* Barra inferior (móvil) */}
      <nav aria-label="Navegación principal" className="fixed inset-x-0 bottom-0 z-20 flex h-[76px] items-center justify-around border-t border-line bg-white px-2 lg:hidden print:hidden">
        <NavLink to="/" end className={link}><Icon name="home" />Inicio</NavLink>
        <NavLink to="/controles" className={link}><Icon name="chart" />Controles</NavLink>
        <NavLink to="/historia" className={link}><Icon name="heart" />Historia</NavLink>
        <button aria-label="Agregar hito o foto" disabled={!canEdit} onClick={() => setAdding(true)}
          className="-mt-[26px] flex size-14 items-center justify-center rounded-full border-4 border-cream bg-brand text-white disabled:opacity-40"><Icon name="plus" size={26} stroke={2.2} /></button>
        <NavLink to="/publico" className={link}><Icon name="globe" />Público</NavLink>
        <NavLink to="/familia" className={link}><Icon name="user" />Familia</NavLink>
      </nav>

      {adding && <AddMilestone onClose={() => setAdding(false)} />}
    </div>
  );
}
