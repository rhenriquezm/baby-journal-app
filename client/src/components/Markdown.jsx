import { useState } from 'react';
import { Icon } from './ui.jsx';

// Formato simple y seguro (nunca se inserta HTML): ## títulos, **negrita**, *cursiva*, listas, > citas, [enlace](https://…) y ![pie](photo:ID)
const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
function inline(text, key) {
  return text.split(INLINE).map((part, i) => {
    if (!part) return null;
    let m;
    if ((m = part.match(/^\*\*([^*\n]+)\*\*$/))) return <strong key={`${key}-${i}`}>{m[1]}</strong>;
    if ((m = part.match(/^\*([^*\n]+)\*$/))) return <em key={`${key}-${i}`}>{m[1]}</em>;
    if ((m = part.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/))) return <a key={`${key}-${i}`} href={m[2]} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline underline-offset-2">{m[1]}</a>;
    return part;
  });
}

export function parseBlocks(src = '') {
  const lines = src.replace(/\r/g, '').split('\n');
  const blocks = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^#{1,2}\s+(.+)$/))) { blocks.push({ t: 'h2', text: m[1] }); i++; continue; }
    if ((m = l.match(/^#{3,6}\s+(.+)$/))) { blocks.push({ t: 'h3', text: m[1] }); i++; continue; }
    if (/^---+\s*$/.test(l)) { blocks.push({ t: 'hr' }); i++; continue; }
    if (/^!\[[^\]]*\]\(photo:\d+\)\s*$/.test(l)) {
      const imgs = []; const IMG = /^!\[([^\]]*)\]\(photo:(\d+)\)\s*$/;
      for (;;) {
        const mm = lines[i] && lines[i].match(IMG);
        if (!mm) break;
        imgs.push({ alt: mm[1], id: +mm[2] }); i++;
        let j = i; while (j < lines.length && !lines[j].trim()) j++;
        if (j < lines.length && IMG.test(lines[j])) i = j; else break;
      }
      blocks.push({ t: 'imgs', imgs }); continue;
    }
    if (/^>\s?/.test(l)) { const q = []; while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, '')); blocks.push({ t: 'quote', text: q.join('\n') }); continue; }
    if (/^[-*]\s+/.test(l)) { const it = []; while (i < lines.length && /^[-*]\s+/.test(lines[i])) it.push(lines[i++].replace(/^[-*]\s+/, '')); blocks.push({ t: 'ul', items: it }); continue; }
    if (/^\d+[.)]\s+/.test(l)) { const it = []; while (i < lines.length && /^\d+[.)]\s+/.test(lines[i])) it.push(lines[i++].replace(/^\d+[.)]\s+/, '')); blocks.push({ t: 'ol', items: it }); continue; }
    const p = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|>|[-*]\s|\d+[.)]\s|---+\s*$|!\[[^\]]*\]\(photo:\d+\))/.test(lines[i])) p.push(lines[i++]);
    blocks.push({ t: 'p', text: p.join('\n') });
  }
  return blocks;
}

// Ids de fotos que el texto ya muestra (para no repetirlas al final)
export const photoIdsIn = (src = '') => [...src.matchAll(/!\[[^\]]*\]\(photo:(\d+)\)/g)].map(m => +m[1]);

export default function Markdown({ source, photoUrl, className = '' }) {
  const [big, setBig] = useState(null);
  const blocks = parseBlocks(source);
  return (
    <div className={`text-[16px] leading-[1.75] text-ink/90 ${className}`}>
      {blocks.map((b, k) => {
        switch (b.t) {
          case 'h2': return <h2 key={k} className="mb-3 mt-8 font-display text-2xl font-medium leading-snug text-ink first:mt-0">{inline(b.text, k)}</h2>;
          case 'h3': return <h3 key={k} className="mb-2 mt-6 font-display text-xl font-medium text-ink first:mt-0">{inline(b.text, k)}</h3>;
          case 'hr': return <hr key={k} className="my-7 border-line" />;
          case 'quote': return <blockquote key={k} className="my-5 whitespace-pre-line rounded-r-2xl border-l-4 border-lilac-ink/40 bg-lilac/50 px-4 py-3 text-lilac-ink">{inline(b.text, k)}</blockquote>;
          case 'ul': return <ul key={k} className="my-4 list-disc space-y-1 pl-6 marker:text-brand">{b.items.map((t, j) => <li key={j}>{inline(t, `${k}-${j}`)}</li>)}</ul>;
          case 'ol': return <ol key={k} className="my-4 list-decimal space-y-1 pl-6 marker:font-bold marker:text-brand">{b.items.map((t, j) => <li key={j}>{inline(t, `${k}-${j}`)}</li>)}</ol>;
          case 'imgs': return (
            <div key={k} className={`my-6 grid gap-3 ${b.imgs.length === 1 ? '' : b.imgs.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
              {b.imgs.map((im, j) => photoUrl(im.id, false) && (
                <figure key={j}>
                  <button type="button" onClick={() => setBig(im)} aria-label={`Ampliar foto${im.alt ? `: ${im.alt}` : ''}`} className="block w-full overflow-hidden rounded-2xl bg-sand">
                    <img src={photoUrl(im.id, b.imgs.length === 1)} alt={im.alt} loading="lazy" className={`w-full object-cover ${b.imgs.length === 1 ? 'max-h-[520px]' : 'aspect-square'}`} />
                  </button>
                  {im.alt && <figcaption className="mt-1.5 text-center text-[13px] text-muted">{im.alt}</figcaption>}
                </figure>
              ))}
            </div>
          );
          default: return <p key={k} className="my-4 whitespace-pre-line first:mt-0">{inline(b.text, k)}</p>;
        }
      })}
      {big && (
        <div role="dialog" aria-modal="true" aria-label="Foto ampliada" onClick={() => setBig(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-4">
          <img src={photoUrl(big.id, true)} alt={big.alt} className="max-h-full max-w-full rounded-2xl object-contain" />
          <button aria-label="Cerrar" onClick={() => setBig(null)} className="absolute right-4 top-4 flex size-11 items-center justify-center rounded-full bg-white/90 text-ink"><Icon name="close" /></button>
        </div>
      )}
    </div>
  );
}
