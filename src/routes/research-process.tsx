import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { EditorialPageHero } from "@/components/editorial-page-hero";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/research-process")({
  head: () => ({
    meta: [
      { title: "Research Process — Beyond Medicine" },
      {
        name: "description",
        content:
          "How Beyond Medicine runs its virtual research program: workshops, peer review, revision, and a final symposium.",
      },
      { property: "og:title", content: "Research Process — Beyond Medicine" },
      {
        property: "og:description",
        content: "Our virtual research and mentorship process.",
      },
    ],
  }),
  component: ResearchProcess,
});

const researchStages = [
  {
    title: "Develop your project",
    description:
      "Build an independent research project with support from virtual workshops and collaborative meetings.",
  },
  {
    title: "Review and revise",
    description:
      "Use feedback from peers, student leaders, and faculty-supported reviewers to strengthen your research and writing through structured revision.",
  },
  {
    title: "Present your findings",
    description:
      "Share your work in a poster presentation at the Beyond Medicine research symposium at the end of the cycle.",
  },
];

function ResearchProcess() {
  return (
    <div>
      <EditorialPageHero
        label="Research Process"
        title="From question to symposium"
        description="Our primarily virtual program brings students from different schools and communities together to develop, review, and present original work."
      />

      <section className="container-bm grid gap-8 py-14 sm:py-20 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="text-3xl text-ink sm:text-4xl">The research cycle</h2>
          <Link
            to="/journal"
            className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Explore the journal <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
        <ol className="divide-y divide-border border-y border-border lg:col-span-8">
          {researchStages.map(({ title, description }, index) => (
            <li key={title} className="grid grid-cols-[2rem_1fr] gap-3 py-6 sm:gap-6">
              <span className="pt-1 text-sm font-semibold text-primary tabular-nums">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="text-2xl text-ink">{title}</h3>
                <p className="mt-2 max-w-2xl leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-t border-border bg-cream">
        <div className="container-bm grid gap-6 py-12 sm:py-16 lg:grid-cols-12 lg:items-start">
          <h2 className="text-3xl text-ink sm:text-4xl lg:col-span-4">Faculty mentorship</h2>
          <div className="lg:col-span-8">
            <p className="max-w-2xl leading-relaxed text-muted-foreground">
              Educators and faculty connections at local community colleges support the program. As
              Beyond Medicine grows, we hope to expand mentorship with additional colleges,
              universities, and STEM professionals.
            </p>
            <Button asChild className="mt-6 h-11 px-5">
              <Link to="/apply">
                Apply to join <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
