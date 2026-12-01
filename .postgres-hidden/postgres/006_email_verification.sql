-- Add email verification status tracking to public.users
BEGIN;

DO $$
DECLARE
  had_col boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'users'
      AND column_name = 'email_verified'
  ) INTO had_col;

  IF NOT had_col THEN
    ALTER TABLE IF EXISTS public.users
      ADD COLUMN email_verified boolean NOT NULL DEFAULT false;
    ALTER TABLE IF EXISTS public.users
      ADD COLUMN IF NOT EXISTS email_verified_at bigint;
    UPDATE public.users
    SET email_verified = true,
        email_verified_at = COALESCE(email_verified_at, (extract(epoch from now()) * 1000)::bigint)
    WHERE role IN ('admin', 'seller') AND email_verified = false;
  ELSE
    ALTER TABLE IF EXISTS public.users
      ADD COLUMN IF NOT EXISTS email_verified_at bigint;
  END IF;
END $$;

COMMIT;
