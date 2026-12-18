import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { createRegistrationOtp, normalizeEmail, assertMailConfig } from '../server/lib/registration-otp.js'
import { HttpError } from '../server/lib/http.js'

process.env.REGISTRATION_OTP_SECRET = 'test-only-random-secret-with-more-than-32-characters'

const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8')
const migration = await readFile(new URL('../db/arsiva-v1.2-email-otp.sql', import.meta.url), 'utf8')
const db = new PGlite()
await db.exec(schema)
await db.exec(migration)
const adapt = async (runner, sql, params = []) => {
  const result = await runner.query(sql, params)
  return { rows: result.rows, rowCount: result.rows.length || result.affectedRows || 0 }
}
const query = (sql, params) => adapt(db, sql, params)
const tx = (fn) => db.transaction(client => fn({ query: (sql, params) => adapt(client, sql, params) }))
const emails = []
const service = createRegistrationOtp({ query, tx, checkMailConfig() {}, sendMail: async (email, code) => emails.push({ email, code }) })
const user = async (client, email) => (await client.query(
  "INSERT INTO users (nama_lengkap, kelas, password, role, email, email_verified_at) VALUES ($1,'XI TEST','hash','USER',$2,NOW()) RETURNING id_user,email",
  [email, email],
)).rows[0]
const signup = (email, otp, ip = '192.0.2.10', createUser = user) => service.verifyAndRegister({ email, otp, ip, createUser })
const count = async (email) => Number((await query('SELECT COUNT(*) AS n FROM users WHERE email=$1', [email])).rows[0].n)
const lastCode = () => emails.at(-1).code
const status = code => error => error instanceof HttpError && error.status === code

test('normalizes email and rejects malformed input', () => {
  assert.equal(normalizeEmail('  User@Example.TEST '), 'user@example.test')
  for (const address of ['x', 'test@example', 'a,b@example.test', 'a@-test.example', 'a@foo..test', '<a@example.test>', 'a\n@example.test']) {
    assert.throws(() => normalizeEmail(address), status(400))
  }
})

test('migration is idempotent; old users can still have a NULL email', async () => {
  await query("INSERT INTO users(nama_lengkap,kelas,password,role) VALUES ('Legacy user','XI TEST','old-hash','USER')")
  await db.exec(migration)
  assert.equal((await query("SELECT email FROM users WHERE nama_lengkap='Legacy user'")).rows[0].email,null)
})

test('rejects direct signup without a matching challenge', async () => {
  await assert.rejects(signup('unknown@example.test', undefined), status(400))
  await assert.rejects(signup('unknown@example.test', '123456'), status(400))
  assert.equal(await count('unknown@example.test'),0)
})

test('delivers a six-digit code; correct OTP creates exactly one account', async () => {
  const info = await service.issue('  New@Example.Test ', '192.0.2.10')
  assert.deepEqual(info,{expires_in:600,resend_after:60})
  assert.equal(emails.at(-1).email,'new@example.test')
  const code = lastCode()
  assert.match(code,/^\d{6}$/)
  const rows = (await query('SELECT code_hash, delivered_at, attempts_left FROM registration_otp_challenges')).rows
  assert.equal(rows.length,1)
  assert.notEqual(rows[0].code_hash,code)
  assert.equal(rows[0].code_hash.length,64)
  assert.ok(rows[0].delivered_at)
  assert.equal(await count('new@example.test'),0)
  await assert.rejects(signup('another@example.test', code), status(400))
  const created = await signup('NEW@example.test',code)
  assert.equal(created.email,'new@example.test')
  assert.equal(await count('new@example.test'),1)
  assert.ok((await query('SELECT email_verified_at FROM users WHERE email=$1',['new@example.test'])).rows[0].email_verified_at)
  await assert.rejects(signup('new@example.test',code), status(400))
  assert.equal(await count('new@example.test'),1)
})

