-- Security: get_auth_user() must resolve only verified provider identities.
-- The previous `OR p.id::text = p_auth_user_id` fallback let an unsigned mock
-- session cookie authenticate as any person by id. Mock sessions are signed
-- and resolved in application code; Neon sessions match on auth_user_id only.
CREATE OR REPLACE FUNCTION public.get_auth_user(p_auth_user_id text)
RETURNS TABLE (
  person_id uuid,
  org_id uuid,
  person_name text,
  person_email text,
  person_role text,
  person_active boolean,
  org_name text,
  org_timezone text,
  trial_started_at timestamptz,
  trial_ends_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.org_id,
    p.name,
    p.email,
    p.role::text,
    p.active,
    o.name,
    o.timezone,
    o.trial_started_at,
    o.trial_ends_at
  FROM people p
  JOIN organizations o ON o.id = p.org_id
  WHERE p.auth_user_id = p_auth_user_id
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_auth_user(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_auth_user(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_auth_user(text) TO kept_app;
