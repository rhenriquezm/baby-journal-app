import { useRef, useState } from 'react';
import { api, photoSrc, uploadPhoto } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { Button, ConfirmModal, ErrorText, Modal } from './ui.jsx';

export default function PhotoViewer({ milestone, onClose }) {
  const { baby, photosOf, coverId, canEdit, loadData } = useApp();
  const list = photosOf(milestone.id);
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [askDel, setAskDel] = useState(false);
  const input = useRef();
  const cur = list[Math.min(sel, list.length - 1)];
  const act = async (fn) => { setErr(''); setBusy(true); try { await fn(); await loadData(); } catch (e) { setErr(e.message); } setBusy(false); };
  const add = (e) => act(async () => { for (const f of [...e.target.files].slice(0, 12)) await uploadPhoto(baby.id, f, milestone.id); e.target.value = ''; });
  const chip = 'min-h-11 rounded-xl border border-field bg-white px-4 text-sm font-semibold hover:bg-sand disabled:opacity-50';

  return (
    <Modal title={milestone.title} onClose={onClose}>
      <div className="flex flex-col gap-6">
        {cur ? (
          <div className="flex flex-col gap-4">
            <img src={photoSrc(baby.id, cur.id, 'file')} alt={milestone.title} className="max-h-[50vh] w-full rounded-2xl bg-sand object-contain" />
            {list.length > 1 && (
              <div className="flex gap-3 overflow-x-auto py-1">
                {list.map((p, i) => (
                  <button key={p.id} aria-label={`Ver foto ${i + 1}`} onClick={() => setSel(i)} className={`size-16 flex-none overflow-hidden rounded-xl border-2 ${p.id === cur.id ? 'border-brand' : 'border-transparent'}`}>
                    <img src={photoSrc(baby.id, p.id)} alt="" className="size-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : <p className="text-sm text-muted">Este hito todavía no tiene fotos.</p>}

        {canEdit && (
          <div className="flex flex-col gap-4">
            {cur && (
              <div className="flex flex-wrap gap-3">
                {!cur.featured && <button className={chip} disabled={busy} onClick={() => act(() => api(`/babies/${baby.id}/photos/${cur.id}`, 'PATCH', { featured: true }))}>Hacer destacada</button>}
                {coverId !== cur.id
                  ? <button className={chip} disabled={busy} onClick={() => act(() => api(`/babies/${baby.id}/photos/${cur.id}`, 'PATCH', { cover: true }))}>Usar como portada</button>
                  : <span className="flex min-h-11 items-center rounded-xl bg-mist px-4 text-sm font-bold text-mist-ink">Es la portada</span>}
                <button className={`${chip} !text-red-700`} disabled={busy} onClick={() => setAskDel(true)}>Eliminar</button>
              </div>
            )}
            <input ref={input} type="file" accept="image/*" multiple hidden onChange={add} />
            <Button className="w-full" variant={cur ? 'ghost' : 'primary'} disabled={busy} onClick={() => input.current.click()}>{busy ? 'Subiendo…' : 'Agregar fotos'}</Button>
          </div>
        )}
        <ErrorText>{err}</ErrorText>
      </div>
      {askDel && cur && <ConfirmModal title="Eliminar foto" onClose={() => setAskDel(false)} onConfirm={() => act(() => api(`/babies/${baby.id}/photos/${cur.id}`, 'DELETE'))}>¿Eliminar esta foto? No se puede deshacer.</ConfirmModal>}
    </Modal>
  );
}
