-- Arsiva 1.2: verifikasi email untuk pendaftaran baru.
-- Migrasi aditif; akun lama tanpa email tetap dapat masuk.
-- Jalankan pada branch pengujian sebelum production.
BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email varchar(254),
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS users_email_unik
  ON users (LOWER(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS registration_otp_challenges (
  email_key text PRIMARY KEY,
  challenge_id uuid NOT NULL,
  code_hash text NOT NULL,
  sent_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  delivered_at timestamptz,
  consumed_at timestamptz,
  attempts_left smallint NOT NULL CHECK (attempts_left BETWEEN 0 AND 5)
);
CREATE INDEX IF NOT EXISTS registration_otp_expiry_idx
  ON registration_otp_challenges (expires_at);

CREATE TABLE IF NOT EXISTS registration_otp_limits (
  rate_key text PRIMARY KEY,
  hits integer NOT NULL CHECK (hits >= 1),
  resets_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS registration_rate_expiry_idx
  ON registration_otp_limits (resets_at);

COMMIT;
