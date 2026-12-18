import InventoryHero from '../components/InventoryHero.jsx'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, CircleAlert, ArrowRight, LoaderCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useAuthMotion } from '../components/Motion.jsx'
import { Wordmark } from '../components/Brand.jsx'

export default function AuthPage({ mode }) {
  const isLogin = mode === 'login'
  const root = useRef(null)
  useAuthMotion(root, mode)
  const { login, register } = useAuth()
  const [nama, setNama] = useState('')
  const [kelas, setKelas] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (isLogin) await login(nama, password)
      else await register(nama, kelas, password)
      // Setelah user terisi, GuestOnly di App.jsx otomatis memindahkan ke beranda.
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div ref={root} className="auth-shell">
      <section className="auth-visual">
        <div data-auth-image className="absolute inset-0">
          <InventoryHero className="h-full w-full object-cover object-[62%_center]" priority />
        </div>
        <div className="auth-visual-shade" aria-hidden="true" />
        <div className="auth-visual-content">
          <Wordmark className="text-white" />
          <div data-auth-story className="auth-story">
            <h2>Inventaris rapi.<br />Kegiatan lancar.</h2>
            <p>Catat, pinjam, dan kembalikan aset sekolah dalam satu tempat.</p>
            <div className="auth-school">
              <img src="/smk-pi.png" alt="" className="h-9 w-9 rounded-full bg-white p-0.5" />
              <span>SMK Prakarya Internasional</span>
            </div>
          </div>
        </div>
      </section>

      <main className="auth-main">
        <section data-auth-form className="auth-form">
          <nav className="auth-tabs mb-8 grid grid-cols-2 rounded-xl bg-sunken p-1" aria-label="Masuk atau daftar">
            <Link to="/masuk" aria-current={isLogin ? 'page' : undefined}
              className={`rounded-lg px-3 py-2.5 text-center text-sm font-semibold transition-colors ${isLogin ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
              Masuk
            </Link>
            <Link to="/daftar" aria-current={!isLogin ? 'page' : undefined}
              className={`rounded-lg px-3 py-2.5 text-center text-sm font-semibold transition-colors ${!isLogin ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
              Buat akun
            </Link>
          </nav>
          <div className="mb-7">
            <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.04em] sm:text-[40px]">
              {isLogin ? 'Masuk ke akunmu' : 'Buat akun Arsiva'}
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">
              {isLogin
                ? 'Gunakan nama lengkap dan password yang sudah kamu daftarkan.'
                : 'Akun baru bisa langsung dipakai untuk mengajukan peminjaman.'}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-5" noValidate={false}>
            {error && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-bad/30 bg-bad/5 p-3 text-sm">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-bad" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="nama" className="label">Nama lengkap</label>
              <input id="nama" className="input rounded-xl" value={nama} onChange={(e) => setNama(e.target.value)}
                placeholder="Nama lengkapmu" autoComplete="username" required minLength={3} maxLength={100} />
            </div>

            {!isLogin && (
              <div>
                <label htmlFor="kelas" className="label">Kelas</label>
                <input id="kelas" className="input rounded-xl" value={kelas} onChange={(e) => setKelas(e.target.value)}
                  placeholder="Contoh: XI RPL 2" required maxLength={100} />
              </div>
            )}

            <div>
              <label htmlFor="password" className="label">Password</label>
              <div className="relative">
                <input id="password" className="input rounded-xl pr-12" type={show ? 'text' : 'password'} value={password}
                  onChange={(e) => setPassword(e.target.value)} required minLength={isLogin ? 1 : 6} maxLength={72}
                  placeholder="Masukkan password" autoComplete={isLogin ? 'current-password' : 'new-password'} />
                <button type="button" onClick={() => setShow((s) => !s)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-muted hover:text-ink"
                  aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}>
                  {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {!isLogin && <p className="hint">Minimal 6 karakter.</p>}
            </div>

            <button type="submit" className="btn-primary group w-full justify-between rounded-xl py-3.5 text-[15px]" disabled={busy} aria-busy={busy}>
              {busy ? (isLogin ? 'Memeriksa...' : 'Membuat akun...') : isLogin ? 'Masuk' : 'Buat akun'}
              {busy ? <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden /> : <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden />}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            {isLogin ? 'Belum punya akun? ' : 'Sudah punya akun? '}
            <Link to={isLogin ? '/daftar' : '/masuk'} className="font-semibold text-primary underline-offset-4 hover:underline">{isLogin ? 'Daftar di sini' : 'Masuk'}</Link>
          </p>
        </section>
      </main>
    </div>
  )
}

