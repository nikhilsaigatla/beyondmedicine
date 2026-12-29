BEGIN;
-- Each submitted/reviewed application cycle has its own idempotency key.
CREATE OR REPLACE FUNCTION public.portal_application_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE meta jsonb; BEGIN
 IF TG_OP='INSERT' THEN
   SELECT raw_user_meta_data INTO meta FROM auth.users WHERE id=NEW.user_id;
   INSERT INTO notification_preferences(user_id,phone,sms_enabled,sms_consent_at)
   VALUES(NEW.user_id,CASE WHEN NEW.phone ~ '^\+[1-9][0-9]{7,14}$' THEN NEW.phone END,
    coalesce(meta->>'sms_consent','false')='true' AND coalesce(NEW.phone ~ '^\+[1-9][0-9]{7,14}$',false),
    CASE WHEN meta->>'sms_consent'='true' THEN now() END) ON CONFLICT DO NOTHING;
 END IF;
 IF NEW.status='pending' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
   PERFORM portal_notify(NEW.user_id,'membership','Application received','Your application is under review. Portal access is pending officer approval.','/portal','application-received:'||NEW.user_id||':'||coalesce(NEW.submitted_at,NEW.updated_at)::text);
 END IF;
 IF NEW.status='approved' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
   PERFORM portal_notify(NEW.user_id,'membership','Membership approved','Your Beyond Medicine account is ready. Welcome to the member portal.','/portal','membership-approved:'||NEW.user_id||':'||coalesce(NEW.decided_at,NEW.updated_at)::text);
 END IF;
 IF NEW.status='approved' AND lower(coalesce(NEW.cohort_preference,'')) IN ('intermediate','advanced') THEN
   INSERT INTO cohort_applications(user_id,cohort) VALUES(NEW.user_id,initcap(NEW.cohort_preference)) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
COMMIT;
