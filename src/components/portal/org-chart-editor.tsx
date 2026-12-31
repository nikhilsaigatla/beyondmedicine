import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import type { PostgrestError } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { OrgChartAvatar, OrgChartMemberDetails } from "@/components/portal/org-chart-member";
import { useOrgChartMemberSearch } from "@/hooks/use-org-chart-member-search";
import { supabase } from "@/integrations/supabase/client";
import {
  getOrgChartPermissions,
  orgChartMemberName,
  PUBLIC_LEADERSHIP_KEY,
  type OrgChartNode,
  type OrgChartKind,
} from "@/lib/portal/org-chart";

export type OrgChartDraft =
  | { kind: OrgChartKind; entry: OrgChartNode; parent?: never; remove?: boolean }
  | {
      kind: Exclude<OrgChartKind, "president">;
      parent: OrgChartNode;
      entry?: never;
      remove?: never;
    };

const titles: Partial<Record<OrgChartKind, string>> = {
  mentor: "Mentor",
  student: "General Researcher / Student",
};
const standardDivisions = {
  administration: { title: "Administration", leadTitle: "Vice Chair of Administration" },
  "public-relations": {
    title: "Public Relations / PR",
    leadTitle: "Vice Chair of Public Relations (PR)",
  },
  mentorship: { title: "Mentorship", leadTitle: "Vice Chair of Mentorship" },
};
const reportsTo: Partial<Record<OrgChartKind, OrgChartKind>> = {
  chair: "division",
  mentor: "division",
  cohort: "mentor",
  student: "cohort",
};
const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring";

