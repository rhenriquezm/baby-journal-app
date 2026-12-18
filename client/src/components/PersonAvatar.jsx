import { relativePhotoSrc } from '../lib/api.js';

const FEMALE = new Set(['madre', 'abuela_materna', 'abuela_paterna', 'madrina']);
const MALE = new Set(['padre', 'abuelo_materno', 'abuelo_paterno', 'padrino']);
// Hombre/mujer según el parentesco; para hermano/a, tío/a y otros se usa el género elegido.
export const genderOf = (p) => p.sex || (FEMALE.has(p.relation) ? 'f' : MALE.has(p.relation) ? 'm' : null);
export const AMBIGUOUS = ['hermano', 'tio', 'otro'];

const LOOK = {
  f: { bg: '#FFDCE7', shirt: '#F4A6C0', hair: '#7A4A2B' },
  m: { bg: '#DDEFFC', shirt: '#8EC5F0', hair: '#5A3A24' },
  n: { bg: '#E9E1FB', shirt: '#BBA7EE', hair: '#8B6F5B' },
};

// Imagen genérica (rostro sonriente) para quien no tiene foto
export function GenericFace({ gender }) {
  const l = LOOK[gender || 'n'];
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-full">
      <rect width="48" height="48" fill={l.bg} />
      {gender === 'f' && <ellipse cx="24" cy="21" rx="11.500" ry="12.500" fill={l.hair} />}
      {gender === 'f' && <path d="M12.500 20h4v15h-4zM31.500 20h4v15h-4z" fill={l.hair} />}
      <path d="M6 48c0-10 8-15 18-15s18 5 18 15z" fill={l.shirt} />
      <rect x="21" y="28" width="6" height="7" rx="2" fill="#F8D5BE" />
      <ellipse cx="24" cy="21" rx="9" ry="10" fill="#F8D5BE" />
      <path d="M14.500 19.500c0-6.500 4.500-10.500 9.500-10.500s9.500 4 9.500 10.500c-2-3-5.500-4.500-9.500-4.500s-7.500 1.500-9.500 4.500z" fill={l.hair} />
      <circle cx="20.500" cy="22" r="1.200" fill="#4A3B33" /><circle cx="27.500" cy="22" r="1.200" fill="#4A3B33" />
      <circle cx="18.500" cy="25.500" r="1.800" fill="#FF9DB8" opacity=".5" /><circle cx="29.500" cy="25.500" r="1.800" fill="#FF9DB8" opacity=".5" />
      <path d="M21 26.500q3 2.500 6 0" fill="none" stroke="#B0605A" strokeWidth="1.200" strokeLinecap="round" />
    </svg>
  );
}

export function PersonAvatar({ person, babyId, size = 44, className = '', src }) {
  const photo = src !== undefined ? src : person.photo_v ? relativePhotoSrc(babyId, person.id, person.photo_v) : null;
  return (
    <span style={{ width: size, height: size }} className={`relative inline-block flex-none overflow-hidden rounded-full ${className}`}>
      {photo
        ? <img src={photo} alt="" loading="lazy" className="size-full object-cover" />
        : <GenericFace gender={genderOf(person)} />}
    </span>
  );
}
