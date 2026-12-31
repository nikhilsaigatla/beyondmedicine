import { COHORT_LEVELS, PRESIDENT_ID, type OrgChartEntry } from "@/lib/portal/org-chart";

// Local role preview uses fictional entries so it never needs access to the live roster.
const sample: Array<
  Pick<OrgChartEntry, "id" | "kind" | "division_id" | "parent_id" | "title"> &
    Partial<Pick<OrgChartEntry, "lead_title" | "member_name">>
> = [
  {
    id: PRESIDENT_ID,
    kind: "president",
    division_id: PRESIDENT_ID,
    parent_id: null,
    title: "Founding President",
  },
  {
    id: "administration",
    kind: "division",
    division_id: "administration",
    parent_id: PRESIDENT_ID,
    title: "Administration",
    lead_title: "Vice Chair of Administration",
    member_name: "Sample Vice Chair",
  },
  {
    id: "public-relations",
    kind: "division",
    division_id: "public-relations",
    parent_id: PRESIDENT_ID,
    title: "Public Relations / PR",
    lead_title: "Vice Chair of Public Relations (PR)",
    member_name: "Sample Vice Chair",
  },
  {
    id: "mentorship",
    kind: "division",
    division_id: "mentorship",
    parent_id: PRESIDENT_ID,
    title: "Mentorship",
    lead_title: "Vice Chair of Mentorship",
    member_name: "Sample Vice Chair",
  },
  {
    id: "preview-chair",
    kind: "chair",
    division_id: "administration",
    parent_id: "administration",
    title: "Communications Chair",
    member_name: "Sample Chair",
  },
  {
    id: "preview-outreach",
    kind: "chair",
    division_id: "public-relations",
    parent_id: "public-relations",
    title: "Outreach Chair",
  },
  {
    id: "preview-mentor",
    kind: "mentor",
    division_id: "mentorship",
    parent_id: "mentorship",
    title: "Mentor",
    member_name: "Sample Mentor",
  },
  ...COHORT_LEVELS.map((title) => ({
    id: `preview-${title.toLowerCase()}`,
    kind: "cohort" as const,
    division_id: "mentorship",
    parent_id: "preview-mentor",
    title,
  })),
  {
    id: "preview-student",
    kind: "student",
    division_id: "mentorship",
    parent_id: "preview-beginner",
    title: "General Researcher / Student",
    member_name: "Sample Student",
  },
];

export const ORG_CHART_PREVIEW: OrgChartEntry[] = sample.map((entry, index) => ({
  lead_title: null,
  member_name: null,
  member_id: null,
  description: null,
  sort_order: index * 10,
  ...entry,
}));
