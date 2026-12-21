// Logo (lunita dormida con una estrella) y adornos pastel.
export function LogoMark({ size = 40, className = '' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" width={size} height={size} className={`rounded-[28%] shadow-[0_10px_24px_-10px_rgba(110,90,190,0.55)] ${className}`}>
      <defs>
        <linearGradient id="dh-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#CFE5FF" /><stop offset="1" stopColor="#EBDDFF" /></linearGradient>
        <mask id="dh-cut"><rect width="64" height="64" fill="#fff" /><circle cx="41" cy="27" r="14" fill="#000" /></mask>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#dh-bg)" />
      <circle cx="29" cy="35" r="17" fill="#FFD36E" mask="url(#dh-cut)" />
      <path d="M17 38q2.800 2.800 5.600 0M24.500 45.500q1.600 1.400 3.200 0" fill="none" stroke="#8A5A00" strokeWidth="1.600" strokeLinecap="round" />
      <circle cx="15.500" cy="42" r="2.200" fill="#FF9DB8" opacity=".85" />
      <path d="M47 12.500L48.940 17.330L54.130 17.680L50.140 21.020L51.410 26.070L47 23.300L42.590 26.070L43.860 21.020L39.870 17.680L45.060 17.330Z" fill="#FF9DB8" stroke="#FF9DB8" strokeWidth="1.500" strokeLinejoin="round" />
      <circle cx="52" cy="38" r="1.600" fill="#fff" /><circle cx="14" cy="16" r="1.400" fill="#fff" /><circle cx="50" cy="51" r="1.200" fill="#fff" />
    </svg>
  );
}

export function Logo({ size = 40, className = '', textClass = 'text-xl' }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <span className={`font-display font-semibold leading-none text-ink ${textClass}`}>Diario de mi bebé</span>
    </div>
  );
}

const Star = ({ className = '', fill }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill={fill} stroke={fill} strokeWidth="2" strokeLinejoin="round"><path d="M12 3l2.600 5.600 6.100.7-4.500 4.200 1.200 6L12 16.500 6.600 19.500l1.200-6L3.300 9.300l6.100-.7z" /></svg>
);

// Adornos suaves para esquinas; no interactivos ni leídos por lectores de pantalla.
export function Doodles({ className = '' }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none select-none print:hidden ${className}`}>
      <Star fill="#FFD36E" className="dh-float absolute right-2 top-0 size-8" />
      <Star fill="#FFB3C8" className="dh-float absolute right-14 top-7 size-5 [animation-delay:1.5s]" />
      <span className="dh-float absolute right-24 top-1 size-3 rounded-full bg-[#BFDDF8] [animation-delay:3s]" />
      <span className="dh-float absolute right-6 top-14 size-2.5 rounded-full bg-[#CDB8F5] [animation-delay:2s]" />
    </div>
  );
}

// Constelación de fondo de las páginas internas: ocupa la franja superior derecha, a la izquierda de los botones
// de cabecera y en el margen sobre ellos, por debajo del contenido, para que se vea sin chocar con los controles.
export function PageDoodles() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute right-5 top-3 hidden h-32 w-[22rem] select-none sm:block lg:right-12 lg:top-5 print:hidden">
      <Star fill="#FFD36E" className="dh-float absolute right-[13.5rem] top-1 size-11 opacity-90" />
      <Star fill="#FFB3C8" className="dh-float absolute right-[17.5rem] top-12 size-7 opacity-80 [animation-delay:1.5s]" />
      <Star fill="#CDB8F5" className="dh-float absolute right-1 top-0 size-5 opacity-80 [animation-delay:2.5s]" />
      <span className="dh-float absolute right-[20.5rem] top-3 size-3 rounded-full bg-[#BFDDF8] [animation-delay:3s]" />
      <span className="dh-float absolute right-[11rem] top-[3.75rem] size-2.5 rounded-full bg-[#CDB8F5] [animation-delay:2s]" />
      <span className="dh-float absolute right-[15rem] top-[5.5rem] size-2 rounded-full bg-[#FFD36E] [animation-delay:1s]" />
    </div>
  );
}
