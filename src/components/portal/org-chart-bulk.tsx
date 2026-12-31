import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { OrgChartMemberDetails } from "@/components/portal/org-chart-member";
import { useOrgChartMemberSearch } from "@/hooks/use-org-chart-member-search";
import { supabase } from "@/integrations/supabase/client";
import type { OrgChartMember, OrgChartNode } from "@/lib/portal/org-chart";

export function OrgChartBulk({
  cohort,
  mentor,
  assignedIds,
  queryKey,
  onClose,
}: {
  cohort: OrgChartNode;
  mentor: OrgChartNode;
  assignedIds: ReadonlySet<string>;
  queryKey: readonly unknown[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [selected, setSelected] = useState<Record<string, OrgChartMember>>({});
  const [emailStatus, setEmailStatus] = useState("");
  const { members, searching, failed } = useOrgChartMemberSearch(
    queryKey,
    "student",
    cohort.division_id,
    search,
    true,
  );
  const visible = members.filter(({ id }) => !assignedIds.has(id));
  const selections = Object.values(selected).filter(({ id }) => !assignedIds.has(id));
  const allVisibleSelected = visible.length > 0 && visible.every(({ id }) => Boolean(selected[id]));

  function updateSelection(rows: OrgChartMember[], checked: boolean) {
    setSelected((current) => {
      const next = { ...current };
      for (const member of rows) {
        if (checked) next[member.id] = member;
        else delete next[member.id];
      }
      return next;
    });
  }

  const lookup = useMutation({
    mutationFn: async (emails: string[]) => {
      const { data, error } = await supabase.rpc("search_org_chart_members", {
        _kind: "student",
        _division: cohort.division_id,
        _emails: emails,
      });
      if (error) throw error;
      return { emails, members: data };
    },
    onSuccess: ({ emails, members: matches }) => {
      const found = new Set(matches.map(({ matched_email }) => matched_email));
      const unmatched = emails.filter((email) => !found.has(email));
      updateSelection(
        matches.filter(({ id }) => !assignedIds.has(id)),
        true,
      );
      setEmailInput(unmatched.join("\n"));
      const alreadyAssigned = matches.filter(({ id }) => assignedIds.has(id)).length;
      setEmailStatus(
        `${matches.length} matched, ${alreadyAssigned} already in this cohort, ${unmatched.length} unmatched.`,
      );
    },
  });

  function matchEmails() {
    lookup.reset();
    const emails = [
      ...new Set(
        emailInput
          .trim()
          .toLowerCase()
          .split(/[\s,;]+/)
          .filter(Boolean),
      ),
    ];
    if (
      !emails.length ||
      emails.length > 100 ||
      emails.some((email) => !/^[^@\s]+@[^@\s]+$/.test(email))
    ) {
      setEmailStatus(
        "Enter 1 to 100 valid email addresses separated by spaces, commas, or new lines.",
      );
      return;
    }
    setEmailStatus("");
    lookup.mutate(emails);
  }

  const assign = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("assign_org_chart_students", {
        _cohort: cohort.id,
        _members: selections.map(({ id }) => id),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async (count) => {
      await qc.invalidateQueries({ queryKey, exact: true });
      toast.success(
        count
          ? `Assigned ${count} ${count === 1 ? "student" : "students"} to ${cohort.title}`
          : "Members are already in this cohort",
      );
      onClose();
    },
  });
  const busy = lookup.isPending || assign.isPending;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto overscroll-contain rounded-xl p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Assign students</DialogTitle>
          <DialogDescription>
            {cohort.title} cohort · {mentor.member_name ?? mentor.title}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="cohort-member-search">Search registered members</Label>
          <Input
            id="cohort-member-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name, username, or exact email"
            maxLength={120}
            autoComplete="off"
          />
          <p role="status" className="text-xs text-muted-foreground">
            {failed
              ? "Member search failed. Try another search."
              : searching
                ? "Searching…"
                : visible.length
                  ? "Showing up to 50 matches. Refine your search to find more."
                  : "No matches available to add."}
          </p>
          {!!visible.length && (
            <div className="rounded-md border">
              <label className="flex cursor-pointer items-center gap-3 border-b px-3 py-2 text-sm font-medium">
                <Checkbox
                  checked={allVisibleSelected}
                  disabled={busy}
                  onCheckedChange={(checked) => updateSelection(visible, checked === true)}
                />
                Select all visible
              </label>
              <ul
                aria-label="Matching registered members"
                className="max-h-48 divide-y overflow-auto"
              >
                {visible.map((member) => (
                  <li key={member.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted">
                      <Checkbox
                        checked={Boolean(selected[member.id])}
                        disabled={busy}
                        onCheckedChange={(checked) => updateSelection([member], checked === true)}
                      />
                      <OrgChartMemberDetails member={member} />
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="cohort-emails">Paste email addresses</Label>
          <Textarea
            id="cohort-emails"
            value={emailInput}
            onChange={(event) => setEmailInput(event.target.value)}
            rows={2}
            maxLength={32000}
            disabled={busy}
            placeholder="Enter up to 100 email addresses at a time"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || !emailInput.trim()}
            onClick={matchEmails}
          >
            {lookup.isPending ? "Matching…" : "Match emails"}
          </Button>
          <p role="status" className="text-xs text-muted-foreground">
            {lookup.isError ? "Email lookup failed. Try again." : emailStatus}
          </p>
        </div>
        {!!selections.length && (
          <details className="rounded-md border px-3 py-2 text-sm">
            <summary className="cursor-pointer font-medium">{selections.length} selected</summary>
            <ul className="mt-2 max-h-36 space-y-2 overflow-y-auto">
              {selections.map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-2">
                  <OrgChartMemberDetails member={member} />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => updateSelection([member], false)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}
        {selections.length > 500 && (
          <p role="alert" className="text-sm text-destructive">
            Select at most 500 students per assignment.
          </p>
        )}
        {assign.isError && (
          <p role="alert" className="text-sm text-destructive">
            Could not assign students. Check that each account is active and any existing cohort
            assignment is within your scope.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Existing cohort assignments within your scope move to this cohort.
        </p>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy || !selections.length || selections.length > 500}
            onClick={() => assign.mutate()}
          >
            {assign.isPending
              ? "Assigning…"
              : `Assign ${selections.length} ${selections.length === 1 ? "student" : "students"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
