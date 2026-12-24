-- =====================================================================
-- ART Adherence Study Dashboard — Supabase Schema & Password Auth Setup
-- Run this inside Supabase Dashboard -> SQL Editor -> New Query
-- =====================================================================

-- 1. Enable pgcrypto for bcrypt password hashing and secure random tokens
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 2. Main table for anonymous questionnaire responses
CREATE TABLE IF NOT EXISTS public.study_responses (
  id text PRIMARY KEY,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL CHECK (source IN ('form', 'csv', 'sample')),
  source_label text,
  fingerprint text NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS study_responses_submitted_at_idx
  ON public.study_responses (submitted_at DESC);

CREATE INDEX IF NOT EXISTS study_responses_fingerprint_idx
  ON public.study_responses (fingerprint);

ALTER TABLE public.study_responses ENABLE ROW LEVEL SECURITY;

-- Replace any old open SELECT policy so patient responses are readable only via verified Admin RPC
DROP POLICY IF EXISTS "allow_anon_select_study_responses" ON public.study_responses;
DROP POLICY IF EXISTS "allow_anon_insert_study_responses" ON public.study_responses;

CREATE POLICY "allow_anon_insert_study_responses"
  ON public.study_responses
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    source IN ('form', 'csv', 'sample')
    AND jsonb_typeof(answers) = 'object'
    AND length(id) BETWEEN 3 AND 64
  );

REVOKE SELECT, UPDATE, DELETE ON TABLE public.study_responses FROM anon;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT INSERT ON TABLE public.study_responses TO anon, authenticated;

