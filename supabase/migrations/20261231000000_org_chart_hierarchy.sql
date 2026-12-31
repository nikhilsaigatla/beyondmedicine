BEGIN;

CREATE TABLE public.org_chart_entries (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  kind text NOT NULL CHECK (kind IN ('president', 'division', 'chair', 'mentor', 'cohort', 'student')),
  division_id text NOT NULL,
  parent_id text,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  lead_title text CHECK (char_length(btrim(lead_title)) BETWEEN 1 AND 120),
  member_name text CHECK (char_length(btrim(member_name)) BETWEEN 1 AND 120),
  member_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  parent_kind text GENERATED ALWAYS AS (CASE kind
    WHEN 'division' THEN 'president'
    WHEN 'chair' THEN 'division'
    WHEN 'mentor' THEN 'division'
    WHEN 'cohort' THEN 'mentor'
    WHEN 'student' THEN 'cohort'
  END) STORED,
  parent_division text GENERATED ALWAYS AS (
    CASE WHEN kind = 'division' THEN 'founding-president' ELSE division_id END
  ) STORED,
  UNIQUE (id, kind, division_id),
  FOREIGN KEY (parent_id, parent_kind, parent_division)
    REFERENCES public.org_chart_entries (id, kind, division_id),
  CHECK ((kind = 'president') = (id = 'founding-president')),
  CHECK ((kind = 'president') = (parent_id IS NULL)),
  CHECK ((kind IN ('president', 'division')) = (division_id = id)),
  CHECK ((kind = 'division') = (lead_title IS NOT NULL)),
  CHECK (kind <> 'cohort' OR (member_id IS NULL AND member_name IS NULL)),
  CHECK (kind NOT IN ('mentor', 'student') OR member_name IS NOT NULL)
);

CREATE INDEX org_chart_entries_parent_order ON public.org_chart_entries (parent_id, sort_order, id);
CREATE INDEX org_chart_entries_member ON public.org_chart_entries (member_id) WHERE member_id IS NOT NULL;

CREATE FUNCTION public.can_edit_org_chart_entry(_kind text, _division text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.portal_active(auth.uid()) AND (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_position(auth.uid(), 'founding_president')
    OR (_kind IN ('chair', 'mentor', 'cohort', 'student') AND CASE _division
      WHEN 'administration' THEN public.has_position(auth.uid(), 'vc_administration')
      WHEN 'public-relations' THEN public.has_position(auth.uid(), 'vc_public_relations')
      WHEN 'mentorship' THEN public.has_position(auth.uid(), 'vc_mentorship')
      ELSE false
    END)
  );
$$;

REVOKE ALL ON FUNCTION public.can_edit_org_chart_entry(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_edit_org_chart_entry(text, text) TO authenticated;

ALTER TABLE public.org_chart_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.org_chart_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.org_chart_entries TO authenticated;
GRANT UPDATE (division_id, parent_id, title, lead_title, member_name, member_id, sort_order)
  ON public.org_chart_entries TO authenticated;
GRANT ALL ON public.org_chart_entries TO service_role;

CREATE POLICY "Leadership can view the hierarchy" ON public.org_chart_entries
  FOR SELECT TO authenticated USING (
    public.portal_active(auth.uid()) AND public.is_executive_or_above(auth.uid())
  );
CREATE POLICY "Leadership can add entries within scope" ON public.org_chart_entries
  FOR INSERT TO authenticated WITH CHECK (public.can_edit_org_chart_entry(kind, division_id));
CREATE POLICY "Leadership can edit entries within scope" ON public.org_chart_entries
  FOR UPDATE TO authenticated USING (public.can_edit_org_chart_entry(kind, division_id))
  WITH CHECK (public.can_edit_org_chart_entry(kind, division_id));
CREATE POLICY "Leadership can remove entries within scope" ON public.org_chart_entries
  FOR DELETE TO authenticated USING (
    public.can_edit_org_chart_entry(kind, division_id)
    AND kind <> 'president'
    AND id NOT IN ('administration', 'public-relations', 'mentorship')
  );

CREATE FUNCTION public.org_chart_add_default_cohorts()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  INSERT INTO public.org_chart_entries (kind, division_id, parent_id, title, sort_order)
  VALUES ('cohort', NEW.division_id, NEW.id, 'Beginner', 10),
         ('cohort', NEW.division_id, NEW.id, 'Intermediate', 20),
         ('cohort', NEW.division_id, NEW.id, 'Advanced', 30);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.org_chart_add_default_cohorts() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER org_chart_default_cohorts AFTER INSERT ON public.org_chart_entries
  FOR EACH ROW WHEN (NEW.kind = 'mentor') EXECUTE FUNCTION public.org_chart_add_default_cohorts();

INSERT INTO public.org_chart_entries (id, kind, division_id, parent_id, title, lead_title, member_name, sort_order)
VALUES
  ('founding-president', 'president', 'founding-president', NULL, 'Founding President', NULL, NULL, 0),
  ('administration', 'division', 'administration', 'founding-president', 'Administration', 'Vice Chair of Administration', 'Aadya Tekula', 10),
  ('public-relations', 'division', 'public-relations', 'founding-president', 'Public Relations / PR', 'Vice Chair of Public Relations (PR)', 'Aadhya Polkam', 20),
  ('mentorship', 'division', 'mentorship', 'founding-president', 'Mentorship', 'Vice Chair of Mentorship', 'Sohni Pathan', 30),
  ('communications-chair', 'chair', 'administration', 'administration', 'Communications Chair', NULL, 'Akshaya Pulluru', 10),
  ('secretary-chair', 'chair', 'administration', 'administration', 'Secretary Chair', NULL, 'Yukta Bhutoria', 20),
  ('technology-chair', 'chair', 'administration', 'administration', 'Technology Chair', NULL, 'Xander Martinez', 30),
  ('applications-chair', 'chair', 'administration', 'administration', 'Applications Chair', NULL, 'Dhruv Inukonda', 40),
  ('treasury-chair', 'chair', 'administration', 'administration', 'Treasury Chair', NULL, 'Lasya Sri Vemprala', 50),
  ('outreach-chair', 'chair', 'public-relations', 'public-relations', 'Outreach Chair', NULL, NULL, 10),
  ('social-media-chair-riley', 'chair', 'public-relations', 'public-relations', 'Social Media Co-Chair', NULL, 'Riley Del Rosario', 20),
  ('social-media-chair-sanvi', 'chair', 'public-relations', 'public-relations', 'Social Media Co-Chair', NULL, 'Sanvi Thodupunoori', 30);

NOTIFY pgrst, 'reload schema';
COMMIT;
