import { Badge, Toasts, useNotificationFeed } from './Notifications.jsx';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/store.jsx';
import { Icon, Modal, initial } from './ui.jsx';
import AddMilestone from './AddMilestone.jsx';
import PasswordModal from './PasswordModal.jsx';
import { Doodles, Logo } from './Brand.jsx';

const BORN_NAV = [
  { to: '/', label: 'Inicio', icon: 'home', end: true },
  { to: '/sueno', label: 'Sueño', icon: 'moon' },
  { to: '/blog', label: 'Blog', icon: 'book' },
  { to: '/controles', label: 'Controles', icon: 'chart' },
  { to: '/historia', label: 'Mi historia', icon: 'heart' },
  { to: '/cumpleanos', label: 'Cumpleaños', icon: 'gift' },
  { to: '/publico', label: 'Público', icon: 'globe' },
  { to: '/familia', label: 'Familia', icon: 'user' },
];

const UNBORN_NAV = [
  { to: '/', label: 'Embarazo', icon: 'pregnant', end: true },
  { to: '/blog', label: 'Blog', icon: 'book' },
  { to: '/historia', label: 'Mi historia', icon: 'heart' },
  { to: '/familia', label: 'Familia', icon: 'user' },
];

function BabySwitcher({ align = 'right' }) {
  const { babies, baby, selectBaby } = useApp();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!baby) return null;
  const others = babies.filter(b => b.id !== baby.id);
  return (
    <div className="relative" ref={box}>
      <button aria-label={`Bebé: ${baby.name}. Cambiar de bebé`} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex size-11 items-center justify-center rounded-full border-2 border-white bg-peach text-base font-bold text-peach-ink shadow-[0_0_0_1px_var(--color-line)]">{initial(baby.name)}</button>
      {open && (
        <div className={`absolute z-30 mt-2 w-56 rounded-2xl border border-line bg-white p-1.5 shadow-lg ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {others.map(b => (
            <button key={b.id} onClick={() => { selectBaby(b.id); setOpen(false); nav('/'); }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left text-sm font-semibold hover:bg-sand">
              <span className="flex size-9 flex-none items-center justify-center rounded-full bg-peach text-sm font-bold text-peach-ink">{initial(b.name)}</span>
              <span className="min-w-0"><span className="block leading-snug">{b.name}</span>{!b.born && <span className="block text-[12px] font-medium text-muted">Esperando</span>}</span>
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
  const [more, setMore] = useState(false);
  const [pwd, setPwd] = useState(false);
  const feed = useNotificationFeed(baby);
  const { pathname } = useLocation();
  const main = useRef(null);
  const unborn = !!baby && !baby.born;
  const hasPreg = !!baby && (unborn || !!baby.has_pregnancy);
  const NAV = unborn ? UNBORN_NAV : hasPreg ? [...BORN_NAV.slice(0, 6), { to: '/embarazo', label: 'Embarazo', icon: 'pregnant' }, ...BORN_NAV.slice(6)] : BORN_NAV;
  const moreItems = unborn
    ? [['/historia', 'heart', 'Mi historia'], ['/familia', 'user', 'Familia'], ['/alerta', 'bell', 'Avisos por correo'], ['/notificaciones', 'bell', 'Notificaciones']]
    : [['/blog', 'book', 'Blog'], ['/historia', 'heart', 'Mi historia'], ['/cumpleanos', 'gift', 'Cumpleaños'], ...(hasPreg ? [['/embarazo', 'pregnant', 'Embarazo']] : []), ['/familia', 'user', 'Familia'], ['/publico', 'globe', 'Página pública'], ['/notificaciones', 'bell', 'Notificaciones']];
  const moreActive = pathname === '/notificaciones' || moreItems.some(([to]) => to === pathname) || pathname.startsWith('/cumpleanos') || (!unborn && pathname.startsWith('/blog'));
  const pageName = { '/alerta': 'Avisos por correo', '/notificaciones': 'Notificaciones', '/pdf': 'PDF', '/nuevo-bebe': 'Agregar bebé' }[pathname]
    || [...BORN_NAV, ...UNBORN_NAV, { to: '/embarazo', label: 'Embarazo' }].find(n => n.to === pathname)?.label
    || (pathname.startsWith('/blog') ? 'Blog' : pathname.startsWith('/cumpleanos') ? 'Cumpleaños' : '');
  // Al cambiar de página: arriba del todo y título del documento acorde
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => { document.title = pageName ? `${pageName} · Diario de un bebé` : 'Diario de un bebé'; }, [pageName]);
  const link = ({ isActive }) => `flex min-h-[52px] flex-col items-center justify-center gap-[3px] text-xs ${isActive ? 'font-bold text-brand' : 'font-semibold text-muted'}`;
  const side = ({ isActive }) => `flex min-h-11 items-center gap-3 rounded-2xl px-3.5 text-[15px] font-semibold transition-colors ${isActive ? 'bg-white text-brand shadow-[0_4px_12px_-6px_rgba(110,90,190,0.45)]' : 'text-muted hover:bg-white/60'}`;

  return (
    <div className="min-h-screen lg:flex">
      <a href="#contenido" className="dh-skip print:hidden" onClick={(e) => { e.preventDefault(); main.current?.focus(); main.current?.scrollIntoView(); }}>Saltar al contenido</a>
      {/* Barra lateral (escritorio) */}
      <aside className="sticky top-0 hidden h-screen w-[264px] flex-none flex-col overflow-y-auto border-r border-line bg-gradient-to-b from-pink/70 via-lilac/60 to-mist/70 p-5 lg:flex print:hidden">
        <Logo size={40} />
        {baby && <div className="mt-5 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_0_0_1px_var(--color-line)]">
          <BabySwitcher align="left" />
          <div className="min-w-0"><div className="text-xs font-semibold text-muted">Diario de</div><div className="truncate text-[15px] font-bold">{baby.name}</div></div>
        </div>}
        <nav aria-label="Navegación principal" className="mt-6 flex flex-none shrink-0 flex-col gap-1">
          {NAV.map(n => <NavLink key={n.to} to={n.to} end={n.end} className={side}><Icon name={n.icon} size={22} />{n.label}</NavLink>)}
          <NavLink to="/notificaciones" className={side}><Icon name="bell" size={22} /><span className="flex-1">Notificaciones</span><Badge n={feed.unread} /></NavLink>
        </nav>
        {canEdit && <div className="flex-none shrink-0 pt-8"><button onClick={() => setAdding(true)} className="flex w-full min-h-12 items-center justify-center gap-2 rounded-full bg-brand text-[15px] font-bold text-white shadow-[0_8px_18px_-8px_rgba(90,103,216,0.7)] hover:bg-brand-dark"><Icon name="plus" size={20} stroke={2.2} />Agregar hito</button></div>}
        <div className="mt-auto shrink-0 border-t border-line pt-3">
          <div className="truncate text-xs text-muted">{user.email}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3">
            <button onClick={() => setPwd(true)} className="flex min-h-11 items-center gap-1 text-xs! font-medium text-muted hover:text-ink"><Icon name="lock" size={12} />Cambiar contraseña</button>
            <button onClick={onLogout} className="flex min-h-11 items-center gap-1 text-xs! font-medium text-muted hover:text-ink"><Icon name="out" size={12} />Cerrar sesión</button>
          </div>
        </div>
      </aside>

      <main id="contenido" ref={main} tabIndex={-1} className="min-w-0 flex-1 pb-[calc(7rem+env(safe-area-inset-bottom))] outline-none lg:pb-12">
        <div className="relative mx-auto w-full max-w-[1080px] px-5 pt-8 lg:px-12 lg:pt-12"><Doodles className="absolute right-5 top-6 hidden h-24 w-32 sm:block lg:right-12 lg:top-10" /><Outlet context={{ openAdd: () => setAdding(true) }} /></div>
        <Toasts feed={feed} />
      </main>

      {/* Barra inferior (móvil) */}
      <nav aria-label="Navegación principal" className="fixed inset-x-0 bottom-0 z-20 grid h-[calc(76px+env(safe-area-inset-bottom))] grid-cols-5 items-center rounded-t-[28px] border-t border-line bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-18px_rgba(110,90,190,0.5)] backdrop-blur lg:hidden print:hidden">
        <NavLink to="/" end className={link}><Icon name={unborn ? 'pregnant' : 'home'} />{unborn ? 'Embarazo' : 'Inicio'}</NavLink>
        {unborn ? <NavLink to="/blog" className={link}><Icon name="book" />Blog</NavLink> : <NavLink to="/sueno" className={link}><Icon name="moon" />Sueño</NavLink>}
        <button aria-label="Agregar hito o foto" title={canEdit ? undefined : 'Solo puedes ver este diario'} disabled={!canEdit} onClick={() => setAdding(true)}
          className="-mt-[26px] flex size-14 justify-self-center items-center justify-center rounded-full border-4 border-cream bg-brand text-white disabled:opacity-40"><Icon name="plus" size={26} stroke={2.2} /></button>
        {unborn ? <NavLink to="/familia" className={link}><Icon name="user" />Familia</NavLink> : <NavLink to="/controles" className={link}><Icon name="chart" />Controles</NavLink>}
        <button aria-haspopup="dialog" aria-expanded={more} onClick={() => setMore(true)} className={`flex min-h-[52px] flex-col items-center justify-center gap-[3px] text-xs ${moreActive ? 'font-bold text-brand' : 'font-semibold text-muted'}`}><span className="relative"><Icon name="more" />{feed.unread > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1 size-2.5 rounded-full bg-brand ring-2 ring-white" />}</span>Más</button>
      </nav>

      {more && (
        <Modal title="Más" onClose={() => setMore(false)}>
          <nav aria-label="Más secciones" className="flex flex-col gap-1">
            {moreItems.map(([to, icon, label]) => (
              <NavLink key={to} to={to} onClick={() => setMore(false)} className={({ isActive }) => `flex min-h-12 items-center gap-3 rounded-2xl px-3.5 text-base font-semibold ${isActive ? 'bg-white text-brand' : 'text-ink hover:bg-white/70'}`}><Icon name={icon} size={22} /><span className="flex-1">{label}</span>{to === '/notificaciones' && <Badge n={feed.unread} />}</NavLink>
            ))}
            <div className="mt-3 border-t border-line px-3.5 pt-3">
              <div className="truncate text-xs text-muted">{user.email}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4">
                <button onClick={() => { setMore(false); setPwd(true); }} className="flex min-h-11 items-center gap-1.5 text-xs! font-medium text-muted hover:text-ink"><Icon name="lock" size={14} />Cambiar contraseña</button>
                <button onClick={onLogout} className="flex min-h-11 items-center gap-1.5 text-xs! font-medium text-muted hover:text-ink"><Icon name="out" size={14} />Cerrar sesión</button>
              </div>
            </div>
          </nav>
        </Modal>
      )}
      {pwd && <PasswordModal onClose={() => setPwd(false)} />}
      {adding && <AddMilestone onClose={() => setAdding(false)} />}
    </div>
  );
}
