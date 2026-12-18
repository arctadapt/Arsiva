import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import { HttpError } from './http.js'

export const OTP_TTL_SECONDS = 600
export const OTP_RESEND_SECONDS = 60
const OTP_ATTEMPTS = 5

export function normalizeEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  // Common unquoted mailbox addresses; reject lists, control characters, and display names.
  const match = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)
  const local = email.split('@')[0]
  if (email.length > 254 || !match || local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
      email.split('@')[1]?.split('.').some(label => label.length > 63 || label.startsWith('-') || label.endsWith('-'))) {
    throw new HttpError(400, 'Masukkan alamat email yang valid.')
  }
  return email
}

export function requestIp(req) {
  // Vercel sets and overwrites x-forwarded-for. For local development, trust only the socket.
  const forwarded = process.env.VERCEL === '1' ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : ''
  return isIP(forwarded) ? forwarded : (req.socket?.remoteAddress || 'unknown')
}

function secret() {
  const key = process.env.REGISTRATION_OTP_SECRET
  if (!key || key.length < 32) throw new HttpError(503, 'Pendaftaran belum tersedia. Silakan hubungi admin.')
  return key
}
function digest(purpose, ...parts) {
  return createHmac('sha256', secret()).update(JSON.stringify([purpose, ...parts])).digest('hex')
}
function sameDigest(a, b) {
  const x = Buffer.from(a, 'hex'), y = Buffer.from(b, 'hex')
  return x.length === y.length && timingSafeEqual(x, y)
}

export function assertMailConfig() {
  const sender = process.env.RESEND_FROM_EMAIL || ''
  if (!process.env.RESEND_API_KEY || !sender ||
      (process.env.VERCEL_ENV === 'production' && /@resend\.dev(?:>|$)/i.test(sender.trim()))) {
    throw new HttpError(503, 'Pengiriman kode verifikasi belum tersedia. Silakan hubungi admin.')
  }
  secret()
}

