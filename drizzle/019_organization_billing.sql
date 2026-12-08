-- Additive only. Existing organizations have no record and retain legacy access.
CREATE TABLE organization_billing (
 org_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
 customer_id text UNIQUE, subscription_id text UNIQUE, state jsonb NOT NULL
);
CREATE TABLE billing_events (
 id text PRIMARY KEY, org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 processed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE organization_billing ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_billing FORCE ROW LEVEL SECURITY;
ALTER TABLE billing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_events FORCE ROW LEVEL SECURITY;
CREATE POLICY billing_read ON organization_billing FOR SELECT USING (org_id = auth_get_current_org_id());
CREATE POLICY billing_events_read ON billing_events FOR SELECT USING (org_id = auth_get_current_org_id());
REVOKE ALL ON organization_billing, billing_events FROM PUBLIC, kept_app;
GRANT SELECT ON organization_billing, billing_events TO kept_app;
-- Writes use the existing server-only owner/BYPASSRLS connection.
-- Both application billing operations and all membership writes take this lock.
CREATE FUNCTION kept_check_member_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE tenant uuid; previous_tenant uuid; billing jsonb; seats integer; used integer;
 candidate_email text; candidate_id uuid; adding boolean := false;
BEGIN
 IF TG_OP <> 'INSERT' THEN previous_tenant := OLD.org_id; END IF;
 IF TG_OP = 'DELETE' THEN tenant := OLD.org_id; ELSE tenant := NEW.org_id; END IF;
 -- Deterministic order also supports moving members between organizations.
 IF previous_tenant IS NOT NULL AND previous_tenant IS DISTINCT FROM tenant THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(v::text,0)) FROM
     (SELECT DISTINCT unnest(ARRAY[previous_tenant,tenant]) v ORDER BY v) locked WHERE v IS NOT NULL;
 ELSIF tenant IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(tenant::text,0)); END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 IF tenant IS NULL THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME = 'people' THEN
   adding := NEW.active AND (TG_OP = 'INSERT' OR NOT OLD.active OR OLD.org_id IS DISTINCT FROM NEW.org_id);
   candidate_email := lower(NEW.email); candidate_id := NEW.id;
 ELSE
   adding := NEW.accepted_at IS NULL AND NEW.revoked_at IS NULL AND NEW.expires_at > now()
     AND (TG_OP = 'INSERT' OR OLD.org_id IS DISTINCT FROM NEW.org_id OR OLD.accepted_at IS NOT NULL OR OLD.revoked_at IS NOT NULL OR OLD.expires_at <= now() OR lower(OLD.email) IS DISTINCT FROM lower(NEW.email));
   candidate_email := lower(NEW.email); candidate_id := NEW.id;
 END IF;
 IF NOT adding THEN RETURN NEW; END IF;
 SELECT state INTO billing FROM organization_billing WHERE org_id = tenant;
 IF billing IS NULL OR billing->>'status' = 'legacy' THEN RETURN NEW; END IF;
 seats := CASE WHEN billing->>'status' IN ('active','trialing') THEN COALESCE((billing->>'capacity')::integer,0) ELSE 0 END;
 IF billing->>'status' = 'trialing' AND (billing->>'periodEnd')::bigint < extract(epoch FROM now()) THEN seats := 0; END IF;
 seats := least(seats,COALESCE((billing->>'pendingCapacity')::integer,seats));
 SELECT count(*) INTO used FROM people WHERE org_id = tenant AND active
   AND (TG_TABLE_NAME <> 'people' OR id <> candidate_id);
 SELECT used + count(DISTINCT lower(i.email)) INTO used FROM organization_invites i
   WHERE i.org_id = tenant AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
   AND (TG_TABLE_NAME <> 'organization_invites' OR i.id <> candidate_id)
   AND lower(i.email) <> candidate_email
   AND NOT EXISTS (SELECT 1 FROM people p WHERE p.org_id = tenant AND p.active AND lower(p.email) = lower(i.email));
 IF TG_TABLE_NAME = 'organization_invites' AND EXISTS (SELECT 1 FROM people WHERE org_id = tenant AND active AND lower(email) = candidate_email) THEN RETURN NEW; END IF;
 IF used + 1 > seats THEN RAISE EXCEPTION 'Member capacity reached. Update the subscription.' USING ERRCODE = '23514'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kept_check_member_capacity() FROM PUBLIC;
CREATE TRIGGER billing_people_capacity BEFORE INSERT OR UPDATE OR DELETE ON people FOR EACH ROW EXECUTE FUNCTION kept_check_member_capacity();
CREATE TRIGGER billing_invite_capacity BEFORE INSERT OR UPDATE OR DELETE ON organization_invites FOR EACH ROW EXECUTE FUNCTION kept_check_member_capacity();
CREATE FUNCTION kept_initialize_billing() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
 INSERT INTO organization_billing(org_id,state) VALUES(NEW.id,jsonb_build_object(
   'plan','starter','capacity',10,'status','trialing','cancelAtPeriodEnd',false,
   'periodEnd',extract(epoch FROM now() + interval '14 days')::bigint,'checkoutAttempt',0));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kept_initialize_billing() FROM PUBLIC;
CREATE TRIGGER initialize_organization_billing AFTER INSERT ON organizations FOR EACH ROW EXECUTE FUNCTION kept_initialize_billing();
