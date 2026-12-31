import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { EditorialPageHero } from "@/components/editorial-page-hero";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/apply")({
  head: () => ({
    meta: [
      { title: "Apply — Beyond Medicine" },
      {
        name: "description",
        content:
          "Apply to join Beyond Medicine. Applications reviewed on a rolling basis. No prior research experience required for the Beginner Cohort.",
      },
      { property: "og:title", content: "Apply — Beyond Medicine" },
      {
        property: "og:description",
        content: "Join Beyond Medicine — applications reviewed on a rolling basis.",
      },
    ],
  }),
  component: Apply,
});

const cohorts = [
  {
    name: "Beginner",
    description: "Open to students with no prior research experience.",
  },
  {
    name: "Intermediate",
    description:
      "For students with some research or scientific writing experience. Submit prior work for placement.",
  },
  {
    name: "Advanced",
    description:
      "For experienced student researchers seeking more advanced projects. Submit prior work for evaluation.",
  },
];

function Apply() {
  return (
    <div>
      <EditorialPageHero
        label="Apply"
        title="Join Beyond Medicine"
        description="We welcome students curious about interdisciplinary research. Participation is always free, and we review applications on a rolling basis."
      />

      <section className="container-bm py-14 sm:py-20">
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <h2 className="text-3xl text-ink sm:text-4xl">Start your application</h2>
            <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">
              Create an account or sign in to the member portal to submit the General Researcher
              Application.
            </p>
            <Button asChild className="mt-6 h-11 px-5">
              <a href="/portal" target="_blank" rel="noopener noreferrer">
                Open member portal <ArrowUpRight aria-hidden="true" />
              </a>
            </Button>
          </div>
          <div className="border-t border-border pt-6 lg:col-span-7 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
            <h3 className="text-2xl text-ink">Before you apply</h3>
            <p className="mt-3 max-w-lg leading-relaxed text-muted-foreground">
              Review the{" "}
              <Link to="/" className="text-primary underline underline-offset-4">
                home page
              </Link>{" "}
              and{" "}
              <Link to="/research-process" className="text-primary underline underline-offset-4">
                research process
              </Link>{" "}
              to understand the program format and expectations.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-cream">
        <div className="container-bm grid gap-6 py-12 sm:py-16 lg:grid-cols-12">
          <h2 className="text-3xl text-ink sm:text-4xl lg:col-span-4">Research cohorts</h2>
          <dl className="divide-y divide-border border-y border-border lg:col-span-8">
            {cohorts.map(({ name, description }) => (
              <div key={name} className="grid gap-1 py-5 sm:grid-cols-[9rem_1fr] sm:gap-5">
                <dt className="font-display text-xl text-ink">{name}</dt>
                <dd className="max-w-xl leading-relaxed text-muted-foreground">{description}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="container-bm grid gap-4 py-12 sm:py-16 lg:grid-cols-12">
        <h2 className="text-3xl text-ink sm:text-4xl lg:col-span-4">Application tips</h2>
        <p className="max-w-2xl leading-relaxed text-muted-foreground lg:col-span-8">
          Write in your own voice about a topic or question that interests you and what you hope to
          learn. For the Beginner Cohort, we look for curiosity and a willingness to learn, and we
          welcome students without publications or lab experience.
        </p>
      </section>
    </div>
  );
}
