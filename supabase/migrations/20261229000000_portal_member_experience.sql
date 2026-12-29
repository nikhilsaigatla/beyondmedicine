BEGIN;

-- Only the authenticated server action can claim a send slot. No OTP is stored here.
CREATE TABLE IF NOT EXISTS public.password_code_requests (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  requested_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.password_code_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.password_code_requests FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.password_code_requests TO service_role;
CREATE OR REPLACE FUNCTION public.portal_claim_password_code(_user uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE claimed boolean;
BEGIN
  INSERT INTO public.password_code_requests(user_id,requested_at) VALUES(_user,now())
  ON CONFLICT(user_id) DO UPDATE SET requested_at=excluded.requested_at
  WHERE password_code_requests.requested_at <= now() - interval '60 seconds'
  RETURNING true INTO claimed;
  RETURN coalesce(claimed,false);
END;
$$;
REVOKE ALL ON FUNCTION public.portal_claim_password_code(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.portal_claim_password_code(uuid) TO service_role;

-- Photos are chosen in the portal, never imported from an OAuth identity.
CREATE OR REPLACE FUNCTION public.portal_guard_profile_avatar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.avatar_url IS NOT NULL AND NEW.avatar_url !~
    ('^https?://[^/]+/storage/v1/object/public/leadership-photos/profiles/' || NEW.id::text || '/[a-zA-Z0-9._-]+$') THEN
    NEW.avatar_url := NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS portal_guard_profile_avatar ON public.profiles;
CREATE TRIGGER portal_guard_profile_avatar BEFORE INSERT OR UPDATE OF avatar_url ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.portal_guard_profile_avatar();

CREATE OR REPLACE FUNCTION public.portal_sync_profile_avatar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.leadership_entries SET image_url=NEW.avatar_url WHERE assignee_id=NEW.id;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS portal_sync_profile_avatar ON public.profiles;
CREATE TRIGGER portal_sync_profile_avatar AFTER UPDATE OF avatar_url ON public.profiles
FOR EACH ROW WHEN (OLD.avatar_url IS DISTINCT FROM NEW.avatar_url)
EXECUTE FUNCTION public.portal_sync_profile_avatar();

-- Remove copied provider portraits, preserving portal uploads and curated leadership images.
UPDATE public.leadership_entries l SET image_url = NULL
FROM public.profiles p WHERE l.assignee_id = p.id AND l.image_url = p.avatar_url
AND p.avatar_url !~ ('^https?://[^/]+/storage/v1/object/public/leadership-photos/profiles/' || p.id::text || '/[a-zA-Z0-9._-]+$');
UPDATE public.profiles SET avatar_url = avatar_url
WHERE avatar_url IS NOT NULL AND avatar_url !~
  ('^https?://[^/]+/storage/v1/object/public/leadership-photos/profiles/' || id::text || '/[a-zA-Z0-9._-]+$');

CREATE OR REPLACE FUNCTION public.portal_guard_application()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_applications(auth.uid()) THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status NOT IN ('incomplete','pending') OR NEW.decided_at IS NOT NULL OR NEW.decided_by IS NOT NULL OR NEW.notes IS NOT NULL THEN
        RAISE EXCEPTION 'Officer approval required';
      END IF;
    ELSE
      IF NEW.decided_at IS DISTINCT FROM OLD.decided_at OR NEW.decided_by IS DISTINCT FROM OLD.decided_by OR NEW.notes IS DISTINCT FROM OLD.notes
        OR (NEW.status IS DISTINCT FROM OLD.status AND NOT ((OLD.status='incomplete' AND NEW.status='pending') OR (OLD.status='rejected' AND NEW.status IN ('incomplete','pending')))) THEN
        RAISE EXCEPTION 'Officer approval required';
      END IF;
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'rejected' AND NEW.status IN ('incomplete','pending') THEN
    INSERT INTO public.admin_audit_log(actor_user_id,target_user_id,action,entity,entity_id,metadata)
    VALUES(auth.uid(),NEW.user_id,'APPLICATION_REOPENED','applications',NEW.user_id::text,
      jsonb_build_object('previous_decided_at',OLD.decided_at,'previous_decided_by',OLD.decided_by,'previous_notes',OLD.notes));
    NEW.decided_at := NULL;
    NEW.decided_by := NULL;
    NEW.notes := NULL;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.portal_guard_profile_avatar() FROM PUBLIC,anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.portal_sync_profile_avatar() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
