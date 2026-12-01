-- Allow passwordless OTP accounts in public.users to own sessions in app_private.sessions
-- and ensure public.otp_challenges exists idempotently.
BEGIN;

ALTER TABLE app_private.sessions
  DROP CONSTRAINT IF EXISTS sessions_user_id_fkey;

ALTER TABLE app_private.sessions
  ADD CONSTRAINT sessions_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(uid) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS public.otp_challenges (
  id text PRIMARY KEY,
  phone_e164 text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  expires_at bigint NOT NULL,
  consumed_at bigint,
  request_ip text,
  created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
);

CREATE INDEX IF NOT EXISTS idx_otp_challenges_phone_created
  ON public.otp_challenges(phone_e164, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_otp_challenges_expires
  ON public.otp_challenges(expires_at);

COMMIT;
