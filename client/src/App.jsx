import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './lib/api.js';
import { AppProvider, useApp } from './lib/store.jsx';
import { Loading } from './components/ui.jsx';
import Layout from './components/Layout.jsx';
import Auth from './pages/Auth.jsx';
import Home from './pages/Home.jsx';
import Controles from './pages/Controles.jsx';
import Historia from './pages/Historia.jsx';
import Sueno from './pages/Sueno.jsx';
import Blog from './pages/Blog.jsx';
import BlogPost from './pages/BlogPost.jsx';
import BlogEdit from './pages/BlogEdit.jsx';
import PublicBlog from './pages/PublicBlog.jsx';
import PublicMilestones from './pages/PublicMilestones.jsx';
import Alerta from './pages/Alerta.jsx';
import Familia from './pages/Familia.jsx';
import Publico from './pages/Publico.jsx';
import Pdf from './pages/Pdf.jsx';
import Embarazo from './pages/Embarazo.jsx';
import Cumpleanos from './pages/Cumpleanos.jsx';
import Notificaciones from './pages/Notificaciones.jsx';
import PublicRsvp from './pages/PublicRsvp.jsx';
import NewBaby from './pages/NewBaby.jsx';
import Cuenta from './pages/Cuenta.jsx';
import Admin from './pages/Admin.jsx';
import PublicView from './pages/PublicView.jsx';

function Shell() {
  const { babies, baby } = useApp();
  if (babies === null) return <Loading className="min-h-screen" />;
  if (babies.length === 0) return <Routes><Route element={<Layout />}><Route path="metricas" element={<Admin />} /><Route path="cuenta" element={<Cuenta />} /><Route path="*" element={<NewBaby />} /></Route></Routes>;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={baby && !baby.born ? <Embarazo /> : <Home />} />
        <Route path="embarazo" element={baby && !baby.born ? <Navigate to="/" replace /> : <Embarazo />} />
        <Route path="notificaciones" element={<Notificaciones />} />
        <Route path="cumpleanos" element={baby && !baby.born ? <Navigate to="/" replace /> : <Cumpleanos />} />
        <Route path="cumpleanos/:id" element={baby && !baby.born ? <Navigate to="/" replace /> : <Cumpleanos />} />
        <Route path="controles" element={baby && !baby.born ? <Navigate to="/" replace /> : <Controles />} />
        <Route path="blog" element={<Blog />} />
        <Route path="blog/nuevo" element={<BlogEdit />} />
        <Route path="blog/:id" element={<BlogPost />} />
        <Route path="blog/:id/editar" element={<BlogEdit />} />
        <Route path="sueno" element={baby && !baby.born ? <Navigate to="/" replace /> : <Sueno />} />
        <Route path="historia" element={<Historia />} />
        <Route path="alerta" element={<Alerta />} />
        <Route path="publico" element={baby && !baby.born ? <Navigate to="/" replace /> : <Publico />} />
        <Route path="familia" element={<Familia />} />
        <Route path="pdf" element={baby && !baby.born ? <Navigate to="/" replace /> : <Pdf />} />
        <Route path="nuevo-bebe" element={<NewBaby />} />
        <Route path="metricas" element={<Admin />} />
        <Route path="cuenta" element={<Cuenta />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function Private() {
  const [user, setUser] = useState(undefined);
  useEffect(() => { api('/auth/me').then(setUser).catch(() => setUser(null)); }, []);
  if (user === undefined) return <Loading className="min-h-screen" />;
  if (!user) return <Auth onDone={() => api('/auth/me').then(setUser).catch(() => setUser(null))} />;
  const logout = async () => { await api('/auth/logout', 'POST', {}); localStorage.removeItem('babyId'); setUser(null); };
  return <AppProvider user={user} onUser={setUser} onLogout={logout}><Shell /></AppProvider>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/rsvp/:token" element={<PublicRsvp />} />
        <Route path="/b/:slug" element={<PublicView />} />
        <Route path="/b/:slug/momentos" element={<PublicMilestones />} />
        <Route path="/b/:slug/blog" element={<PublicBlog />} />
        <Route path="/b/:slug/blog/:id" element={<PublicBlog />} />
        <Route path="*" element={<Private />} />
      </Routes>
    </BrowserRouter>
  );
}