-- 3. Locked-down tables for hashed admin password & expiring session tokens
-- No anon/authenticated policies exist, so browser clients can never read these directly.
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_sessions (
  token_hash text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS public.admin_login_state (
  id integer PRIMARY KEY CHECK (id = 1),
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz
);

INSERT INTO public.admin_login_state (id, failed_attempts, locked_until)
VALUES (1, 0, NULL)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_login_state ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.app_settings FROM anon, authenticated;
REVOKE ALL ON TABLE public.admin_sessions FROM anon, authenticated;
REVOKE ALL ON TABLE public.admin_login_state FROM anon, authenticated;

-- 4. Helper to hash session tokens before storing them
CREATE OR REPLACE FUNCTION public._hash_session_token(raw_token text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, extensions
AS $$
  SELECT encode(extensions.digest(raw_token, 'sha256'), 'hex');
$$;

REVOKE ALL ON FUNCTION public._hash_session_token(text) FROM PUBLIC, anon, authenticated;

-- 5. Check whether an admin password has been stored in the database
CREATE OR REPLACE FUNCTION public.get_admin_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  has_password boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.app_settings
    WHERE key = 'admin_password_hash' AND length(value) > 0
  ) INTO has_password;

  RETURN jsonb_build_object(
    'configured', has_password,
    'ready', true
  );
END;
$$;

-- 6. One-time setup RPC (locks automatically once a password exists)
CREATE OR REPLACE FUNCTION public.setup_admin_password(new_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  already_exists boolean;
  pw_hash text;
  raw_token text;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.app_settings
    WHERE key = 'admin_password_hash' AND length(value) > 0
  ) INTO already_exists;

  IF already_exists THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin password is already set.');
  END IF;

  IF new_password IS NULL OR length(new_password) < 6 OR length(new_password) > 128 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Password must be between 6 and 128 characters.');
  END IF;

  pw_hash := extensions.crypt(new_password, extensions.gen_salt('bf', 10));

  INSERT INTO public.app_settings (key, value, updated_at)
  VALUES ('admin_password_hash', pw_hash, now());

  raw_token := encode(extensions.gen_random_bytes(32), 'hex');

  INSERT INTO public.admin_sessions (token_hash, expires_at)
  VALUES (public._hash_session_token(raw_token), now() + interval '12 hours');

  RETURN jsonb_build_object('ok', true, 'token', raw_token);
END;
$$;

-- 7. Password-only admin sign-in RPC (no email required) with basic brute-force throttling
CREATE OR REPLACE FUNCTION public.admin_login(candidate text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  stored_hash text;
  state_row public.admin_login_state%ROWTYPE;
  raw_token text;
BEGIN
  DELETE FROM public.admin_sessions WHERE expires_at < now();

  SELECT * INTO state_row FROM public.admin_login_state WHERE id = 1 FOR UPDATE;

  IF state_row.locked_until IS NOT NULL AND state_row.locked_until > now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Too many failed attempts. Please wait 5 minutes.');
  END IF;

  SELECT value INTO stored_hash
  FROM public.app_settings
  WHERE key = 'admin_password_hash';

  IF stored_hash IS NULL OR length(stored_hash) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin password is not configured yet.');
  END IF;

  IF candidate IS NULL OR length(candidate) = 0 OR length(candidate) > 128
     OR extensions.crypt(candidate, stored_hash) <> stored_hash THEN
    UPDATE public.admin_login_state
    SET failed_attempts = CASE
          WHEN locked_until IS NOT NULL AND locked_until <= now() THEN 1
          ELSE failed_attempts + 1
        END,
        locked_until = CASE
          WHEN (CASE WHEN locked_until IS NOT NULL AND locked_until <= now() THEN 1 ELSE failed_attempts + 1 END) >= 8
            THEN now() + interval '5 minutes'
          ELSE NULL
        END
    WHERE id = 1;

    RETURN jsonb_build_object('ok', false, 'error', 'Incorrect admin password.');
  END IF;

  UPDATE public.admin_login_state
  SET failed_attempts = 0, locked_until = NULL
  WHERE id = 1;

  raw_token := encode(extensions.gen_random_bytes(32), 'hex');

  INSERT INTO public.admin_sessions (token_hash, expires_at)
  VALUES (public._hash_session_token(raw_token), now() + interval '12 hours');

  RETURN jsonb_build_object('ok', true, 'token', raw_token);
END;
$$;

-- 8. Session verification & logout RPCs
CREATE OR REPLACE FUNCTION public.verify_admin_session(session_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF session_token IS NULL OR length(session_token) < 16 THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.admin_sessions
    WHERE token_hash = public._hash_session_token(session_token)
      AND expires_at > now()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_logout(session_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF session_token IS NOT NULL AND length(session_token) >= 16 THEN
    DELETE FROM public.admin_sessions
    WHERE token_hash = public._hash_session_token(session_token);
  END IF;
END;
$$;

-- 9. Protected Admin CRUD RPCs for study_responses
CREATE OR REPLACE FUNCTION public.admin_list_responses(session_token text)
RETURNS SETOF public.study_responses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.verify_admin_session(session_token) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT * FROM public.study_responses
  ORDER BY submitted_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_response(session_token text, response_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.verify_admin_session(session_token) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.study_responses WHERE id = response_id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_clear_responses(session_token text, only_sample boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  deleted_count integer;
BEGIN
  IF NOT public.verify_admin_session(session_token) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  IF only_sample THEN
    DELETE FROM public.study_responses WHERE source = 'sample';
  ELSE
    DELETE FROM public.study_responses;
  END IF;

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- Grant execute only on public-facing RPCs
REVOKE ALL ON FUNCTION public.get_admin_status() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.setup_admin_password(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_login(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.verify_admin_session(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_logout(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_responses(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_delete_response(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_clear_responses(text, boolean) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_admin_status() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.setup_admin_password(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_login(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_admin_session(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_logout(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_responses(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_response(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_clear_responses(text, boolean) TO anon, authenticated;

-- 10. Optional: To set or reset the admin password from SQL Editor, run:
-- INSERT INTO public.app_settings (key, value, updated_at)
-- VALUES ('admin_password_hash', extensions.crypt('<YOUR_PASSWORD>', extensions.gen_salt('bf', 10)), now())
-- ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- 11. Verification summary
SELECT
  current_database() AS database_name,
  (SELECT count(*) FROM public.study_responses) AS response_rows,
  EXISTS (
    SELECT 1 FROM public.app_settings
    WHERE key = 'admin_password_hash' AND length(value) > 0
  ) AS admin_password_saved,
  now() AS checked_at;
