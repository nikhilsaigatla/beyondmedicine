import {
  ArrowRight,
  UserPlus,
  Trash2,
  BookOpen,
  ChevronRight,
  Crown,
  GraduationCap,
  LockKeyhole,
  Megaphone,
  Pencil,
  Plus,
  Users,
  Workflow,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { OrgChartDepth } from "@/components/portal/org-chart-depth";
import type { OrgChartDraft } from "@/components/portal/org-chart-editor";
import { OrgChartAvatar } from "@/components/portal/org-chart-member";
import { OrgChartSearch } from "@/components/portal/org-chart-search";
import { Button } from "@/components/ui/button";
import {
  COHORT_LEVELS,
  getOrgChartPermissions,
  getOrgChartSearchFocus,
  getOrgChartView,
  ORG_CHART_ENTRY_DEPTH,
  type OrgChartNode,
} from "@/lib/portal/org-chart";
import { cn } from "@/lib/utils";

const divisionStyles = {
  administration: { icon: Workflow, color: "border-sky-300/40 bg-sky-500/10" },
  "public-relations": { icon: Megaphone, color: "border-amber-300/40 bg-amber-500/10" },
  mentorship: { icon: GraduationCap, color: "border-emerald-300/40 bg-emerald-500/10" },
};
const entryIcons = {
  president: Crown,
  division: Workflow,
  mentor: GraduationCap,
  chair: undefined,
  cohort: BookOpen,
  student: Users,
};
type TreeProps = {
  president: OrgChartNode;
  entries: OrgChartNode[];
  permissions: ReturnType<typeof getOrgChartPermissions>;
  onEdit: (draft: OrgChartDraft) => void;
  onBulkAssign: (cohort: OrgChartNode) => void;
};
const duration = 0.2;
const connectedList = "ms-1 space-y-2 border-s border-primary/20 ps-2 sm:ms-2 sm:ps-4";
const connectedItem =
  "relative before:absolute before:top-6 before:-start-2 before:w-2 before:border-t before:border-primary/20 sm:before:-start-4 sm:before:w-4";
const searchHighlight =
  "scroll-m-4 scroll-mb-28 ring-2 ring-primary ring-offset-2 ring-offset-background";

function nodeLabel(entry: OrgChartNode) {
  return entry.kind === "mentor" ? (entry.member_name ?? entry.title) : entry.title;
}

function DepthReveal({ visible, children }: { visible: boolean; children: ReactNode }) {
  const reducedMotion = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          key="children"
          initial={{ opacity: 0, height: 0, scale: reducedMotion ? 1 : 0.985 }}
          animate={{ opacity: 1, height: "auto", scale: 1 }}
          exit={{ opacity: 0, height: 0, scale: reducedMotion ? 1 : 0.985 }}
          transition={{ duration: reducedMotion ? 0 : duration }}
          className="origin-top overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FocusHeading({ entry, moveFocus }: { entry: OrgChartNode; moveFocus: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (moveFocus) heading.current?.focus();
  }, [moveFocus]);

  return (
    <h2
      ref={heading}
      tabIndex={-1}
      className="scroll-mt-24 font-display text-2xl text-ink outline-none sm:text-3xl"
    >
      {nodeLabel(entry)}
    </h2>
  );
}

function VacantBadge({ onPrimary = false }: { onPrimary?: boolean }) {
  return (
    <span
      className={cn(
        "mt-1 inline-flex rounded-full border border-dashed px-2 py-0.5 text-xs font-medium",
        onPrimary ? "border-current/60" : "border-muted-foreground/50 text-muted-foreground",
      )}
    >
      Vacant
    </span>
  );
}

function ReadOnlyBadge() {
  return (
    <span className="inline-flex w-fit items-center gap-1 rounded-full border bg-background/70 px-2 py-0.5 text-xs font-medium text-muted-foreground">
      <LockKeyhole aria-hidden className="size-3" /> Read-only
    </span>
  );
}

