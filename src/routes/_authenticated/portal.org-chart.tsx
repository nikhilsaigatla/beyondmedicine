import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { OrgChartBulk } from "@/components/portal/org-chart-bulk";
import { OrgChartEditor, type OrgChartDraft } from "@/components/portal/org-chart-editor";
import { OrgChartTree } from "@/components/portal/org-chart-tree";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";
import { isLocalAdminMode } from "@/lib/local-admin";
import {
  getOrgChartAccess,
  getOrgChartPermissions,
  ORG_CHART_KEY,
  PRESIDENT_ID,
  type OrgChartNode,
} from "@/lib/portal/org-chart";
import { ORG_CHART_PREVIEW } from "@/lib/portal/org-chart-preview";

export const Route = createFileRoute("/_authenticated/portal/org-chart")({
  head: () => ({ meta: [{ title: "Leadership hierarchy & roster | Beyond Medicine" }] }),
  component: OrgChartPage,
});

function OrgChartPage() {
  const { data: me, isError: accountError } = useCurrentUser();
  const [draft, setDraft] = useState<OrgChartDraft | null>(null);
  const [bulkId, setBulkId] = useState<string | null>(null);
  const assignedRoles = me?.assignedRoles ?? [];
  const access = getOrgChartAccess(
    assignedRoles,
    me?.positions ?? [],
    isLocalAdminMode() ? me?.rolePreview : undefined,
  );
  const queryKey = [...ORG_CHART_KEY, me?.user.id];
  const {
    data: liveEntries,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey,
    enabled: access === "live",
    queryFn: async ({ signal }) => {
      const rows: OrgChartNode[] = [];
      // PostgREST caps each response. Fetch every level before rendering the tree.
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase
          .rpc("portal_org_chart")
          .order("id")
          .range(offset, offset + pageSize - 1)
          .abortSignal(signal);
        if (error) throw error;
        rows.push(...data);
        if (data.length < pageSize) break;
      }
      return rows.sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title));
    },
  });
  const viewingAsAnotherRole = assignedRoles.includes("super_admin") && me?.rolePreview !== "admin";
  const canUseAssignedPermissions = access === "live" && !viewingAsAnotherRole;
  const permissions = getOrgChartPermissions(
    canUseAssignedPermissions ? assignedRoles : [],
    canUseAssignedPermissions ? (me?.positions ?? []) : [],
  );
  const entries =
    access === "preview" ? ORG_CHART_PREVIEW : access === "live" ? liveEntries : undefined;
  const president = entries?.find(({ id }) => id === PRESIDENT_ID);
  const cohort = entries?.find(({ id, kind }) => id === bulkId && kind === "cohort");
  const mentor = cohort && entries?.find(({ id }) => id === cohort.parent_id);
  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-28 lg:pe-44 lg:pb-6">
      <header>
        <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Beyond Medicine
        </p>
        <h1 className="mt-2 font-display text-3xl text-ink sm:text-4xl">
          Leadership hierarchy &amp; roster
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Use View under to explore direct reports. Select a role to edit it if you have access.
        </p>
      </header>

      {!accountError && (!me || (access === "live" && isPending)) && (
        <p role="status" className="rounded-xl border bg-background p-5 text-sm">
          Loading leadership roster…
        </p>
      )}
      {accountError && (
        <p role="alert" className="rounded-xl border bg-background p-5 text-sm">
          Your portal account could not be loaded.
        </p>
      )}
      {me && access === "restricted" && (
        <p role="status" className="rounded-xl border bg-background p-5 text-sm">
          The live org chart is available to accounts with an executive role or leadership position.
        </p>
      )}
      {access === "preview" && (
        <p className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
          Read-only localhost preview with sample entries. Open the live roster with a portal
          account assigned an executive role or leadership position.
        </p>
      )}
      {access === "live" && !isPending && (isError || !president) && (
        <div role="alert" className="space-y-3 rounded-xl border bg-background p-5 text-sm">
          <p>
            {isError
              ? "The leadership roster could not be loaded."
              : "Supabase returned no roster for this account. Confirm that your portal account is active and approved."}
          </p>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {president && entries && (
        <OrgChartTree
          president={president}
          entries={entries}
          permissions={permissions}
          onEdit={setDraft}
          onBulkAssign={(entry) => setBulkId(entry.id)}
        />
      )}
      {cohort && mentor && entries && permissions.canEdit(cohort) && (
        <OrgChartBulk
          cohort={cohort}
          mentor={mentor}
          assignedIds={
            new Set(
              entries.flatMap((entry) =>
                entry.parent_id === cohort.id && entry.member_id ? [entry.member_id] : [],
              ),
            )
          }
          queryKey={queryKey}
          onClose={() => setBulkId(null)}
        />
      )}
      {draft &&
        entries &&
        (draft.entry
          ? permissions.canEdit(draft.entry)
          : permissions.canManageRoster(draft.parent.division_id)) && (
          <OrgChartEditor
            draft={draft}
            entries={entries}
            permissions={permissions}
            queryKey={queryKey}
            onClose={() => setDraft(null)}
          />
        )}
    </div>
  );
}
