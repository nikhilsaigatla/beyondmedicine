import type { AppRole, PositionTitle } from "@/lib/portal/labels";
import type { RolePreview } from "@/lib/portal/role-preview";

export const PRESIDENT_ID = "founding-president";
export const DIVISION_LEADS = {
  administration: "vc_administration",
  "public-relations": "vc_public_relations",
  mentorship: "vc_mentorship",
} as const satisfies Record<string, PositionTitle>;

export const COHORT_LEVELS = ["Beginner", "Intermediate", "Advanced"];
export const ORG_CHART_DEPTHS = [
  "Founding President",
  "Executive Divisions",
  "Division Rosters",
  "Cohorts",
  "Students",
] as const;

export type OrgChartKind = "president" | "division" | "chair" | "mentor" | "cohort" | "student";
export const ORG_CHART_ENTRY_DEPTH: Record<OrgChartKind, number> = {
  president: 0,
  division: 1,
  chair: 2,
  mentor: 2,
  cohort: 3,
  student: 4,
};
export type OrgChartEntry = {
  id: string;
  kind: OrgChartKind;
  division_id: string;
  parent_id: string | null;
  title: string;
  lead_title: string | null;
  member_name: string | null;
  member_id: string | null;
  sort_order: number;
  description: string | null;
};

export type OrgChartNode = OrgChartEntry & { avatar_url?: string | null };
export type PublicLeadershipRole = Omit<OrgChartEntry, "parent_id" | "member_id"> & {
  avatar_url: string | null;
  member_bio: string | null;
};
export type OrgChartMember = {
  id: string;
  full_name: string | null;
  username: string;
  avatar_url: string | null;
  matched_email: string | null;
};
export const PUBLIC_LEADERSHIP_KEY = ["public-leadership-roles"] as const;
export const ORG_CHART_KEY = ["org-chart-hierarchy"] as const;

export function orgChartMemberName(member: OrgChartMember) {
  return member.full_name?.trim() || member.username;
}

export function getOrgChartView<T extends OrgChartEntry>(
  entries: ReadonlyMap<string, T>,
  id: string | null,
  overviewDepth: number,
) {
  const trail: T[] = [];
  let entry = id ? entries.get(id) : undefined;
  while (entry?.parent_id) {
    trail.unshift(entry);
    entry = entries.get(entry.parent_id);
  }
  const focused = trail.at(-1);
  const depth = focused ? ORG_CHART_ENTRY_DEPTH[focused.kind] + 1 : overviewDepth;
  return { trail, focused, depth };
}

export function getOrgChartSearchFocus(entry: OrgChartEntry) {
  switch (entry.kind) {
    case "division":
    case "mentor":
    case "cohort":
      return entry.id;
    default:
      return entry.parent_id;
  }
}

function normalizeSearch(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function searchOrgChart<T extends OrgChartEntry>(entries: readonly T[], query: string) {
  const term = normalizeSearch(query);
  if (!term) return [];
  const words = term.split(/\s+/);
  return entries
    .flatMap((entry) => {
      const fields = [entry.member_name, entry.title, entry.lead_title].map((field) =>
        normalizeSearch(field ?? ""),
      );
      if (!words.every((word) => fields.some((field) => field.includes(word)))) return [];
      const rank = fields.includes(term)
        ? 0
        : fields.some((field) => field.startsWith(term))
          ? 1
          : 2;
      return [{ entry, rank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ entry }) => entry);
}

export function getOrgChartAccess(
  roles: AppRole[],
  positions: PositionTitle[],
  localPreview?: RolePreview,
) {
  if (
    roles.some((role) => role === "super_admin" || role === "executive") ||
    positions.some((position) =>
      ["founding_president", "deputy_chair_president", ...Object.values(DIVISION_LEADS)].includes(
        position,
      ),
    )
  )
    return "live";
  if (localPreview === "admin" || localPreview === "executive") return "preview";
  return "restricted";
}

export function getOrgChartPermissions(roles: AppRole[], positions: PositionTitle[]) {
  const manageAll = roles.includes("super_admin") || positions.includes("founding_president");
  const divisions = new Set(
    Object.entries(DIVISION_LEADS)
      .filter(([, position]) => positions.includes(position))
      .map(([division]) => division),
  );
  return {
    manageAll,
    canManageRoster: (division: string) => manageAll || divisions.has(division),
    canEdit: (entry: OrgChartEntry) =>
      manageAll ||
      (entry.kind !== "division" && entry.kind !== "president" && divisions.has(entry.division_id)),
  };
}