export function OrgChartTree({ president, entries, permissions, onEdit, onBulkAssign }: TreeProps) {
  const [overviewDepth, setOverviewDepth] = useState(2);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [located, setLocated] = useState<{ id: string } | null>(null);
  const reducedMotion = useReducedMotion();
  const { byId, byParent } = useMemo(() => {
    const byId = new Map<string, OrgChartNode>();
    const byParent = new Map<string, OrgChartNode[]>();
    for (const entry of entries) {
      byId.set(entry.id, entry);
      if (!entry.parent_id) continue;
      const siblings = byParent.get(entry.parent_id);
      if (siblings) siblings.push(entry);
      else byParent.set(entry.parent_id, [entry]);
    }
    return { byId, byParent };
  }, [entries]);

  const { trail, focused, depth: activeDepth } = getOrgChartView(byId, focusId, overviewDepth);
  const children = (entry: OrgChartNode) => byParent.get(entry.id) ?? [];
  const divisions = children(president);
  const balancedColumns = cn(
    divisions.length === 2 && "@min-[43rem]:grid-cols-2",
    divisions.length === 3 && "@min-[43rem]:grid-cols-3",
  );
  const revealMatch = useCallback(
    (element: HTMLElement | null) => {
      if (!element || !located) return;
      const frame = requestAnimationFrame(() => {
        element.focus({ preventScroll: true });
        element.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "center" });
      });
      return () => cancelAnimationFrame(frame);
    },
    [located, reducedMotion],
  );

  function focusBranch(id: string | null) {
    setLocated(null);
    setFocusId(id);
  }

  function locate(entry: OrgChartNode) {
    setLocated({ id: entry.id });
    setFocusId(getOrgChartSearchFocus(entry));
  }

  function selectDepth(depth: number) {
    setOverviewDepth(depth);
    focusBranch(null);
  }

  function editButton(entry: OrgChartNode) {
    if (!permissions.canEdit(entry)) return null;
    return (
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-8 shrink-0"
        aria-label={`Edit ${entry.title}${entry.member_name ? ` · ${entry.member_name}` : ""}`}
        onClick={() => onEdit({ kind: entry.kind, entry })}
      >
        <Pencil className="size-3.5" />
      </Button>
    );
  }

  function addButton(parent: OrgChartNode) {
    if (!permissions.canManageRoster(parent.division_id)) return null;
    const kind =
      parent.kind === "president"
        ? "division"
        : parent.kind === "division"
          ? parent.id === "mentorship"
            ? "mentor"
            : "chair"
          : parent.kind === "mentor"
            ? "cohort"
            : parent.kind === "cohort"
              ? "student"
              : null;
    if (!kind) return null;
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8"
        onClick={() => onEdit({ kind, parent })}
      >
        <Plus /> {parent.kind === "division" ? "Add Role" : `Add ${kind}`}
      </Button>
    );
  }

  function card(entry: OrgChartNode) {
    const { kind } = entry;
    const divisionStyle =
      kind === "division" ? divisionStyles[entry.id as keyof typeof divisionStyles] : undefined;
    const Icon = divisionStyle?.icon ?? entryIcons[kind];
    const drillable = kind === "division" || kind === "mentor" || kind === "cohort";
    const content = (
      <>
        {entry.member_name ? (
          <OrgChartAvatar
            name={entry.member_name}
            photo={entry.avatar_url}
            className={kind === "president" ? "bg-background" : undefined}
          />
        ) : (
          Icon && <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
        )}
        <div className="min-w-0 flex-1 wrap-break-word">
          <p className={cn("font-semibold", kind === "president" ? "text-lg" : "text-sm")}>
            {entry.title}
          </p>
          {entry.lead_title && <p className="mt-1 text-xs opacity-85">{entry.lead_title}</p>}
          {entry.member_name && <p className="mt-1 text-xs">{entry.member_name}</p>}
          {!entry.member_name && kind !== "cohort" && (
            <VacantBadge onPrimary={kind === "president"} />
          )}
          {kind === "cohort" && (
            <p className="mt-1 text-xs opacity-80">{children(entry).length} students</p>
          )}
        </div>
      </>
    );
    const editable = permissions.canEdit(entry);
    const removable = editable && kind !== "president" && !children(entry).length;
    const highlighted = located?.id === entry.id;
    const contentClass = "flex min-w-0 flex-1 items-start gap-2.5 p-3 text-start";
    return (
      <div
        ref={highlighted ? revealMatch : undefined}
        tabIndex={highlighted ? -1 : undefined}
        className={cn(
          "flex flex-col rounded-xl border shadow-xs",
          highlighted && searchHighlight,
          drillable && "transition-shadow hover:shadow-sm",
          kind === "president"
            ? "border-primary bg-primary text-primary-foreground"
            : (divisionStyle?.color ?? "bg-background"),
        )}
      >
        <div className="flex items-start">
          {editable ? (
            <button
              type="button"
              aria-label={`Edit ${entry.lead_title ?? entry.title}${entry.member_name ? ` · ${entry.member_name}` : ""}`}
              onClick={() => onEdit({ kind, entry })}
              className={cn(
                contentClass,
                "group rounded-lg hover:bg-muted/25 focus-visible:outline-2 focus-visible:outline-ring",
              )}
            >
              {content}
              <Pencil aria-hidden className="mt-0.5 size-3.5 shrink-0 opacity-65" />
            </button>
          ) : (
            <div className={contentClass}>{content}</div>
          )}
          {removable && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="me-1 mt-1 size-8 shrink-0 text-muted-foreground hover:text-destructive"
              aria-label={`Remove ${entry.lead_title ?? entry.title}${entry.member_name ? ` · ${entry.member_name}` : ""}`}
              onClick={() => onEdit({ kind, entry, remove: true })}
            >
              <Trash2 aria-hidden className="size-3.5" />
            </Button>
          )}
        </div>
        {drillable && (
          <div className="flex flex-wrap items-center justify-between gap-x-1 border-t px-2 py-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-9 text-xs sm:h-8"
              aria-label={`View under ${nodeLabel(entry)}`}
              onClick={() => focusBranch(entry.id)}
            >
              View under <ArrowRight aria-hidden />
            </Button>
            {kind === "division" && !permissions.canManageRoster(entry.id) && <ReadOnlyBadge />}
          </div>
        )}
      </div>
    );
  }

  function emptyRoster(message: string) {
    return (
      <p className="rounded-lg border border-dashed bg-background/60 px-3 py-4 text-sm text-muted-foreground">
        {message}
      </p>
    );
  }

  function emptyBranch(parent: OrgChartNode) {
    if (parent.kind === "mentor") return emptyRoster("No cohorts yet");
    if (parent.kind === "cohort") return emptyRoster("No students assigned yet");
    if (parent.id === "mentorship") return emptyRoster("No mentors assigned yet");
    return emptyRoster("No roles in this division yet");
  }

  function roster(parent: OrgChartNode, depth: number) {
    const direct = children(parent).filter((entry) => ORG_CHART_ENTRY_DEPTH[entry.kind] <= depth);
    return direct.length ? (
      <ul aria-label={`Direct reports to ${nodeLabel(parent)}`} className={connectedList}>
        {direct.map((entry) => (
          <li key={entry.id} className={connectedItem}>
            {card(entry)}
            {(entry.kind === "mentor" || entry.kind === "cohort") && (
              <DepthReveal visible={depth > ORG_CHART_ENTRY_DEPTH[entry.kind]}>
                <div className="space-y-2 px-px pt-2 pb-px">
                  {roster(entry, depth)}
                  {addButton(entry)}
                </div>
              </DepthReveal>
            )}
          </li>
        ))}
      </ul>
    ) : (
      emptyBranch(parent)
    );
  }

  function mentorshipPreview() {
    return (
      <DepthReveal visible={overviewDepth >= 3}>
        <div className="space-y-2 rounded-lg border border-dashed bg-background/60 p-3">
          <p className="text-xs font-medium text-muted-foreground">
            Cohorts available when a mentor is added
          </p>
          <ul className={connectedList}>
            {COHORT_LEVELS.map((title) => (
              <li key={title} className="flex items-center gap-2 text-xs">
                <BookOpen aria-hidden className="size-3.5 text-primary" /> {title}
              </li>
            ))}
          </ul>
          <DepthReveal visible={overviewDepth >= 4}>
            <p className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
              <Users aria-hidden className="size-3.5 shrink-0" /> General Researchers / Students
            </p>
          </DepthReveal>
        </div>
      </DepthReveal>
    );
  }

  return (
    <section aria-label="Organization hierarchy" className="@container">
      <OrgChartDepth value={activeDepth} onChange={selectDepth} />
      <OrgChartSearch entries={entries} byId={byId} onSelect={locate} />

      <nav aria-label="Org chart breadcrumbs" className="mb-3">
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
          <li>
            <button
              type="button"
              className="rounded px-1 py-1 font-medium text-ink hover:underline"
              onClick={() => focusBranch(null)}
              aria-current={focused ? undefined : "location"}
            >
              Overview
            </button>
          </li>
          {trail.map((entry) => (
            <li key={entry.id} className="flex min-w-0 items-center gap-1.5">
              <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              {entry.id === focused?.id ? (
                <span
                  className="min-w-0 px-1 py-1 font-semibold wrap-break-word text-ink"
                  aria-current="location"
                >
                  {nodeLabel(entry)}
                </span>
              ) : (
                <button
                  type="button"
                  className="min-w-0 rounded px-1 py-1 text-start wrap-break-word text-ink hover:underline"
                  onClick={() => focusBranch(entry.id)}
                >
                  {nodeLabel(entry)}
                </button>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <AnimatePresence initial={false} mode="wait">
        <motion.div
          key={focused?.id ?? "overview"}
          initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.985 }}
          transition={{ duration: reducedMotion ? 0 : duration }}
          className="origin-top rounded-2xl border bg-background shadow-xs"
        >
          {focused ? (
            <div>
              <header
                ref={located?.id === focused.id ? revealMatch : undefined}
                tabIndex={located?.id === focused.id ? -1 : undefined}
                className={cn(
                  "flex items-start justify-between gap-3 rounded-t-2xl p-4 sm:p-6",
                  located?.id === focused.id && "bg-primary/5 ring-2 ring-primary ring-inset",
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  {focused.member_name && (
                    <OrgChartAvatar
                      name={focused.member_name}
                      photo={focused.avatar_url}
                      className="size-10"
                    />
                  )}
                  <div className="min-w-0 wrap-break-word">
                    <FocusHeading entry={focused} moveFocus={!located} />
                    {(focused.lead_title || focused.kind === "mentor") && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {[
                          focused.lead_title ?? focused.title,
                          focused.kind === "division" && focused.member_name,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                    {!focused.member_name && focused.kind !== "cohort" && <VacantBadge />}
                    {focused.description && (
                      <p className="mt-2 text-sm text-muted-foreground">{focused.description}</p>
                    )}
                  </div>
                </div>
                {editButton(focused)}
              </header>
              <div
                className={cn(
                  "rounded-b-2xl border-t border-dashed border-primary/25 bg-linear-to-b p-4 sm:p-6",
                  focused.kind === "division" && "from-primary/8 to-primary/2",
                  focused.kind === "mentor" && "from-primary/11 to-primary/4",
                  focused.kind === "cohort" && "from-primary/14 to-primary/6",
                )}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">
                    {focused.kind === "division"
                      ? "Division roster"
                      : focused.kind === "mentor"
                        ? "Cohorts"
                        : "Students"}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {!permissions.canManageRoster(focused.division_id) && <ReadOnlyBadge />}
                    {addButton(focused)}
                    {focused.kind === "cohort" && permissions.canEdit(focused) && (
                      <Button type="button" size="sm" onClick={() => onBulkAssign(focused)}>
                        <UserPlus /> Bulk assign students
                      </Button>
                    )}
                  </div>
                </div>
                {roster(focused, activeDepth)}
                {focused.id === "mentorship" &&
                  children(focused).length > 0 &&
                  !children(focused).some((child) => child.kind === "mentor") && (
                    <div className="mt-3">{emptyBranch(focused)}</div>
                  )}
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-t-2xl bg-linear-to-b from-muted/65 to-background p-4 sm:p-6">
                <div className="mx-auto w-fit max-w-full">{card(president)}</div>
                <DepthReveal visible={overviewDepth >= 1}>
                  <div aria-hidden className="mx-auto h-5 w-px bg-primary/25" />
                  <div className="relative mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-lg border bg-background px-3 py-1.5">
                    <h2 className="text-sm font-semibold text-ink">Executive divisions</h2>
                    {addButton(president)}
                  </div>
                  <div aria-hidden className="mx-auto h-4 w-px bg-primary/25" />
                  {!divisions.length && emptyRoster("No executive divisions yet")}
                  <ul
                    aria-label={`Direct reports to the ${president.title}`}
                    className={cn("grid gap-x-3 gap-y-2 px-px pb-px", balancedColumns)}
                  >
                    {divisions.map((entry) => (
                      <li
                        key={entry.id}
                        className={cn(
                          "relative min-w-0 pt-2 before:absolute before:top-0 before:left-1/2 before:h-2 before:border-s before:border-primary/25",
                          divisions.length <= 3 &&
                            "@min-[43rem]:after:absolute @min-[43rem]:after:top-0 @min-[43rem]:after:-inset-x-1.5 @min-[43rem]:after:border-t @min-[43rem]:after:border-primary/25 @min-[43rem]:first:after:start-1/2 @min-[43rem]:last:after:end-1/2",
                        )}
                      >
                        {card(entry)}
                      </li>
                    ))}
                  </ul>
                </DepthReveal>
              </div>

              <DepthReveal visible={overviewDepth >= 2}>
                <div className="rounded-b-2xl border-t border-dashed border-primary/25 bg-linear-to-b from-primary/8 to-primary/2 px-4 pt-4 pb-5 sm:px-6">
                  <h2 className="mb-3 text-sm font-semibold text-ink">Division rosters</h2>
                  <div className={cn("grid items-start gap-3", balancedColumns)}>
                    {divisions.map((entry) => (
                      <section
                        key={entry.id}
                        aria-label={`${entry.title} roster`}
                        className="relative min-w-0 space-y-3 rounded-xl border bg-background/65 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="min-w-0 text-sm font-semibold wrap-break-word text-ink">
                            {entry.title}
                          </h3>
                          {permissions.canManageRoster(entry.id) ? (
                            addButton(entry)
                          ) : (
                            <ReadOnlyBadge />
                          )}
                        </div>
                        {roster(entry, overviewDepth)}
                        {entry.id === "mentorship" &&
                          !children(entry).some((child) => child.kind === "mentor") && (
                            <>
                              {children(entry).length > 0 && emptyBranch(entry)}
                              {mentorshipPreview()}
                            </>
                          )}
                      </section>
                    ))}
                  </div>
                </div>
              </DepthReveal>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
