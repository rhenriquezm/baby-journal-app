export async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, {
    method, headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' }, // el servidor exige JSON en toda mutación (defensa CSRF)
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Ocurrió un error');
  return data;
}

export const photoSrc = (babyId, id, kind = 'thumb') => `/api/babies/${babyId}/photos/${id}/${kind}`;

// Comprime en el navegador antes de subir (menos datos, evita el límite de tamaño del hosting)
export async function shrink(file, max = 1800) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    return blob && blob.size < file.size ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; } // p. ej. HEIC no decodificable: se envía el original
}
export async function uploadPhoto(babyId, file, milestoneId, postId, asCover, asBlogCover) {
  const fd = new FormData();
  fd.append('file', await shrink(file));
  if (milestoneId) fd.append('milestone_id', milestoneId);
  if (postId) fd.append('post_id', postId);
  if (asCover) fd.append('cover', '1');
  if (asBlogCover) fd.append('blog_cover', '1');
  const r = await fetch(`/api/babies/${babyId}/photos`, { method: 'POST', body: fd });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No se pudo subir la foto');
  return d;
}

// Guarda el encuadre (foco y zoom) de una foto de portada; el original no cambia
export const saveFrame = (babyId, photoId, frame) => api(`/babies/${babyId}/photos/${photoId}`, 'PATCH', { frame });

export async function uploadBellyPhoto(babyId, file, day) {
  const fd = new FormData();
  fd.append('file', await shrink(file));
  fd.append('belly', '1'); fd.append('belly_date', day);
  const r = await fetch(`/api/babies/${babyId}/photos`, { method: 'POST', body: fd });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No se pudo subir la foto');
  return d;
}

export async function uploadEventPhoto(babyId, file, eventId) {
  const fd = new FormData();
  fd.append('file', await shrink(file));
  fd.append('event_id', String(eventId));
  const r = await fetch(`/api/babies/${babyId}/photos`, { method: 'POST', body: fd });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No se pudo subir la foto');
  return d;
}

export const relativePhotoSrc = (babyId, id, v) => `/api/babies/${babyId}/relatives/${id}/photo?v=${v || ''}`;
export async function uploadRelativePhoto(babyId, id, file) {
  const fd = new FormData();
  fd.append('file', await shrink(file, 800));
  const r = await fetch(`/api/babies/${babyId}/relatives/${id}/photo`, { method: 'POST', body: fd });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No se pudo subir la foto');
  return d;
}
