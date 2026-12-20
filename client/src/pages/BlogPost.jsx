import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, photoSrc } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { ageLongAt, fmtLong } from '../lib/dates.js';
import Markdown, { photoIdsIn } from '../components/Markdown.jsx';
import { Button, ConfirmModal, Icon, Loading, Pill } from '../components/ui.jsx';
import { FramedImg } from '../components/Framed.jsx';

export default function BlogPost() {
  const { id } = useParams();
  const { baby, canEdit } = useApp();
  const nav = useNavigate();
  const [post, setPost] = useState(null);
  const [missing, setMissing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { if (baby) { setPost(null); setMissing(false); api(`/babies/${baby.id}/blog/${id}`).then(setPost).catch(() => setMissing(true)); } }, [baby?.id, id]);
  if (!baby) return null;
  const url = (pid, full) => photoSrc(baby.id, pid, full ? 'file' : 'thumb');
  if (missing) return <div className="py-16 text-center"><h1 className="font-display text-2xl font-semibold">Esta entrada no existe</h1><Link to="/blog" className="mt-3 inline-block font-bold text-brand">Volver al blog</Link></div>;
  if (!post) return <Loading />;
  const inText = new Set(photoIdsIn(post.body));
  const rest = post.photos.filter(p => !inText.has(p) && p !== post.cover_photo_id);
  const cover = post.cover_photo_id;

  return (
    <article className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link to="/blog" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand"><Icon name="back" size={18} />Blog</Link>
        {canEdit && (
          <div className="flex gap-2">
            <Button variant="ghost" className="!min-h-11 !px-4 !text-sm" onClick={() => nav(`/blog/${post.id}/editar`)}>Editar</Button>
            <button onClick={() => setDeleting(true)} aria-label="Eliminar entrada" className="flex size-10 items-center justify-center rounded-full border border-field bg-white text-muted hover:text-red-700"><Icon name="trash" size={19} /></button>
          </div>
        )}
      </div>
      {cover && <FramedImg src={url(cover, true)} frame={post.frames?.[cover]} className="mb-6 aspect-[16/9] w-full rounded-[28px] bg-sand sm:aspect-[2/1]" />}
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <span>{fmtLong(post.post_date)}</span><Pill tone="peach">{ageLongAt(baby.birth_date, post.post_date)}</Pill>
        {post.status === 'draft' && <Pill tone="butter">Borrador</Pill>}{post.is_public && <Pill tone="mint">Pública</Pill>}
      </div>
      <h1 className="mt-2 font-display text-[34px] font-medium leading-tight lg:text-[44px]">{post.title}</h1>
      {post.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{post.tags.map(t => <Link key={t} to={`/blog?tag=${encodeURIComponent(t)}`}><Pill tone="lilac">{t}</Pill></Link>)}</div>}
      <Markdown source={post.body} photoUrl={url} className="mt-7" />
      {rest.length > 0 && <>
        <h2 className="mb-1 mt-9 font-display text-xl font-medium">Más fotos</h2>
        <Markdown source={rest.map(p => `![](photo:${p})`).join('\n')} photoUrl={url} />
      </>}
      {deleting && (
        <ConfirmModal title="¿Eliminar esta entrada?" onClose={() => setDeleting(false)} onConfirm={async () => { await api(`/babies/${baby.id}/blog/${post.id}`, 'DELETE'); nav('/blog', { replace: true }); }}>
          Se eliminará <strong>«{post.title}»</strong>{post.photos.length > 0 && <> y {post.photos.length === 1 ? 'su única foto' : <>sus <strong>{post.photos.length} fotos</strong></>}</>}. Esta acción no se puede deshacer.
        </ConfirmModal>
      )}
    </article>
  );
}
