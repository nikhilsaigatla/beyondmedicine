BEGIN;
CREATE TABLE public.personal_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '' CHECK(length(description)<=4000),
  location text NOT NULL DEFAULT '' CHECK(length(location)<=500),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
  reminder_hours integer CHECK(reminder_hours>0 AND reminder_hours<=720),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX personal_appointments_user_time ON public.personal_appointments(user_id,starts_at);
ALTER TABLE public.personal_appointments ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.personal_appointments TO authenticated;
GRANT ALL ON public.personal_appointments TO service_role;
CREATE POLICY "personal appointments belong only to their owner" ON public.personal_appointments
FOR ALL TO authenticated USING(user_id=auth.uid() AND public.portal_active(auth.uid()))
WITH CHECK(user_id=auth.uid() AND public.portal_active(auth.uid()));
CREATE TRIGGER personal_appointments_updated BEFORE UPDATE ON public.personal_appointments
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.queue_portal_reminders()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r record; BEGIN
 FOR r IN
   SELECT e.id::text item,e.title,e.starts_at due,reg.user_id,'events' category,'/portal/events' link,24 hours FROM portal_events e JOIN event_registrations reg ON reg.event_id=e.id WHERE NOT e.cancelled
   UNION ALL SELECT e.id::text,e.title,e.starts_at,reg.user_id,'events','/portal/events',e.reminder_hours FROM portal_events e JOIN event_registrations reg ON reg.event_id=e.id WHERE NOT e.cancelled AND e.reminder_hours IS NOT NULL AND e.reminder_hours<>24
   UNION ALL SELECT e.id||':registration',e.title||' registration deadline',e.registration_deadline,p.id,'events','/portal/events',24 FROM portal_events e JOIN profiles p ON public.portal_active(p.id) AND (e.course_id IS NULL OR public.portal_course_member(p.id,e.course_id)) WHERE NOT e.cancelled AND NOT EXISTS(SELECT 1 FROM event_registrations er WHERE er.event_id=e.id AND er.user_id=p.id)
   UNION ALL SELECT a.id::text,a.title,a.due_date,e.student_id,'assignments','/portal/courses?section=assignments',24 FROM assignments a JOIN course_enrollments e ON e.course_id=a.course_id WHERE a.status='published' AND NOT EXISTS(SELECT 1 FROM submissions s WHERE s.assignment_id=a.id AND s.student_id=e.student_id)
   UNION ALL SELECT a.id::text,a.title,a.due_at,p.id,'assignments','/portal/admissions',24 FROM admissions_assignments a JOIN profiles p ON public.can_view_admissions_assignment(p.id,a.id) WHERE a.status='published' AND NOT public.can_manage_admissions_assignments(p.id) AND NOT EXISTS(SELECT 1 FROM admissions_assignment_submissions s WHERE s.assignment_id=a.id AND s.user_id=p.id AND s.status<>'draft')
   UNION ALL SELECT s.id::text,'Cohort interview',s.starts_at,u,'cohorts','/portal/cohorts',24 FROM interview_bookings b JOIN interview_slots s ON s.id=b.slot_id JOIN cohort_applications a ON a.id=b.application_id CROSS JOIN LATERAL unnest(ARRAY[a.user_id,s.mentor_id,s.leader_id]) u
   UNION ALL SELECT m.id::text,m.title,m.starts_at,p.id,'events','/portal/calendar',24 FROM meetings m JOIN profiles p ON public.portal_active(p.id) AND (m.visibility='all_members' OR (m.visibility='leadership' AND public.portal_officer(p.id)) OR (m.visibility='mentors' AND public.has_role(p.id,'mentor')) OR EXISTS(SELECT 1 FROM meeting_attendees a WHERE a.meeting_id=m.id AND a.user_id=p.id AND a.rsvp IN ('yes','pending','maybe'))) WHERE NOT EXISTS(SELECT 1 FROM meeting_attendees a WHERE a.meeting_id=m.id AND a.user_id=p.id AND a.rsvp='no')
   UNION ALL SELECT t.id::text,t.title,(t.due_date+time '23:59') AT TIME ZONE coalesce((SELECT name FROM pg_timezone_names WHERE name=coalesce(p.time_zone,app.time_zone) LIMIT 1),'UTC'),t.assignee_id,'assignments','/portal',24 FROM tasks t JOIN profiles p ON p.id=t.assignee_id LEFT JOIN applications app ON app.user_id=t.assignee_id WHERE t.status<>'completed'
   UNION ALL SELECT p.id::text,p.title,p.starts_at,p.user_id,'events','/portal/calendar',24 FROM personal_appointments p
   UNION ALL SELECT p.id::text,p.title,p.starts_at,p.user_id,'events','/portal/calendar',p.reminder_hours FROM personal_appointments p WHERE p.reminder_hours IS NOT NULL AND p.reminder_hours<>24
 LOOP
   IF r.due>now() AND r.due<=now()+make_interval(hours=>r.hours) AND (public.portal_active(r.user_id) OR (r.link='/portal/admissions' AND EXISTS(SELECT 1 FROM profiles WHERE id=r.user_id AND status='active'))) THEN
     PERFORM portal_notify(r.user_id,r.category,'Upcoming: '||r.title,'A scheduled event or deadline is approaching. Open the portal for details.',r.link,'reminder:'||r.category||':'||r.item||':'||r.user_id||':'||r.due||':'||r.hours);
   END IF;
 END LOOP;
END $$;
COMMIT;
