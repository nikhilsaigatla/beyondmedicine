import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { OrgChartAvatar } from "@/components/portal/org-chart-member";
import { PUBLIC_LEADERSHIP_KEY, type PublicLeadershipRole } from "@/lib/portal/org-chart";
import { EditorialPageHero } from "@/components/editorial-page-hero";
import { Button } from "@/components/ui/button";
import { ArrowUpRight } from "lucide-react";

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

function LeadershipProfile({ role, featured }: { role: PublicLeadershipRole; featured?: boolean }) {
  const name = role.member_name;
  return (
    <article
      className={
        featured
          ? "grid gap-4 border-t border-border py-5 lg:grid-cols-2 lg:gap-8"
          : "border-t border-border py-5"
      }
    >
      <div className="flex min-w-0 items-start gap-4">
        {name && (
          <OrgChartAvatar
            name={name}
            photo={role.avatar_url}
            className={featured ? "size-16 sm:size-20" : "size-12"}
          />
        )}
        <div className="min-w-0 wrap-break-word">
          <h4 className={featured ? "text-2xl text-ink sm:text-3xl" : "text-xl text-ink"}>
            {name ?? "Open position"}
          </h4>
          <p className="mt-1 text-sm font-medium text-primary">{role.lead_title ?? role.title}</p>
        </div>
      </div>
      {(role.member_bio || role.description) && (
        <div className={featured ? "space-y-3" : "mt-3 space-y-3"}>
          {role.member_bio && (
            <p className="text-sm leading-relaxed wrap-break-word whitespace-pre-line text-foreground">
              {role.member_bio}
            </p>
          )}
          {role.description && (
            <p className="text-sm leading-relaxed wrap-break-word whitespace-pre-line text-muted-foreground">
              {role.description}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

function ApplySection() {
  return (
    <section className="border-t border-border bg-cream">
      <div className="container-bm grid gap-8 py-14 sm:py-20 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="text-3xl text-ink sm:text-4xl">Join the leadership team</h2>
          <p className="mt-4 max-w-sm leading-relaxed text-muted-foreground">
            Leadership roles are open to registered Beyond Medicine members who want to support
            student research and create opportunities for others.
          </p>
        </div>
        <div className="lg:col-span-8">
          <h3 className="text-2xl text-ink">Application process</h3>
          <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed text-muted-foreground marker:font-medium marker:text-primary">
            <li>Complete the General Researcher Application and register as a member.</li>
            <li>Submit the Leadership Application.</li>
            <li>Selected applicants may be invited to interview.</li>
          </ol>
          <p className="mt-4 leading-relaxed text-muted-foreground">
            Share experiences that show initiative, reliability, and teamwork. We consider your
            application, interview, and commitment alongside the needs of each division, so your
            placement may differ from your first choice.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="h-11 px-5">
              <Link to="/apply">General Application</Link>
            </Button>
            <Button asChild variant="outline" className="h-11 px-5">
              <a
                href="https://docs.google.com/forms/d/e/1FAIpQLSfbssRMbo8pSMh3khEvWM5ZEQTIRbH7Mi6E19rMD29oT4-WpQ/viewform?usp=header"
                target="_blank"
                rel="noopener noreferrer"
              >
                Leadership Application <ArrowUpRight aria-hidden="true" />
              </a>
            </Button>
          </div>
        </div>
      </div>
    </section>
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
    <section className="container-bm py-14 sm:py-20">
      <h2 className="text-3xl text-ink sm:text-4xl">Current leadership</h2>
      <div className="mt-8 space-y-8">
        {isPending && (
          <p role="status" className="text-muted-foreground">
            Loading leadership roster…
          </p>
        )}
        {(isError || (roles && !president)) && (
          <div role="status" className="text-muted-foreground">
            <p>The leadership roster is temporarily unavailable.</p>
            <button
              type="button"
              className="mt-2 cursor-pointer text-primary underline underline-offset-4"
              onClick={() => void refetch()}
            >
              Try again
            </button>
          </div>
        )}
        {president && (
          <section>
            <h3 className="mb-3 text-2xl text-ink">Founding leadership</h3>
            <LeadershipProfile role={president} featured />
          </section>
        )}
        {!!executives.length && (
          <section>
            <h3 className="mb-3 text-2xl text-ink">Executive divisions</h3>
            <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
              {executives.map((role) => (
                <LeadershipProfile key={role.id} role={role} />
              ))}
            </div>
          </section>
        )}
        {executives.map((division) => {
          const roster = rosters.get(division.id);
          if (!roster?.length) return null;
          return (
            <section key={division.id}>
              <h3 className="mb-3 text-2xl text-ink">{division.title}</h3>
              <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
                {roster.map((role) => (
                  <LeadershipProfile key={role.id} role={role} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </section>
  );
}

function Leadership() {
  return (
    <div>
      <EditorialPageHero
        label="Leadership"
        title="Meet the team behind Beyond Medicine"
        description="Our student leaders guide the organization across executive direction, administration, public relations, and mentorship."
      />
      <ManagedLeadershipSection />
      <ApplySection />
    </div>
  );
}
