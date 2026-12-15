import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import { isAdmin } from './lib/format.js'
const Layout = lazy(() => import('./components/Layout.jsx'))
import AuthPage from './pages/AuthPage.jsx'
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const Katalog = lazy(() => import('./pages/Katalog.jsx'))
const Riwayat = lazy(() => import('./pages/Riwayat.jsx'))
const Permintaan = lazy(() => import('./pages/Permintaan.jsx'))
const Kelola = lazy(() => import('./pages/Kelola.jsx'))
const Notifikasi = lazy(() => import('./pages/Notifikasi.jsx'))
const Profil = lazy(() => import('./pages/Profil.jsx'))
const NotFound = lazy(() => import('./pages/NotFound.jsx'))

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center" role="status" aria-label="Memuat">
      <span className="asset-tag motion-safe:animate-pulse">ARV-...</span>
    </div>
  )
}

function RequireAuth({ children }) {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <Splash />
  if (!user) return <Navigate to="/masuk" state={{ from: location.pathname }} replace />
  return children
}

function RequireAdmin({ children }) {
  const { user } = useAuth()
  return isAdmin(user) ? children : <Navigate to="/" replace />
}

function GuestOnly({ children }) {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <Splash />
  if (user) return <Navigate to={location.state?.from || '/'} replace />
  return children
}

export default function App() {
  return (
    <Suspense fallback={<Splash />}>
    <Routes>
      <Route path="/masuk" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
      <Route path="/daftar" element={<GuestOnly><AuthPage mode="register" /></GuestOnly>} />

      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Dashboard />} />
        <Route path="katalog" element={<Katalog />} />
        <Route path="riwayat" element={<Riwayat />} />
        <Route path="notifikasi" element={<Notifikasi />} />
        <Route path="notifikasi/:id" element={<Notifikasi />} />
        <Route path="profil" element={<Profil />} />
        <Route path="permintaan" element={<RequireAdmin><Permintaan /></RequireAdmin>} />
        <Route path="kelola" element={<RequireAdmin><Kelola /></RequireAdmin>} />
      </Route>

      {/* Alamat dari versi lama */}
      <Route path="/dashboard" element={<Navigate to="/" replace />} />
      <Route path="/peminjaman" element={<Navigate to="/katalog" replace />} />
      <Route path="/tersedia" element={<Navigate to="/katalog" replace />} />
      <Route path="/settings" element={<Navigate to="/profil" replace />} />
      <Route path="/profile" element={<Navigate to="/profil" replace />} />
      <Route path="/register" element={<Navigate to="/daftar" replace />} />

      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  )
}
