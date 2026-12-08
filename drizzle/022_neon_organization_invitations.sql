-- Application-owned links only; never alter the managed neon_auth schema.
CREATE TABLE IF NOT EXISTS kept_neon_organization_links (
  org_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  auth_base text NOT NULL,
  neon_org_id text NOT NULL,
  created_by uuid NOT NULL REFERENCES people(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(auth_base,neon_org_id)
);
CREATE TABLE IF NOT EXISTS kept_neon_invitation_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES kept_neon_organization_links(org_id) ON DELETE CASCADE,
  auth_base text NOT NULL,
  invite_id uuid UNIQUE REFERENCES organization_invites(id) ON DELETE CASCADE,
  target_person_id uuid REFERENCES people(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK(purpose IN ('member','admin_access')),
  email text NOT NULL,
  kept_role text NOT NULL,
  team_id uuid REFERENCES teams(id),
  created_by uuid NOT NULL REFERENCES people(id),
  inviter_auth_id text NOT NULL,
  neon_invitation_id text,
  state text NOT NULL DEFAULT 'preparing' CHECK(state IN ('preparing','sent','accepted','revoked','failed')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(auth_base,neon_invitation_id),
  CHECK((purpose='member' AND invite_id IS NOT NULL AND target_person_id IS NULL)
     OR (purpose='admin_access' AND invite_id IS NULL AND target_person_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS kept_neon_invitation_pending ON kept_neon_invitation_links(org_id,lower(email));
ALTER TABLE kept_neon_organization_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE kept_neon_organization_links FORCE ROW LEVEL SECURITY;
ALTER TABLE kept_neon_invitation_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE kept_neon_invitation_links FORCE ROW LEVEL SECURITY;
REVOKE ALL ON kept_neon_organization_links,kept_neon_invitation_links FROM PUBLIC,kept_app;
-- Trusted server connection only. Existing invitation records and roles are unchanged.
