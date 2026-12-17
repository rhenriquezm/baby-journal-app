import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ user, onLogout, children }) {
  const [babies, setBabies] = useState(null);
  const [babyId, setBabyId] = useState(() => +localStorage.getItem('babyId') || null);
  const [data, setData] = useState({ loaded: false, milestones: [], checkups: [], reminder: null, members: [], photos: [], coverId: null });
  const baby = useMemo(() => babies?.find(b => b.id === babyId) || babies?.[0] || null, [babies, babyId]);

  const loadBabies = useCallback(async () => { const b = await api('/babies'); setBabies(b); return b; }, []);
  const loadData = useCallback(async () => {
    if (!baby) return;
    const id = baby.id;
    const [milestones, checkups, reminder, members, ph] = await Promise.all([
      api(`/babies/${id}/milestones`), api(`/babies/${id}/checkups`), api(`/babies/${id}/reminder`), api(`/babies/${id}/members`), api(`/babies/${id}/photos`),
    ]);
    setData({ loaded: true, milestones, checkups, reminder, members, photos: ph.photos, coverId: ph.cover_photo_id });
  }, [baby?.id]);

  useEffect(() => { loadBabies(); }, [loadBabies]);
  useEffect(() => { setData(d => ({ ...d, loaded: false })); loadData(); }, [loadData]);

  const selectBaby = (id) => { localStorage.setItem('babyId', id); setBabyId(id); };
  const canEdit = baby && ['owner', 'editor'].includes(baby.role);
  const photosOf = (mid) => data.photos.filter(p => p.milestone_id === mid);
  const featuredOf = (mid) => { const l = photosOf(mid); return l.find(p => p.featured) || l[0] || null; };

  return <Ctx.Provider value={{ user, onLogout, babies, baby, selectBaby, loadBabies, loadData, canEdit, photosOf, featuredOf, ...data }}>{children}</Ctx.Provider>;
}