test('resend cooldown, prior code invalidation, and one-time concurrent use', async () => {
  const addr = 'resend@example.test'
  await service.issue(addr,'192.0.2.11')
  const old = lastCode()
  await assert.rejects(service.issue(addr,'192.0.2.11'),status(429))
  await query("UPDATE registration_otp_challenges SET sent_at=NOW()-INTERVAL '61 seconds'")
  await service.issue(addr,'192.0.2.11')
  const current = lastCode()
  if (old !== current) await assert.rejects(signup(addr,old),status(400))
  const both = await Promise.allSettled([signup(addr,current),signup(addr,current)])
  assert.equal(both.filter(x => x.status === 'fulfilled').length,1)
  assert.equal(await count(addr),1)
})

test('five incorrect attempts permanently invalidate that challenge', async () => {
  const addr = 'locked@example.test'
  await service.issue(addr,'192.0.2.12')
  const code = lastCode()
  const wrong = code === '000000' ? '111111' : '000000'
  for(let i=0;i<5;i++) await assert.rejects(signup(addr,wrong),status(400))
  await assert.rejects(signup(addr,code),status(400))
  assert.equal(await count(addr),0)
})

test('expired and undelivered codes cannot create accounts', async () => {
  const addr = 'expired@example.test'
  await service.issue(addr,'192.0.2.13')
  const code = lastCode()
  await query("UPDATE registration_otp_challenges SET expires_at=NOW()-INTERVAL '1 second'")
  await assert.rejects(signup(addr,code),status(400))
  assert.equal(await count(addr),0)
  let failedCode
  const failed = createRegistrationOtp({query,tx,checkMailConfig() {},sendMail:async (_email,c) => {failedCode=c;throw new HttpError(503,'provider unavailable')}})
  await assert.rejects(failed.issue('failed@example.test','192.0.2.14'),status(503))
  await assert.rejects(signup('failed@example.test',failedCode),status(400))
  assert.equal(await count('failed@example.test'),0)
})

test('account creation failure rolls back OTP consumption', async () => {
  const addr='retry@example.test'
  await service.issue(addr,'192.0.2.15')
  const code=lastCode()
  await assert.rejects(signup(addr,code,'192.0.2.15',async () => { throw new HttpError(409,'name in use') }),status(409))
  const created=await signup(addr,code)
  assert.equal(created.email,addr)
})

test('case-insensitive email uniqueness enforced in the database', async () => {
  await assert.rejects(query("INSERT INTO users(nama_lengkap,kelas,password,email) VALUES ('Another test','XI','hash','NEW@EXAMPLE.TEST')"), error=>error.code==='23505')
})

test('email and per-IP limits persist across OTP service instances', async () => {
  const addr = 'send-limit@example.test'
  for(let i=0;i<5;i++){
    await service.issue(addr,'192.0.2.99')
    await query("UPDATE registration_otp_challenges SET sent_at=NOW()-INTERVAL '61 seconds'")
  }
  await assert.rejects(service.issue(addr,'192.0.2.99'),status(429))
  for(let i=0;i<15;i++) await service.issue(`ip-limit-${i}@example.test`,'192.0.2.99')
  await assert.rejects(service.issue('ip-limit-last@example.test','192.0.2.99'),status(429))
})

test('production never uses the Resend test sender', () => {
  const old = {key:process.env.RESEND_API_KEY,from:process.env.RESEND_FROM_EMAIL,env:process.env.VERCEL_ENV}
  process.env.RESEND_API_KEY='test-configuration'
  process.env.RESEND_FROM_EMAIL='Arsiva <onboarding@resend.dev>'
  process.env.VERCEL_ENV='production'
  assert.throws(assertMailConfig,status(503))
  for (const [key,value] of Object.entries({RESEND_API_KEY:old.key,RESEND_FROM_EMAIL:old.from,VERCEL_ENV:old.env})) {
    if(value===undefined) delete process.env[key]; else process.env[key]=value
  }
})

test.after(async () => db.close())
