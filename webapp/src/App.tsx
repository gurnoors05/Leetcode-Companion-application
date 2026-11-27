import { Routes, Route, Navigate, Link } from 'react-router-dom';
import { RequireAuth } from './auth';
import { LibraryProvider } from './library';
import AppShell from '@/components/AppShell';
import ExtensionSync from '@/components/ExtensionSync';
import Today from './pages/Today';
import Problems from './pages/Problems';
import Review from './pages/Review';
import Mistakes from './pages/Mistakes';
import Patterns from './pages/Patterns';
import Graph from './pages/Graph';
import Analytics from './pages/Analytics';
import Settings from './pages/Settings';
import Friends from './pages/Friends';
import Oa from './pages/Oa';
import FriendInvite from './pages/FriendInvite';
import Login from './pages/Login';
import Register from './pages/Register';
import Shared from './pages/Shared';

export default function App() {
  return (
    <>
      <ExtensionSync />
      <Routes>
        {/* Signed-out pages: no app chrome */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/shared/:token" element={<Shared />} />

        <Route
          element={
            <RequireAuth>
              <LibraryProvider>
                <AppShell />
              </LibraryProvider>
            </RequireAuth>
          }
        >
          <Route index element={<Today />} />
          <Route path="problems" element={<Problems />} />
          <Route path="review" element={<Review />} />
          <Route path="mistakes" element={<Mistakes />} />
          <Route path="patterns" element={<Patterns />} />
          <Route path="collections" element={<Navigate to="/patterns" replace />} />
          <Route path="graph" element={<Graph />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="settings" element={<Settings />} />
          <Route path="oa" element={<Oa />} />
          <Route path="friends" element={<Friends />} />
          <Route path="friends/invite/:token" element={<FriendInvite />} />
          <Route
            path="*"
            element={
              <div className="py-24 text-center space-y-3">
                <h1 className="page-title">Page not found</h1>
                <p className="text-ink-2">That address doesn’t match any page.</p>
                <Link to="/" className="btn-secondary">Go to Today</Link>
              </div>
            }
          />
        </Route>
      </Routes>
    </>
  );
}
