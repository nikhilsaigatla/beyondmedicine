BEGIN;

ALTER TABLE public.org_chart_entries
  ADD COLUMN description text CHECK (char_length(description) <= 2000);

-- Allow every person slot, including a mentor or student, to be vacant.
DO $$
DECLARE old_check text;
BEGIN
  SELECT conname INTO old_check
  FROM pg_constraint
  WHERE conrelid = 'public.org_chart_entries'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%mentor%student%member_name IS NOT NULL%';
  IF old_check IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.org_chart_entries DROP CONSTRAINT %I', old_check);
  END IF;
END;
$$;

GRANT UPDATE (description) ON public.org_chart_entries TO authenticated;

DROP POLICY "Leadership can remove entries within scope" ON public.org_chart_entries;
CREATE POLICY "Leadership can remove entries within scope" ON public.org_chart_entries
  FOR DELETE TO authenticated USING (kind <> 'president' AND public.can_edit_org_chart_entry(kind, division_id));

CREATE FUNCTION public.move_org_chart_branch(
  _id text, _parent text, _title text, _description text, _member_id uuid,
  _member_name text, _sort_order integer
)
RETURNS text LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  destination text;
  moved text;
BEGIN
  SELECT p.division_id INTO destination FROM public.org_chart_entries p WHERE p.id = _parent;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The destination no longer exists' USING ERRCODE = '23503';
  END IF;

  WITH RECURSIVE branch AS (
    SELECT e.id FROM public.org_chart_entries e
    WHERE e.id = _id AND e.kind IN ('mentor', 'cohort')
      AND public.can_edit_org_chart_entry(e.kind, e.division_id)
      AND public.can_edit_org_chart_entry(e.kind, destination)
    UNION ALL
    SELECT e.id FROM public.org_chart_entries e JOIN branch b ON e.parent_id = b.id
  ), updated AS (
    UPDATE public.org_chart_entries e
    SET division_id = destination,
      parent_id = CASE WHEN e.id = _id THEN _parent ELSE e.parent_id END,
      title = CASE WHEN e.id = _id THEN _title ELSE e.title END,
      description = CASE WHEN e.id = _id THEN _description ELSE e.description END,
      member_id = CASE WHEN e.id = _id THEN _member_id ELSE e.member_id END,
      member_name = CASE WHEN e.id = _id THEN _member_name ELSE e.member_name END,
      sort_order = CASE WHEN e.id = _id THEN _sort_order ELSE e.sort_order END
    FROM branch b WHERE e.id = b.id
    RETURNING e.id
  )
  SELECT id INTO moved FROM updated WHERE id = _id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The branch is outside your scope' USING ERRCODE = '42501';
  END IF;
  RETURN moved;
END;
$$;