/** Only the server can send mail. No OTP or provider response body is ever logged. */
export async function sendRegistrationOtp(email, code, challengeId) {
  assertMailConfig()
  const body = {
    from: process.env.RESEND_FROM_EMAIL,
    to: [email],
    subject: 'Kode verifikasi email Arsiva',
    text: `Kode verifikasi pendaftaran Arsiva: ${code}\n\nKode berlaku 10 menit dan hanya bisa digunakan sekali. Jangan bagikan kode ini kepada siapa pun. Jika kamu tidak meminta pendaftaran, abaikan email ini.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#1f291f"><h1 style="font-size:24px">Verifikasi email Arsiva</h1><p>Masukkan kode berikut untuk membuat akun baru.</p><p style="font-size:34px;letter-spacing:8px;font-weight:bold;padding:18px;background:#edefe5;text-align:center;border-radius:12px">${code}</p><p>Kode berlaku 10 menit dan hanya bisa digunakan sekali. Jangan bagikan kode ini.</p><p style="color:#586558;font-size:13px">Jika kamu tidak meminta pendaftaran, abaikan email ini.</p></div>`,
  }
  let response
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Arsiva/1.2',
        'Idempotency-Key': `arsiva-otp-${challengeId}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    })
  } catch {
    throw new HttpError(503, 'Kode belum bisa dikirim. Coba lagi sebentar.')
  }
  if (!response.ok) {
    // Status only; never output the email, code, credentials or provider payload.
    console.warn('Registration email failed:', response.status)
    throw new HttpError(503, 'Kode belum bisa dikirim. Coba lagi sebentar.')
  }
  const result = await response.json().catch(() => null)
  if (!result?.id) throw new HttpError(503, 'Kode belum bisa dikirim. Coba lagi sebentar.')
}

/** Atomic persistent limiter, shared across all serverless instances. */
async function takeLimit(run, key, limit, seconds) {
  const { rowCount } = await run(
    `INSERT INTO registration_otp_limits (rate_key, hits, resets_at)
     VALUES ($1, 1, NOW() + $3::int * INTERVAL '1 second')
     ON CONFLICT (rate_key) DO UPDATE SET
       hits = CASE WHEN registration_otp_limits.resets_at <= NOW() THEN 1 ELSE registration_otp_limits.hits + 1 END,
       resets_at = CASE WHEN registration_otp_limits.resets_at <= NOW() THEN EXCLUDED.resets_at ELSE registration_otp_limits.resets_at END
     WHERE registration_otp_limits.resets_at <= NOW() OR registration_otp_limits.hits < $2::int
     RETURNING hits`, [key, limit, seconds],
  )
  return rowCount > 0
}

const rateError = () => new HttpError(429, 'Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi.')
const invalidOtp = () => new HttpError(400, 'Kode OTP tidak valid, sudah kedaluwarsa, atau telah digunakan. Periksa kode atau minta kode baru.')

/** Inject database and mail adapters for integration tests without sending real email. */
export function createRegistrationOtp({ query, tx, sendMail = sendRegistrationOtp, checkMailConfig = assertMailConfig }) {
  async function issue(rawEmail, ip) {
    const email = normalizeEmail(rawEmail)
    checkMailConfig()
    const emailKey = digest('email', email)
    const ipKey = digest('ip', ip)
    if (!(await takeLimit(query, `request-send:${ipKey}`, 25, 60))) throw rateError()

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const challengeId = randomUUID()
    const codeHash = digest('code', emailKey, challengeId, code)
    await tx(async client => {
      const run = client.query.bind(client)
      // The conditional UPSERT enforces cooldown even when requests race.
      const reserved = await run(
        `INSERT INTO registration_otp_challenges
           (email_key, challenge_id, code_hash, sent_at, expires_at, attempts_left)
         VALUES ($1, $2, $3, NOW(), NOW() + INTERVAL '10 minutes', $4)
         ON CONFLICT (email_key) DO UPDATE SET
           challenge_id=EXCLUDED.challenge_id, code_hash=EXCLUDED.code_hash,
           sent_at=EXCLUDED.sent_at, expires_at=EXCLUDED.expires_at, attempts_left=EXCLUDED.attempts_left,
           delivered_at=NULL, consumed_at=NULL
         WHERE registration_otp_challenges.sent_at <= NOW() - INTERVAL '60 seconds'
         RETURNING challenge_id`, [emailKey, challengeId, codeHash, OTP_ATTEMPTS],
      )
      if (!reserved.rowCount) throw new HttpError(429, 'Tunggu 60 detik sebelum meminta kode baru.')
      if (!(await takeLimit(run, `send-email:${emailKey}`, 5, 86400))) throw rateError()
      if (!(await takeLimit(run, `send-ip:${ipKey}`, 20, 3600))) throw rateError()
      if (!(await takeLimit(run, 'send-global-hour', 100, 3600))) throw rateError()
      if (!(await takeLimit(run, 'send-global-day', 300, 86400))) throw rateError()
    })

    // Email is sent only after the database reservation is committed.
    // If delivery fails, this challenge is unusable and the cooldown remains.
    await sendMail(email, code, challengeId)
    const delivered = await query(
      `UPDATE registration_otp_challenges
       SET delivered_at=NOW(), expires_at=NOW()+INTERVAL '10 minutes'
       WHERE email_key=$1 AND challenge_id=$2 RETURNING expires_at`,
      [emailKey, challengeId],
    )
    if (!delivered.rowCount) throw new HttpError(409, 'Kode sudah diganti. Gunakan kode terbaru.')
    // Prune expired opaque keys occasionally. No plaintext pending email or IP is stored.
    if (randomInt(0, 20) === 0) {
      await query("DELETE FROM registration_otp_challenges WHERE expires_at < NOW() - INTERVAL '1 day'").catch(() => {})
      await query("DELETE FROM registration_otp_limits WHERE resets_at < NOW() - INTERVAL '1 day'").catch(() => {})
    }
    return { expires_in: OTP_TTL_SECONDS, resend_after: OTP_RESEND_SECONDS }
  }

  async function verifyAndRegister({ email: rawEmail, otp, ip, createUser }) {
    const email = normalizeEmail(rawEmail)
    if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) throw invalidOtp()
    const emailKey = digest('email', email)
    const ipKey = digest('ip', ip)
    if (!(await takeLimit(query, `verify-ip:${ipKey}`, 40, 600))) throw rateError()
    const outcome = await tx(async client => {
      const { rows: [row] } = await client.query(
        `SELECT challenge_id, code_hash, attempts_left
         FROM registration_otp_challenges
         WHERE email_key=$1 AND delivered_at IS NOT NULL AND consumed_at IS NULL
           AND expires_at > NOW() AND attempts_left > 0 FOR UPDATE`, [emailKey],
      )
      if (!row) return { verified: false }
      const hash = digest('code', emailKey, row.challenge_id, otp)
      if (!sameDigest(hash, row.code_hash)) {
        await client.query('UPDATE registration_otp_challenges SET attempts_left=attempts_left-1 WHERE email_key=$1', [emailKey])
        // Commit the failed attempt rather than throwing inside the transaction.
        return { verified: false }
      }
      // User insert and consumption share one transaction. A retry cannot reuse this OTP.
      const user = await createUser(client, email)
      await client.query(
        `UPDATE registration_otp_challenges SET consumed_at=NOW(), attempts_left=0, code_hash=''
         WHERE email_key=$1`, [emailKey],
      )
      return { verified: true, user }
    })
    if (!outcome.verified) throw invalidOtp()
    return outcome.user
  }

  return { issue, verifyAndRegister }
}
