BEGIN;
CREATE TABLE public.cohort_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.cohort_applications(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  research_score integer NOT NULL CHECK(research_score BETWEEN 1 AND 5),
  readiness_score integer NOT NULL CHECK(readiness_score BETWEEN 1 AND 5),
  recommendation text NOT NULL CHECK(recommendation IN ('ready','follow_up','not_ready')),
  notes text NOT NULL CHECK(length(trim(notes)) BETWEEN 1 AND 8000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(application_id,reviewer_id)
);
ALTER TABLE public.cohort_evaluations ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.cohort_evaluations TO authenticated;
GRANT ALL ON public.cohort_evaluations TO service_role;
CREATE OR REPLACE FUNCTION public.portal_evaluation_reviewer(_user uuid,_application uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT public.portal_active(_user) AND EXISTS(
 SELECT 1 FROM cohort_applications a WHERE a.id=_application AND a.user_id<>_user
 AND (public.portal_officer(_user) OR public.portal_interview_reviewer(_user,a.id)));
$$;
CREATE POLICY "review committee reads private evaluations" ON public.cohort_evaluations
FOR SELECT TO authenticated USING(public.portal_evaluation_reviewer(auth.uid(),application_id));
CREATE POLICY "reviewers submit their own evaluations" ON public.cohort_evaluations
FOR INSERT TO authenticated WITH CHECK(reviewer_id=auth.uid() AND public.portal_evaluation_reviewer(auth.uid(),application_id)
 AND EXISTS(SELECT 1 FROM cohort_applications a WHERE a.id=application_id AND a.status IN ('Submitted','Interview Scheduling','Under Review')));
CREATE POLICY "reviewers edit only their own active evaluations" ON public.cohort_evaluations
FOR UPDATE TO authenticated USING(reviewer_id=auth.uid() AND public.portal_evaluation_reviewer(auth.uid(),application_id)
 AND EXISTS(SELECT 1 FROM cohort_applications a WHERE a.id=application_id AND a.status IN ('Submitted','Interview Scheduling','Under Review')))
WITH CHECK(reviewer_id=auth.uid() AND public.portal_evaluation_reviewer(auth.uid(),application_id)
 AND EXISTS(SELECT 1 FROM cohort_applications a WHERE a.id=application_id AND a.status IN ('Submitted','Interview Scheduling','Under Review')));
CREATE OR REPLACE FUNCTION public.portal_guard_evaluation_identity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.application_id<>OLD.application_id OR NEW.reviewer_id<>OLD.reviewer_id THEN RAISE EXCEPTION 'Evaluation identity cannot change'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER cohort_evaluation_identity BEFORE UPDATE ON public.cohort_evaluations
FOR EACH ROW EXECUTE FUNCTION public.portal_guard_evaluation_identity();
CREATE TRIGGER cohort_evaluation_updated BEFORE UPDATE ON public.cohort_evaluations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
REVOKE EXECUTE ON FUNCTION public.portal_evaluation_reviewer(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.portal_evaluation_reviewer(uuid,uuid) TO authenticated,service_role;
REVOKE EXECUTE ON FUNCTION public.portal_guard_evaluation_identity() FROM PUBLIC,anon,authenticated;
COMMIT;
