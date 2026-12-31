import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { EditorialPageHero } from "@/components/editorial-page-hero";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/journal")({
  head: () => ({
    meta: [
      { title: "Journal — Beyond Medicine" },
      {
        name: "description",
        content:
          "The Beyond Medicine student journal — original research, reviews, and commentaries from our cohorts.",
      },
      { property: "og:title", content: "Journal — Beyond Medicine" },
      { property: "og:description", content: "Student-authored research from Beyond Medicine." },
    ],
  }),
  component: Journal,
});

function Journal() {
  return (
    <div>
      <EditorialPageHero
        label="Journal"
        title="Student research, in print"
        description="Beyond Medicine members write, revise, and edit original studies, reviews, and commentaries for publication at the end of each cohort cycle."
      />

      <section className="container-bm py-14 sm:py-20">
        <div className="grid gap-6 border-y border-border py-8 sm:py-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <h2 className="text-3xl text-ink sm:text-4xl">The first issue is forthcoming</h2>
            <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">
              The inaugural issue will feature work from our first cohorts. Apply to contribute to a
              future issue.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 lg:col-span-5 lg:justify-end">
            <Button asChild className="h-11 px-5">
              <Link to="/apply">Apply to publish</Link>
            </Button>
            <Link
              to="/research-process"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              How publication works <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
