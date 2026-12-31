import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { OrgChartAvatar } from "@/components/portal/org-chart-member";
import { PUBLIC_LEADERSHIP_KEY, type PublicLeadershipRole } from "@/lib/portal/org-chart";
import { PageHero } from "@/components/page-hero";
import { ArrowUpRight, User } from "lucide-react";
import { Brand } from "@/components/brand";
import { DnaIcon, AtomIcon } from "@/components/decor";

export const Route = createFileRoute("/leadership")({
  head: () => ({
    meta: [
      { title: "Leadership — Beyond Medicine" },
      {
        name: "description",
        content:
          "Meet the Beyond Medicine leadership team and learn how to apply for officer roles.",
      },
      { property: "og:title", content: "Leadership — Beyond Medicine" },
      { property: "og:description", content: "Our leadership structure and how to apply." },
    ],
  }),
  component: Leadership,
});

function LeadershipCard({ role, featured }: { role: PublicLeadershipRole; featured?: boolean }) {
  const name = role.member_name;
  return (
    <article
      className={`rounded-2xl border bg-card p-5 ${name ? "border-primary/25" : "border-dashed border-border"}`}
    >
      <div className="flex items-center gap-4">
        {name ? (
          <OrgChartAvatar
            name={name}
            photo={role.avatar_url}
            className={featured ? "size-20 sm:size-24" : "size-16"}
          />
        ) : (
          <span
            className={`flex shrink-0 items-center justify-center rounded-full border bg-muted text-muted-foreground ${featured ? "size-20 sm:size-24" : "size-16"}`}
          >
            <User aria-hidden className="size-5" />
          </span>
        )}
        <div className="min-w-0 wrap-break-word">
          <h4 className={`font-display text-ink ${featured ? "text-2xl" : "text-lg"}`}>
            {name ?? "Vacant / Available"}
          </h4>
          <p className="mt-1 text-sm font-medium text-primary">{role.lead_title ?? role.title}</p>
        </div>
      </div>
      {role.member_bio && (
        <p className="mt-4 wrap-break-word whitespace-pre-line text-sm leading-relaxed text-ink">
          {role.member_bio}
        </p>
      )}
      {role.description && (
        <p className="mt-4 wrap-break-word whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
          {role.description}
        </p>
      )}
    </article>
  );
}

