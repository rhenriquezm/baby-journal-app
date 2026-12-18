import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './lib/api.js';
import { AppProvider, useApp } from './lib/store.jsx';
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
import Alerta from './pages/Alerta.jsx';
import Familia from './pages/Familia.jsx';
import Publico from './pages/Publico.jsx';
import Pdf from './pages/Pdf.jsx';
import NewBaby from './pages/NewBaby.jsx';
import PublicView from './pages/PublicView.jsx';

function Shell() {
  const { babies } = useApp();
  if (babies === null) return null;
  if (babies.length === 0) return <Routes><Route element={<Layout />}><Route path="*" element={<NewBaby />} /></Route></Routes>;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="controles" element={<Controles />} />
        <Route path="blog" element={<Blog />} />
        <Route path="blog/nuevo" element={<BlogEdit />} />
        <Route path="blog/:id" element={<BlogPost />} />
        <Route path="blog/:id/editar" element={<BlogEdit />} />
        <Route path="sueno" element={<Sueno />} />
        <Route path="historia" element={<Historia />} />
        <Route path="alerta" element={<Alerta />} />
        <Route path="publico" element={<Publico />} />
        <Route path="familia" element={<Familia />} />
        <Route path="pdf" element={<Pdf />} />
        <Route path="nuevo-bebe" element={<NewBaby />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function Private() {
  const [user, setUser] = useState(undefined);
  useEffect(() => { api('/auth/me').then(setUser).catch(() => setUser(null)); }, []);
  if (user === undefined) return null;
  if (!user) return <Auth onDone={setUser} />;
  const logout = async () => { await api('/auth/logout', 'POST', {}); localStorage.removeItem('babyId'); setUser(null); };
  return <AppProvider user={user} onLogout={logout}><Shell /></AppProvider>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/b/:slug" element={<PublicView />} />
        <Route path="/b/:slug/blog" element={<PublicBlog />} />
        <Route path="/b/:slug/blog/:id" element={<PublicBlog />} />
        <Route path="*" element={<Private />} />
      </Routes>
    </BrowserRouter>
  );
}
