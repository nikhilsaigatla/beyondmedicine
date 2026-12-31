BEGIN;

DROP FUNCTION public.public_org_chart_leadership();

CREATE FUNCTION public.public_org_chart_leadership()
RETURNS TABLE (
  id text, kind text, division_id text, title text, lead_title text, member_name text,
  sort_order integer, description text, avatar_url text, member_bio text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT e.id, e.kind, e.division_id, e.title, e.lead_title,
    coalesce(nullif(btrim(p.full_name), ''), e.member_name, p.username),
    e.sort_order, e.description, p.avatar_url, nullif(btrim(p.bio), '')
  FROM public.org_chart_entries e
  LEFT JOIN public.profiles p ON p.id = e.member_id
  WHERE e.kind IN ('president', 'division', 'chair', 'mentor');
$$;

REVOKE ALL ON FUNCTION public.public_org_chart_leadership() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_org_chart_leadership() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
