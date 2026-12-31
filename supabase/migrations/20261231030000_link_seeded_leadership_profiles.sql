BEGIN;

-- Restore the founder on installations where the hierarchy was seeded vacant.
UPDATE public.org_chart_entries
SET member_name = 'Nikhil Sai Gatla'
WHERE id = 'founding-president' AND member_id IS NULL AND member_name IS NULL;

-- Import existing account links once. A role or legacy assignment must
-- corroborate the name so a profile with the same name alone cannot claim it.
WITH seeded_positions (id, position, name) AS (
  VALUES
    ('founding-president', 'founding_president', 'Nikhil Sai Gatla'),
    ('administration', 'vc_administration', 'Aadya Tekula'),
    ('public-relations', 'vc_public_relations', 'Aadhya Polkam'),
    ('mentorship', 'vc_mentorship', 'Sohni Pathan'),
    ('communications-chair', 'communications_chair', 'Akshaya Pulluru'),
    ('secretary-chair', 'secretary_chair', 'Yukta Bhutoria'),
    ('technology-chair', 'technology_chair', 'Xander Martinez'),
    ('applications-chair', 'applications_chair', 'Dhruv Inukonda'),
    ('treasury-chair', 'treasury_chair', 'Lasya Sri Vemprala'),
    ('social-media-chair-riley', 'social_media_chair', 'Riley Del Rosario'),
    ('social-media-chair-sanvi', 'social_media_chair', 'Sanvi Thodupunoori')
), unlinked AS (
  SELECT e.id, s.position, lower(btrim(s.name)) AS name
  FROM seeded_positions s
  JOIN public.org_chart_entries e ON e.id = s.id
  WHERE e.member_id IS NULL AND lower(btrim(e.member_name)) = lower(btrim(s.name))
), candidates AS (
  SELECT u.id, p.id AS member_id
  FROM unlinked u
  JOIN public.leadership_entries l ON lower(btrim(l.name)) = u.name
  JOIN public.profiles p ON p.id = l.assignee_id
  UNION
  SELECT u.id, p.id
  FROM unlinked u
  JOIN public.user_positions r ON r.position = u.position::public.position_title
  JOIN public.profiles p ON p.id = r.user_id AND lower(btrim(p.full_name)) = u.name
), verified AS (
  SELECT id, (array_agg(member_id))[1] AS member_id
  FROM candidates
  GROUP BY id
  HAVING count(*) = 1
)
UPDATE public.org_chart_entries e
SET member_id = v.member_id
FROM verified v
WHERE e.id = v.id;

COMMIT;