export function OrgChartEditor({
  draft,
  entries,
  permissions,
  queryKey,
  onClose,
}: {
  draft: OrgChartDraft;
  entries: OrgChartNode[];
  permissions: ReturnType<typeof getOrgChartPermissions>;
  queryKey: readonly unknown[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { entry } = draft;
  const [kind, setKind] = useState(draft.kind);
  const [parentId, setParentId] = useState(entry?.parent_id ?? draft.parent?.id ?? "");
  const [restoredDivision, setRestoredDivision] = useState("");
  const [title, setTitle] = useState(entry?.title ?? titles[kind] ?? "");
  const [leadTitle, setLeadTitle] = useState(entry?.lead_title ?? "");
  const [description, setDescription] = useState(entry?.description ?? "");
  const [memberName, setMemberName] = useState(entry?.member_name ?? "");
  const [memberId, setMemberId] = useState(entry?.member_id ?? "");
  const [avatar, setAvatar] = useState(entry?.avatar_url);
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState(String(entry?.sort_order ?? ""));
  const [confirmRemove, setConfirmRemove] = useState(Boolean(draft.remove));

  const parent = entries.find(({ id }) => id === parentId);
  const hasReports = !!entry && entries.some(({ parent_id }) => parent_id === entry.id);
  const parentOptions = entries.filter(
    (candidate) =>
      candidate.kind === reportsTo[kind] && permissions.canManageRoster(candidate.division_id),
  );
  const availableDivisions = Object.entries(standardDivisions).filter(
    ([id]) => !entries.some((node) => node.id === id),
  );
  const canRemove = !!entry && kind !== "president";
  const needsParent = Boolean(reportsTo[kind]);
  const { members, searching, failed } = useOrgChartMemberSearch(
    queryKey,
    kind,
    parent?.division_id ?? entry?.division_id ?? "",
    search,
    kind !== "cohort" && !confirmRemove,
  );

  const write = useMutation<string, PostgrestError, "save" | "remove">({
    mutationFn: async (action) => {
      if (action === "remove" && entry) {
        const { error } = await supabase
          .from("org_chart_entries")
          .delete()
          .eq("id", entry.id)
          .select("id")
          .single();
        if (error) throw error;
        return `Removed ${entry.lead_title ?? entry.title}`;
      }

      const siblings = entries.filter((item) => item.parent_id === parentId);
      const id = entry?.id ?? (restoredDivision || crypto.randomUUID());
      const changes = {
        parent_id: parent?.id ?? null,
        division_id: kind === "division" || kind === "president" ? id : parent!.division_id,
        title: title.trim(),
        lead_title: kind === "division" ? leadTitle.trim() : null,
        description: description.trim() || null,
        member_name: kind === "cohort" ? null : memberName.slice(0, 120) || null,
        member_id: kind === "cohort" ? null : memberId || null,
        sort_order: sortOrder
          ? Number(sortOrder)
          : Math.min(2147483647, Math.max(0, ...siblings.map((item) => item.sort_order)) + 10),
      };
      if (entry && hasReports && parent && entry.division_id !== changes.division_id) {
        const { error } = await supabase.rpc("move_org_chart_branch", {
          _id: entry.id,
          _parent: parent.id,
          _title: changes.title,
          _description: changes.description,
          _member_id: changes.member_id,
          _member_name: changes.member_name,
          _sort_order: changes.sort_order,
        });
        if (error) throw error;
      } else {
        const operation = entry
          ? supabase.from("org_chart_entries").update(changes).eq("id", entry.id)
          : supabase.from("org_chart_entries").insert({ ...changes, id, kind });
        const { error } = await operation.select("id").single();
        if (error) throw error;
      }

      const role = changes.lead_title ?? changes.title;
      if (changes.member_id && changes.member_id !== entry?.member_id && changes.member_name) {
        return `Assigned ${changes.member_name} to ${role}`;
      }
      if (!changes.member_id && !changes.member_name && (entry?.member_id || entry?.member_name)) {
        return `Marked ${role} as vacant`;
      }
      if (entry && parent && changes.parent_id !== entry.parent_id) {
        return `Moved ${changes.member_name ?? role} under ${reportingLabel(parent)}`;
      }
      return entry ? `Updated ${role}` : `Added ${role}`;
    },
    onSuccess: async (message) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKey.slice(0, 1) }),
        qc.invalidateQueries({ queryKey: PUBLIC_LEADERSHIP_KEY }),
      ]);
      toast.success(message);
      onClose();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || (kind === "division" && !leadTitle.trim()) || (needsParent && !parent))
      return;
    write.mutate("save");
  }

  function reportingLabel(candidate: OrgChartNode) {
    if (candidate.kind === "division") return candidate.title;
    if (candidate.kind !== "cohort") return candidate.member_name || candidate.title;
    const mentor = entries.find(({ id }) => id === candidate.parent_id);
    return `${candidate.title} · ${mentor?.member_name ?? mentor?.title ?? "Mentor"}`;
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto overscroll-contain rounded-lg p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>
            {confirmRemove
              ? "Remove roster entry?"
              : entry
                ? `Edit ${entry.lead_title ?? entry.title}`
                : `Add ${kind === "chair" ? "role" : kind}`}
          </DialogTitle>
          <DialogDescription>
            {confirmRemove
              ? entry?.member_name
                ? `Remove ${entry.lead_title ?? entry.title} and clear the assignment for ${entry.member_name}?`
                : `Remove ${entry?.title} from the roster?`
              : "Manage the position, assignment, and reporting line."}
          </DialogDescription>
        </DialogHeader>
        {confirmRemove ? (
          <DialogFooter>
            <Button
              variant="outline"
              disabled={write.isPending}
              onClick={() => {
                write.reset();
                setConfirmRemove(false);
              }}
            >
              Back
            </Button>
            <Button
              variant="destructive"
              disabled={write.isPending}
              onClick={() => write.mutate("remove")}
            >
              {write.isPending ? "Removing…" : "Remove entry"}
            </Button>
          </DialogFooter>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            {!entry && kind === "division" && availableDivisions.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="chart-division-type">Division</Label>
                <select
                  id="chart-division-type"
                  className={selectClass}
                  value={restoredDivision}
                  onChange={(event) => {
                    const id = event.target.value;
                    const division = availableDivisions.find(([value]) => value === id)?.[1];
                    setRestoredDivision(id);
                    setTitle(division?.title ?? "");
                    setLeadTitle(division?.leadTitle ?? "");
                  }}
                >
                  <option value="">New division</option>
                  {availableDivisions.map(([id, division]) => (
                    <option key={id} value={id}>
                      Restore {division.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {!entry && draft.parent?.kind === "division" && (
              <div className="space-y-2">
                <Label htmlFor="chart-role-type">Role type</Label>
                <select
                  id="chart-role-type"
                  className={selectClass}
                  value={kind}
                  onChange={(event) => {
                    const next = event.target.value === "mentor" ? "mentor" : "chair";
                    if (!title || title === titles[kind]) setTitle(titles[next] ?? "");
                    setKind(next);
                  }}
                >
                  <option value="chair">Division role</option>
                  <option value="mentor">Mentor</option>
                </select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="chart-title">
                {kind === "division"
                  ? "Division name"
                  : kind === "cohort"
                    ? "Cohort name"
                    : "Position title"}
              </Label>
              <Input
                id="chart-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={120}
              />
            </div>
            {kind === "division" && (
              <div className="space-y-2">
                <Label htmlFor="chart-lead-title">Division lead title</Label>
                <Input
                  id="chart-lead-title"
                  value={leadTitle}
                  onChange={(event) => setLeadTitle(event.target.value)}
                  required
                  maxLength={120}
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="chart-description">Description</Label>
              <Textarea
                id="chart-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={2000}
              />
              {kind !== "cohort" && kind !== "student" && (
                <p className="text-xs text-muted-foreground">
                  The public leadership page displays this description.
                </p>
              )}
            </div>
            {kind !== "cohort" && (
              <div className="space-y-3 rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
                    {memberName && <OrgChartAvatar name={memberName} photo={avatar} />}
                    <span className="wrap-break-word">{memberName || "Vacant / Available"}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!memberId && !memberName}
                    onClick={() => {
                      setMemberId("");
                      setMemberName("");
                      setAvatar(null);
                    }}
                  >
                    Mark vacant
                  </Button>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="chart-member-search">Search registered members</Label>
                  <Input
                    id="chart-member-search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    maxLength={120}
                    placeholder="Name, username, or exact email"
                    autoComplete="off"
                  />
                  <p role="status" className="text-xs text-muted-foreground">
                    {failed
                      ? "Member search failed. Try another search."
                      : searching
                        ? "Searching…"
                        : members.length
                          ? "Select a member to assign this role."
                          : "No matching members."}
                  </p>
                  {!!members.length && (
                    <ul
                      aria-label="Matching registered members"
                      className="max-h-40 overflow-y-auto rounded-md border"
                    >
                      {members.map((member) => (
                        <li key={member.id}>
                          <button
                            type="button"
                            aria-pressed={member.id === memberId}
                            className="w-full px-3 py-2 text-start text-sm hover:bg-muted aria-pressed:bg-primary/10"
                            onClick={() => {
                              setMemberId(member.id);
                              setMemberName(orgChartMemberName(member));
                              setAvatar(member.avatar_url);
                            }}
                          >
                            <OrgChartMemberDetails member={member} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
            {needsParent && (
              <div className="space-y-2">
                <Label htmlFor="chart-parent">
                  {kind === "student" ? "Assigned cohort & mentor" : "Reports to"}
                </Label>
                <select
                  id="chart-parent"
                  className={selectClass}
                  value={parentId}
                  required
                  onChange={(event) => {
                    setParentId(event.target.value);
                    setSortOrder("");
                  }}
                >
                  {parentOptions.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {reportingLabel(candidate)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {kind !== "president" && (
              <div className="space-y-2">
                <Label htmlFor="chart-order">Display order</Label>
                <Input
                  id="chart-order"
                  type="number"
                  min={0}
                  max={2147483647}
                  step={1}
                  value={sortOrder}
                  placeholder="End of roster"
                  onChange={(event) => setSortOrder(event.target.value)}
                />
              </div>
            )}
            {kind === "mentor" && !entry && (
              <p className="text-sm text-muted-foreground">
                Beginner, Intermediate, and Advanced cohorts are created with this mentor.
              </p>
            )}
            {canRemove && hasReports && (
              <p className="text-sm text-muted-foreground">
                Reassign or remove the entries reporting here before removing this entry.
              </p>
            )}
            <DialogFooter>
              {canRemove && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive sm:me-auto"
                  disabled={hasReports || write.isPending}
                  onClick={() => {
                    write.reset();
                    setConfirmRemove(true);
                  }}
                >
                  Remove
                </Button>
              )}
              <Button type="button" variant="outline" disabled={write.isPending} onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={write.isPending}>
                {write.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        )}
        {write.isError && (
          <p role="alert" className="text-sm text-destructive">
            {write.error.code === "23503"
              ? "The reporting line has changed or this entry still has direct reports."
              : write.error.code === "42501" || write.error.code === "PGRST116"
                ? "You no longer have permission to change this entry, or it has been removed."
                : write.error.code === "23505" && kind === "student"
                  ? "This member already has a cohort assignment. Move their existing entry or use Bulk assign students."
                  : "The change could not be saved. Please try again."}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
