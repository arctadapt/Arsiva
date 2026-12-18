import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle, Mail, Pencil, ShieldCheck } from 'lucide-react'
import { api } from '../lib/api.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function RegistrationForm() {
  const { register } = useAuth()
  const [email, setEmail] = useState('')
  const [sentEmail, setSentEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [nama, setNama] = useState('')
  const [kelas, setKelas] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resendAt, setResendAt] = useState(0)
  const [expiresAt, setExpiresAt] = useState(0)
  const [now, setNow] = useState(Date.now())
  const otpInput = useRef(null)
  const emailInput = useRef(null)
  const stage = sentEmail ? 2 : 1
  const remaining = Math.max(0, Math.ceil((resendAt - now) / 1000))
  const expired = stage === 2 && expiresAt <= now

  useEffect(() => {
    if (!sentEmail && !resendAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [sentEmail, resendAt])

  useEffect(() => {
    if (sentEmail) otpInput.current?.focus({ preventScroll: true })
  }, [sentEmail])

  function editEmail() {
    setSentEmail('')
    setOtp('')
    setStatus('')
    setError('')
    setExpiresAt(0)
    setPassword('')
    setTimeout(() => emailInput.current?.focus({ preventScroll: true }), 0)
  }

  async function sendCode(e) {
    e?.preventDefault()
    if (sending || busy || remaining > 0) return
    const address = sentEmail || email.trim().toLowerCase()
    setSending(true)
    setError('')
    setStatus('')
    try {
      const response = await api.post('/auth/register/otp', { email: address })
      const started = Date.now()
      setNow(started)
      setSentEmail(address)
      setEmail(address)
      setOtp('')
      setResendAt(started + Number(response.resend_after || 60) * 1000)
      setExpiresAt(started + Number(response.expires_in || 600) * 1000)
      setStatus('Kode verifikasi sudah dikirim. Periksa kotak masuk atau folder spam.')
      otpInput.current?.focus({ preventScroll: true })
    } catch (err) {
      setError(err.message)
      // The backend may already have reserved a send; avoid repeated clicks.
      if (err.status === 429 || err.status === 503) {
        const started = Date.now()
        setNow(started)
        setResendAt(started + 60_000)
      }
    } finally {
      setSending(false)
    }
  }

  async function submit(e) {
    e.preventDefault()
    if (busy || sending || expired) return
    setError('')
    setBusy(true)
    try {
      await register({ email: sentEmail, otp, nama_lengkap: nama, kelas, password })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const errorBox = error && (
    <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-bad/30 bg-bad/5 p-3 text-sm">
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-bad" aria-hidden />
      <span>{error}</span>
    </div>
  )

  return (
    <div className="space-y-5">
      <ol aria-label="Tahap pendaftaran" className="grid grid-cols-2 gap-2 text-xs font-semibold">
        {['Email', 'Buat akun'].map((label, i) => (
          <li key={label} aria-current={stage === i + 1 ? 'step' : undefined}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 ${stage >= i + 1 ? 'border-primary/30 bg-sunken text-ink' : 'border-line text-muted'}`}>
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${stage >= i + 1 ? 'bg-primary text-on-primary' : 'bg-sunken text-muted'}`}>
              {stage === 2 && i === 0 ? <Mail className="h-3.5 w-3.5" aria-hidden /> : i + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>
      {stage === 1 ? (
        <form className="space-y-5" onSubmit={sendCode}>
          {errorBox}
          <div>
            <label htmlFor="register-email" className="label">Email aktif</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
              <input ref={emailInput} id="register-email" type="email" className="input pl-11" required maxLength={254}
                autoComplete="email" value={email} placeholder="nama@email.com" onChange={(e) => setEmail(e.target.value)} disabled={sending} />
            </div>
            <p className="hint">Kami akan mengirim kode OTP 6 digit ke alamat ini.</p>
          </div>
          <button type="submit" className="btn-primary group w-full justify-between rounded-xl py-3.5" disabled={sending || remaining > 0} aria-busy={sending}>
            {sending ? 'Mengirim kode…' : remaining > 0 ? `Coba lagi dalam ${remaining} dtk` : 'Kirim kode OTP'}
            {sending ? <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden /> : <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden />}
          </button>
        </form>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {errorBox}
          <div className="flex items-center gap-3 rounded-xl border border-line bg-sunken/75 p-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface text-primary"><Mail className="h-5 w-5" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">Kode dikirim ke</p>
              <p className="break-all text-sm font-semibold">{sentEmail}</p>
            </div>
            <button type="button" onClick={editEmail} disabled={sending || busy} className="btn-quiet btn-sm shrink-0" aria-label="Ubah email"><Pencil className="h-3.5 w-3.5" aria-hidden /> Ubah</button>
          </div>
          {status && <p role="status" className="text-sm text-muted">{status}</p>}
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label htmlFor="register-otp" className="label">Kode OTP</label>
              <button type="button" className="text-xs font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-55"
                disabled={sending || busy || remaining > 0} onClick={sendCode}>
                {sending ? 'Mengirim…' : remaining > 0 ? `Kirim ulang (${remaining} dtk)` : 'Kirim ulang kode'}
              </button>
            </div>
            <input ref={otpInput} id="register-otp" className="input font-mono text-xl tracking-[.35em] tabular-nums"
              inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0,6))}
              pattern="[0-9]{6}" placeholder="000000" maxLength={6} required disabled={sending || busy} />
            <p className={`hint ${expired ? 'text-bad' : ''}`}>{expired ? 'Kode kedaluwarsa. Kirim ulang untuk melanjutkan.' : 'Kode berlaku 10 menit.'}</p>
          </div>
          <div className="border-t border-line pt-4">
            <label htmlFor="register-nama" className="label">Nama lengkap</label>
            <input id="register-nama" className="input" value={nama} onChange={e => setNama(e.target.value)}
              placeholder="Nama lengkapmu" autoComplete="name" required minLength={3} maxLength={100} disabled={busy} />
          </div>
          <div>
            <label htmlFor="register-kelas" className="label">Kelas</label>
            <input id="register-kelas" className="input" value={kelas} onChange={e => setKelas(e.target.value)}
              placeholder="Contoh: XI RPL 2" required maxLength={100} disabled={busy} />
          </div>
          <div>
            <label htmlFor="register-password" className="label">Password</label>
            <div className="relative">
              <input id="register-password" className="input pr-12" type={show ? 'text' : 'password'} value={password}
                onChange={e => setPassword(e.target.value)} required minLength={6} maxLength={72}
                placeholder="Minimal 6 karakter" autoComplete="new-password" disabled={busy} />
              <button type="button" onClick={() => setShow(v => !v)} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-muted hover:text-ink"
                aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}>{show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
            </div>
          </div>
          <button type="submit" className="btn-primary w-full justify-between rounded-xl py-3.5 text-[15px]" disabled={busy || sending || expired || otp.length !== 6} aria-busy={busy}>
            {busy ? 'Memverifikasi…' : 'Verifikasi & buat akun'}
            {busy ? <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden /> : <ShieldCheck className="h-5 w-5" aria-hidden />}
          </button>
        </form>
      )}
    </div>
  )
}
