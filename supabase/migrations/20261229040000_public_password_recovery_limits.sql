BEGIN;
CREATE TABLE public.password_recovery_limits (
  key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  last_requested_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 1 CHECK(attempts>0)
);
CREATE INDEX password_recovery_limits_expiry ON public.password_recovery_limits(last_requested_at);
ALTER TABLE public.password_recovery_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.password_recovery_limits FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.password_recovery_limits TO service_role;
CREATE OR REPLACE FUNCTION public.portal_claim_password_recovery(_email text,_email_key text,_ip_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE key_value text; limit_value integer; allowed boolean; recipient uuid;
BEGIN
 IF _email_key !~ '^[a-f0-9]{64}$' OR _ip_key !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid recovery rate key'; END IF;
 PERFORM pg_advisory_xact_lock(6122904,hashtext(_ip_key));
 DELETE FROM public.password_recovery_limits WHERE last_requested_at<now()-interval '7 days';
 FOREACH key_value IN ARRAY ARRAY['ip:'||_ip_key,'email:'||_email_key] LOOP
  limit_value:=CASE WHEN key_value LIKE 'ip:%' THEN 30 ELSE 5 END;
  INSERT INTO public.password_recovery_limits(key) VALUES(key_value)
  ON CONFLICT(key) DO UPDATE SET
    window_started_at=CASE WHEN password_recovery_limits.window_started_at<=now()-interval '1 hour' THEN now() ELSE password_recovery_limits.window_started_at END,
    attempts=CASE WHEN password_recovery_limits.window_started_at<=now()-interval '1 hour' THEN 1 ELSE password_recovery_limits.attempts+1 END,
    last_requested_at=now()
  WHERE (password_recovery_limits.window_started_at<=now()-interval '1 hour' OR password_recovery_limits.attempts<limit_value)
    AND (key_value LIKE 'ip:%' OR password_recovery_limits.last_requested_at<=now()-interval '60 seconds')
  RETURNING true INTO allowed;
  IF NOT coalesce(allowed,false) THEN RETURN NULL; END IF;
 END LOOP;
 SELECT id INTO recipient FROM auth.users WHERE lower(email)=lower(trim(_email)) LIMIT 1;
 RETURN recipient;
END;
$$;
REVOKE ALL ON FUNCTION public.portal_claim_password_recovery(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.portal_claim_password_recovery(text,text,text) TO service_role;
COMMIT;
