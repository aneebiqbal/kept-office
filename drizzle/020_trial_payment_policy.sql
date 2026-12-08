-- Forward-only policy: existing billing records are deliberately unchanged.
CREATE OR REPLACE FUNCTION kept_initialize_billing() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
 INSERT INTO organization_billing(org_id,state) VALUES(NEW.id,jsonb_build_object(
   'plan','starter','capacity',10,'status','trialing','cancelAtPeriodEnd',false,
   'periodEnd',extract(epoch FROM now() + interval '14 days')::bigint,
   'checkoutAttempt',0,'requirePaymentAfterTrial',true));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kept_initialize_billing() FROM PUBLIC;