CREATE FUNCTION public.portal_org_chart()
RETURNS TABLE (
  id text, kind text, division_id text, parent_id text, title text, lead_title text,
  member_name text, member_id uuid, sort_order integer, description text, avatar_url text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT e.id, e.kind, e.division_id, e.parent_id, e.title, e.lead_title,
    coalesce(nullif(btrim(p.full_name), ''), e.member_name, p.username),
    e.member_id, e.sort_order, e.description, p.avatar_url
  FROM public.org_chart_entries e
  LEFT JOIN public.profiles p ON p.id = e.member_id
  WHERE public.portal_active(auth.uid()) AND public.is_executive_or_above(auth.uid());
$$;

CREATE FUNCTION public.public_org_chart_leadership()
RETURNS TABLE (
  id text, kind text, division_id text, title text, lead_title text, member_name text,
  sort_order integer, description text, avatar_url text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT e.id, e.kind, e.division_id, e.title, e.lead_title,
    coalesce(nullif(btrim(p.full_name), ''), e.member_name, p.username),
    e.sort_order, e.description, p.avatar_url
  FROM public.org_chart_entries e
  LEFT JOIN public.profiles p ON p.id = e.member_id
  WHERE e.kind IN ('president', 'division', 'chair', 'mentor');
$$;

CREATE FUNCTION public.search_org_chart_members(
  _kind text, _division text, _query text DEFAULT '', _emails text[] DEFAULT '{}'
)
RETURNS TABLE (id uuid, full_name text, username text, avatar_url text, matched_email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, p.full_name, p.username, p.avatar_url,
    CASE WHEN lower(u.email) = ANY(_emails) THEN lower(u.email) END
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE _kind IN ('president', 'division', 'chair', 'mentor', 'student')
    AND public.can_edit_org_chart_entry(_kind, _division)
    AND CASE WHEN cardinality(_emails) > 0 THEN
      cardinality(_emails) <= 100 AND lower(u.email) = ANY(_emails)
    ELSE
      strpos(lower(p.full_name), lower(left(btrim(_query), 120))) > 0
      OR strpos(lower(p.username), lower(left(btrim(_query), 120))) > 0
      OR lower(u.email) = lower(btrim(_query))
      OR btrim(_query) = ''
    END
    AND public.portal_active(p.id)
  ORDER BY p.full_name NULLS LAST, p.username, p.id
  LIMIT CASE WHEN cardinality(_emails) > 0 THEN 100 ELSE 50 END;
$$;

CREATE FUNCTION public.assign_org_chart_students(_cohort text, _members uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  division text;
  added integer;
  moved integer;
  member uuid;
BEGIN
  IF coalesce(cardinality(_members), 0) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Select between 1 and 500 members';
  END IF;

  SELECT e.division_id INTO division
  FROM public.org_chart_entries e
  WHERE e.id = _cohort AND e.kind = 'cohort'
    AND public.can_edit_org_chart_entry('student', e.division_id)
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cohort unavailable or outside your division' USING ERRCODE = '42501';
  END IF;
  -- Use the same member locks as single-role assignment.
  FOR member IN SELECT DISTINCT id FROM unnest(_members) AS m(id) ORDER BY id LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(member::text, 611));
  END LOOP;
  IF EXISTS (
    SELECT 1 FROM unnest(_members) AS m(id)
    WHERE m.id IS NULL OR NOT public.portal_active(m.id)
  ) THEN
    RAISE EXCEPTION 'Every selection must be an active portal member';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.org_chart_entries e
    WHERE e.kind = 'student' AND e.member_id = ANY(_members)
      AND NOT public.can_edit_org_chart_entry('student', e.division_id)
  ) THEN
    RAISE EXCEPTION 'An existing assignment is outside your division' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.org_chart_entries e
    WHERE e.kind = 'student' AND e.member_id = ANY(_members)
    GROUP BY e.member_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Resolve existing duplicate cohort assignments before moving these students';
  END IF;

  UPDATE public.org_chart_entries e
  SET parent_id = _cohort, division_id = division
  WHERE e.kind = 'student' AND e.member_id = ANY(_members)
    AND e.parent_id <> _cohort;
  GET DIAGNOSTICS moved = ROW_COUNT;

  INSERT INTO public.org_chart_entries (kind, division_id, parent_id, title, member_id, member_name)
  SELECT 'student', division, _cohort, 'General Researcher / Student', p.id,
    left(coalesce(nullif(btrim(p.full_name), ''), p.username), 120)
  FROM public.profiles p
  WHERE p.id = ANY(_members)
    AND NOT EXISTS (
      SELECT 1 FROM public.org_chart_entries e
      WHERE e.parent_id = _cohort AND e.kind = 'student' AND e.member_id = p.id
    );
  GET DIAGNOSTICS added = ROW_COUNT;
  RETURN added + moved;
END;
$$;

CREATE FUNCTION public.guard_org_chart_student_assignment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.kind <> 'student' OR NEW.member_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.member_id IS NOT DISTINCT FROM OLD.member_id THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.member_id::text, 611));
  IF EXISTS (
    SELECT 1 FROM public.org_chart_entries e
    WHERE e.kind = 'student' AND e.member_id = NEW.member_id AND e.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'This member already has a cohort assignment. Move the existing assignment or use bulk assign.'
      USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER org_chart_student_assignment
  BEFORE INSERT OR UPDATE OF member_id ON public.org_chart_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_org_chart_student_assignment();

REVOKE ALL ON FUNCTION public.portal_org_chart(), public.public_org_chart_leadership(),
  public.search_org_chart_members(text, text, text, text[]), public.assign_org_chart_students(text, uuid[]),
  public.guard_org_chart_student_assignment(),
  public.move_org_chart_branch(text, text, text, text, uuid, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_org_chart(), public.search_org_chart_members(text, text, text, text[]),
  public.assign_org_chart_students(text, uuid[]),
  public.move_org_chart_branch(text, text, text, text, uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.public_org_chart_leadership() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
