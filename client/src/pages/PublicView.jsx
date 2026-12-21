import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import PublicPage from '../components/PublicPage.jsx';

export default function PublicView() {
  const { slug } = useParams();
  const [d, setD] = useState(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    document.title = 'Diario de mi bebé';
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex,nofollow'; document.head.appendChild(m);
    api('/public/' + encodeURIComponent(slug)).then(setD).catch(() => setMissing(true));
    return () => m.remove();
  }, [slug]);
  if (missing) return <div className="flex min-h-screen items-center justify-center p-6 text-center"><div><h1 className="font-display text-3xl font-semibold">Esta página no está disponible</h1><p className="mt-2 text-muted">Puede que la familia la haya pausado o eliminado.</p></div></div>;
  if (!d) return null;
  return <PublicPage baby={d.baby} milestones={d.milestones} milestonesTotal={d.milestones_total} growth={d.growth} extras={d.extras} slug={slug} relativePhotoUrl={(p) => `/api/public/${encodeURIComponent(slug)}/relative/${p.id}/photo`} photoUrl={(id, full) => `/api/public/${encodeURIComponent(slug)}/photo/${id}${full ? '?full=1' : ''}`} />;
}
