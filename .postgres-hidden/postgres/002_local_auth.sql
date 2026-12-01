-- Standalone PostgreSQL authentication foundation, not a public API.
-- The application must enforce its own authorisation before accessing data.
BEGIN;
CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC;

CREATE TABLE IF NOT EXISTS app_private.credentials (
  user_id text PRIMARY KEY REFERENCES public.users(uid) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  password_salt text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT credentials_email_normalized CHECK (email = lower(btrim(email)))
);

CREATE TABLE IF NOT EXISTS app_private.sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES app_private.credentials(user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_local_sessions_user ON app_private.sessions(user_id);
REVOKE ALL ON ALL TABLES IN SCHEMA app_private FROM PUBLIC;
COMMIT;