function ApplySection() {
  return (
    <>
      {/* Apply for leadership */}
      <section className="container-bm relative py-20 md:py-24">
        <DnaIcon className="pointer-events-none absolute -left-6 top-12 hidden h-56 w-24 text-ink/[0.07] lg:block" />
        <AtomIcon className="pointer-events-none absolute -right-8 bottom-6 hidden h-40 w-40 text-ink/[0.07] md:block" />
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">
              Join Leadership
            </p>
            <h2 className="mt-4 text-4xl leading-tight text-ink md:text-5xl">
              Do you want to apply for leadership?
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-muted-foreground">
              Leadership positions are for students passionate about research, collaboration,
              service, and creating opportunities for others.
            </p>
          </div>
          <div className="md:col-span-7 md:pl-12">
            <div className="rounded-3xl border border-border bg-cream p-8">
              <h3 className="font-display text-2xl text-ink">Application Process</h3>
              <ol className="mt-5 space-y-4">
                {[
                  "Complete the General Member Application.",
                  "Submit the Leadership Application.",
                  "Selected applicants may be invited to an interview.",
                  "Placements are based on application strength, organizational needs, interview, and demonstrated commitment.",
                ].map((s, i) => (
                  <li
                    key={i}
                    className="flex gap-4 rounded-2xl border border-border bg-background p-5"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-display text-sm text-primary-foreground">
                      {i + 1}
                    </span>
                    <span className="text-ink">{s}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-5 text-sm text-muted-foreground">
                All leadership applicants must first complete the General Researcher Application and
                be registered <Brand /> members.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/apply"
                  className="rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 inline-flex items-center gap-2"
                >
                  General Application <ArrowUpRight className="h-4 w-4" />
                </Link>
                <a
                  href="https://docs.google.com/forms/d/e/1FAIpQLSfbssRMbo8pSMh3khEvWM5ZEQTIRbH7Mi6E19rMD29oT4-WpQ/viewform?usp=header"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-border bg-background px-6 py-3 text-sm font-medium text-ink hover:bg-muted inline-flex items-center gap-2"
                >
                  Leadership Application <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
            </div>

            <div className="mt-6 rounded-3xl border border-border bg-background p-8">
              <h3 className="font-display text-2xl text-ink">A few tips</h3>
              <ul className="mt-5 space-y-3 text-muted-foreground">
                <li>• Be authentic, share who you actually are.</li>
                <li>
                  • Highlight meaningful experiences, projects, leadership, research, or initiatives
                  that have shaped you.
                </li>
                <li>
                  • Leadership isn't limited to titles; initiative, reliability, teamwork, and
                  passion matter equally.
                </li>
                <li>
                  • Not every applicant receives their first‑choice division. Strong candidates may
                  be placed where they can make the greatest impact.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function ManagedLeadershipSection() {
  const {
    data: roles,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: PUBLIC_LEADERSHIP_KEY,
    refetchInterval: 30_000,
    queryFn: async ({ signal }) => {
      const rows: PublicLeadershipRole[] = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase
          .rpc("public_org_chart_leadership")
          .order("sort_order")
          .order("id")
          .range(offset, offset + pageSize - 1)
          .abortSignal(signal);
        if (error) throw error;
        rows.push(...data);
        if (data.length < pageSize) return rows;
      }
    },
  });
  const president = roles?.find(({ kind }) => kind === "president");
  const executives = roles?.filter(({ kind }) => kind === "division") ?? [];
  const rosters = new Map<string, PublicLeadershipRole[]>();
  for (const role of roles ?? []) {
    if (role.kind !== "chair" && role.kind !== "mentor") continue;
    const roster = rosters.get(role.division_id);
    if (roster) roster.push(role);
    else rosters.set(role.division_id, [role]);
  }

  return (
    <section className="border-y border-border/60 bg-cream">
      <div className="container-bm py-24 md:py-32">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-medium tracking-[0.22em] text-muted-foreground uppercase">
            Current leadership
          </p>
          <h2 className="mt-4 text-4xl leading-tight text-ink md:text-5xl">
            The people behind Beyond Medicine.
          </h2>
        </div>
        <div className="mx-auto mt-12 max-w-5xl space-y-10">
          {isPending && (
            <p role="status" className="text-center text-muted-foreground">
              Loading leadership roster…
            </p>
          )}
          {(isError || (roles && !president)) && (
            <div role="status" className="text-center text-muted-foreground">
              <p>The leadership roster is temporarily unavailable.</p>
              <button type="button" className="mt-2 underline" onClick={() => void refetch()}>
                Try again
              </button>
            </div>
          )}
          {president && (
            <section className="mx-auto max-w-2xl">
              <h3 className="mb-3 font-display text-2xl text-ink">Founding leadership</h3>
              <LeadershipCard role={president} featured />
            </section>
          )}
          {!!executives.length && (
            <section>
              <h3 className="mb-4 font-display text-2xl text-ink">Executive divisions</h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {executives.map((role) => (
                  <LeadershipCard key={role.id} role={role} />
                ))}
              </div>
            </section>
          )}
          {executives.map((division) => {
            const roster = rosters.get(division.id);
            if (!roster?.length) return null;
            return (
              <section key={division.id}>
                <h3 className="mb-4 font-display text-2xl text-ink">{division.title}</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {roster.map((role) => (
                    <LeadershipCard key={role.id} role={role} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Leadership() {
  return (
    <div>
      <PageHero
        eyebrow="Leadership"
        title="The structure behind Beyond Medicine."
        description="A student-led leadership team organized into divisions for executive direction, administration, public relations, and mentorship."
      />
      <ManagedLeadershipSection />
      <ApplySection />
    </div>
  );
}
