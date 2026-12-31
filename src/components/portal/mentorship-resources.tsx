import { copyResource, downloadResource } from "@/lib/portal/mentorship/document-export";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Maximize2, Download, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { useCurrentUser } from "@/hooks/use-current-user";
import { getTeachingMaterials } from "@/lib/api/mentorship.functions";
import { curriculum, type Meeting, type Slide } from "@/lib/portal/mentorship/materials";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ResourceDocument, TemplateActions, RubricTable } from "./mentorship-documents";
import { MentorshipTools, WorkshopTimer } from "./mentorship-tools";
import "./mentorship-resources.css";

type Teaching = Awaited<ReturnType<typeof getTeachingMaterials>>;
export type ResourceView =
  "sessions" | "templates" | "guides" | "rubrics" | "tools" | "timeline" | "teaching";
const views: { id: ResourceView; label: string }[] = [
  { id: "sessions", label: "Learning sessions" },
  { id: "templates", label: "Templates" },
  { id: "guides", label: "Research guides" },
  { id: "rubrics", label: "Rubrics" },
  { id: "tools", label: "Workshop tools" },
  { id: "timeline", label: "Planning timeline" },
  { id: "teaching", label: "Mentor handbook" },
];

export function MentorshipResources({
  initialView = "sessions",
  initialItem,
}: {
  initialView?: ResourceView;
  initialItem?: string;
}) {
  const { data: me } = useCurrentUser();
  const canTeach = !!(me?.isMentor || me?.isOfficer);
  const [view, setView] = useState<ResourceView>(initialView);
  const [meetingId, setMeetingId] = useState(
    curriculum.meetings.some((m) => m.id === initialItem)
      ? initialItem!
      : curriculum.meetings[0].id,
  );
  const [templateId, setTemplateId] = useState(
    curriculum.templates.some((t) => t.id === initialItem)
      ? initialItem!
      : curriculum.templates[0].id,
  );
  const [guideId, setGuideId] = useState(
    initialItem && Object.hasOwn(curriculum.guides, initialItem) ? initialItem : "sources",
  );
  const [rubricId, setRubricId] = useState(
    curriculum.rubrics.some((r) => r.id === initialItem) ? initialItem! : curriculum.rubrics[0].id,
  );
  const teaching = useQuery({
    queryKey: ["mentor-playbook-teaching", me?.user.id],
    queryFn: () => getTeachingMaterials(),
    enabled: canTeach && !!me?.hasFullAccess,
    staleTime: 300000,
    retry: false,
  });
  const meeting = curriculum.meetings.find((m) => m.id === meetingId)!;
  const template = curriculum.templates.find((t) => t.id === templateId)!;
  const rubric = curriculum.rubrics.find((r) => r.id === rubricId)!;
  const activeView = view === "teaching" && !canTeach ? "sessions" : view;
  const showTemplate = (id: string) => {
    setTemplateId(id);
    setView("templates");
  };
  return (
    <div className="mx-auto flex h-full min-h-0 max-w-7xl flex-col gap-3" data-mentorship-resources>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Beyond Medicine · Mentorship
          </p>
          <h1 className="font-display text-2xl text-ink">Research Resources</h1>
          <p className="text-xs text-muted-foreground">
            From your first question to a publication-ready paper.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/portal/courses" search={{ section: "assignments" }}>
            <GraduationCap className="mr-2 h-4 w-4" />
            Coursework
          </Link>
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
        <nav aria-label="Research resources" className="shrink-0 md:w-48">
          <label className="block text-xs md:hidden">
            Resource area
            <select
              className="mt-1 w-full rounded-lg border bg-background p-2 text-sm"
              value={activeView}
              onChange={(e) => setView(e.target.value as ResourceView)}
            >
              {views
                .filter((v) => v.id !== "teaching" || canTeach)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
            </select>
          </label>
          <div className="hidden space-y-1 rounded-xl border bg-card p-2 md:block">
            {views
              .filter((v) => v.id !== "teaching" || canTeach)
              .map((v) => (
                <button
                  key={v.id}
                  aria-current={activeView === v.id ? "page" : undefined}
                  onClick={() => setView(v.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${activeView === v.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
                >
                  {v.label}
                </button>
              ))}
          </div>
        </nav>
        <section
          aria-label={views.find((v) => v.id === activeView)?.label}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain rounded-xl border bg-card p-3 sm:p-5"
        >
          {activeView === "sessions" && (
            <>
              <ResourceSelect
                label="Learning session"
                value={meetingId}
                onChange={setMeetingId}
                items={curriculum.meetings.map((m) => ({
                  id: m.id,
                  label: `${m.code} · ${m.title}`,
                }))}
              />
              <LearningSession
                key={meeting.id}
                meeting={meeting}
                canTeach={canTeach}
                teaching={teaching.data}
                showTemplate={showTemplate}
                showTools={() => setView("tools")}
              />
              {canTeach && teaching.isLoading && (
                <p role="status" className="mt-3 text-sm">
                  Loading mentor teaching notes…
                </p>
              )}
              {canTeach && teaching.error && (
                <TeachingError retry={() => void teaching.refetch()} />
              )}
            </>
          )}
          {activeView === "templates" && (
            <div className="space-y-4">
              <ResourceSelect
                label="Document template"
                value={templateId}
                onChange={setTemplateId}
                items={curriculum.templates.map((t) => ({ id: t.id, label: t.name }))}
              />
              <div>
                <p className="text-xs font-medium text-primary">{template.stage}</p>
                <h2 className="font-display text-xl">{template.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{template.desc}</p>
              </div>
              <TemplateActions template={template} canTeach={canTeach} />
              <div className="rounded-lg border bg-white p-4 text-slate-900 sm:p-8">
                <ResourceDocument html={template.html} />
              </div>
            </div>
          )}
          {activeView === "guides" && (
            <div className="space-y-4">
              <ResourceSelect
                label="Research guide"
                value={guideId}
                onChange={setGuideId}
                items={Object.entries(curriculum.guides).map(([id, g]) => ({ id, label: g.title }))}
              />
              <h2 className="font-display text-xl">
                {curriculum.guides[guideId as keyof typeof curriculum.guides].title}
              </h2>
              <p className="text-sm text-muted-foreground">
                {curriculum.guides[guideId as keyof typeof curriculum.guides].lead}
              </p>
              <ResourceDocument
                html={curriculum.guides[guideId as keyof typeof curriculum.guides].html}
              />
            </div>
          )}
          {activeView === "rubrics" && (
            <div className="space-y-4">
              <ResourceSelect
                label="Assessment rubric"
                value={rubricId}
                onChange={setRubricId}
                items={curriculum.rubrics.map((r) => ({ id: r.id, label: r.name }))}
              />
              <h2 className="font-display text-xl">{rubric.name}</h2>
              <p className="text-sm text-muted-foreground">
                For {rubric.for}. Use these criteria to self-check your work. Mentors can score
                submissions with these rubrics from Coursework → Review &amp; edit.
              </p>
              <RubricTable rubric={rubric} />
            </div>
          )}
          {activeView === "tools" && <MentorshipTools canTeach={canTeach} />}
          {activeView === "timeline" && <PlanningTimeline />}
          {activeView === "teaching" &&
            canTeach &&
            (teaching.data ? (
              <MentorHandbook data={teaching.data} />
            ) : teaching.error ? (
              <TeachingError retry={() => void teaching.refetch()} />
            ) : (
              <p role="status">Loading mentor handbook…</p>
            ))}
        </section>
      </div>
    </div>
  );
}

function ResourceSelect({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  items: { id: string; label: string }[];
}) {
  return (
    <label className="mb-4 block text-xs font-medium text-muted-foreground">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block w-full rounded-lg border bg-background p-2 text-sm text-foreground"
      >
        {items.map((item) => (
          <option value={item.id} key={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function TeachingError({ retry }: { retry: () => void }) {
  return (
    <p role="alert" className="mt-3 rounded-lg border p-3 text-sm">
      Teaching notes could not be loaded. Sign in with an active mentor account.{" "}
      <button className="underline" onClick={retry}>
        Retry
      </button>
    </p>
  );
}

function BulletList({ items }: { items: (string | string[])[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((item, i) => (
        <li key={i}>{Array.isArray(item) ? <BulletList items={item} /> : item}</li>
      ))}
    </ul>
  );
}

function LearningSession({
  meeting,
  canTeach,
  teaching,
  showTemplate,
  showTools,
}: {
  meeting: Meeting;
  canTeach: boolean;
  teaching?: Teaching;
  showTemplate: (id: string) => void;
  showTools: () => void;
}) {
  const [selectedTab, setTab] = useState("slides");
  const tabs = [
    "slides",
    "outcomes",
    "assignment",
    ...(canTeach ? ["lesson plan", "activities"] : []),
  ];
  const tab = tabs.includes(selectedTab) ? selectedTab : "slides";
  const notes = teaching?.meetings[meeting.id as keyof Teaching["meetings"]];
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          {meeting.code} · {meeting.when}
        </p>
        <h2 className="font-display text-xl">{meeting.title}</h2>
      </div>
      <div
        role="tablist"
        aria-label="Session materials"
        className="flex flex-wrap gap-1 border-b pb-2"
        onKeyDown={(e) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
          e.preventDefault();
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? tabs.length - 1
                : (tabs.indexOf(tab) + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) %
                  tabs.length;
          setTab(tabs[next]);
          document.getElementById(`session-tab-${tabs[next].replaceAll(" ", "-")}`)?.focus();
        }}
      >
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            id={`session-tab-${t.replaceAll(" ", "-")}`}
            aria-controls="session-panel"
            aria-selected={tab === t}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => setTab(t)}
            className={`rounded-md px-3 py-2 text-sm capitalize ${tab === t ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted"}`}
          >
            {t}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="session-panel"
        aria-labelledby={`session-tab-${tab.replaceAll(" ", "-")}`}
      >
        {tab === "slides" && (
          <SlideDeck meeting={meeting} notes={canTeach ? notes?.notes : undefined} />
        )}
        {tab === "outcomes" && (
          <div className="space-y-4 text-sm">
            <p>{meeting.goal}</p>
            <h3 className="font-medium">By the end of this session</h3>
            <BulletList items={meeting.outcomes} />
          </div>
        )}
        {tab === "assignment" && (
          <div className="space-y-4 text-sm">
            <h3 className="font-medium">{meeting.assignment.name}</h3>
            <p>{meeting.assignment.then}</p>
            <p className="rounded-lg bg-muted p-3">
              <strong>Next milestone: </strong>
              {meeting.due}. Confirm your course’s actual due date in Coursework.
            </p>
            <Button onClick={() => showTemplate(meeting.assignment.template)}>
              Open assignment template
            </Button>
          </div>
        )}
        {tab === "lesson plan" &&
          (notes ? (
            <div className="space-y-4 text-sm">
              <h3 className="font-medium">Before the meeting</h3>
              <BulletList items={notes.prep} />
              <div className="overflow-x-auto">
                <table className="min-w-[550px] text-sm">
                  <thead>
                    <tr>
                      {["Minutes", "Segment", "What to do", "Mentor notes"].map((h) => (
                        <th key={h} className="border bg-muted p-2 text-left">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {notes.plan.map((row, i) => (
                      <tr key={i}>
                        {row.map((cell, j) => (
                          <td key={j} className="border p-2 align-top">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3 className="font-medium">Teaching tips</h3>
              <BulletList items={notes.tips} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Teaching notes require a verified mentor session.
            </p>
          ))}
        {tab === "activities" && (
          <div className="grid gap-3 lg:grid-cols-2">
            <Button
              className="justify-self-start lg:col-span-2"
              size="sm"
              variant="outline"
              onClick={showTools}
            >
              Open workshop tools
            </Button>
            {meeting.activities.map((id) => {
              const activity = curriculum.activities[id as keyof typeof curriculum.activities];
              return (
                <article key={id} className="space-y-2 rounded-lg border p-4 text-sm">
                  <h3 className="font-medium">{activity.name}</h3>
                  <p className="text-xs text-primary">
                    {activity.time} · {activity.tag}
                  </p>
                  <BulletList items={activity.how} />
                  <p className="text-muted-foreground">{activity.why}</p>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function SlideContent({ slide, meeting }: { slide: Slide; meeting: Meeting }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  return (
    <article className="research-slide" aria-label={slide.h || slide.k || slide.t}>
      <div className="mb-5 flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-wider text-teal-800">
        <span>{meeting.code}</span>
        <img src="/images/bm-logo-transparent.png" className="h-8 w-auto" alt="Beyond Medicine" />
      </div>
      <h3 className="mb-5 font-display text-2xl leading-tight sm:text-3xl">
        {slide.h ||
          (slide.t === "title"
            ? meeting.title
            : slide.t === "agenda"
              ? "Agenda"
              : slide.t === "connect"
                ? "Connect with Beyond Medicine"
                : slide.t === "whatsapp"
                  ? "Stay connected with your cohort"
                  : "Thank you! Any questions?")}
      </h3>
      {slide.t === "title" && (
        <>
          <p className="font-display text-xl">beyond medicine</p>
          <p className="mt-2 text-sm">An interdisciplinary medical research initiative</p>
        </>
      )}
      {!!(slide.b || slide.items) && <BulletList items={slide.b || slide.items || []} />}
      {slide.t === "big" && (
        <p className="rounded-xl bg-teal-900 p-6 text-xl leading-relaxed text-white">{slide.q}</p>
      )}
      {slide.s && (
        <ol className="space-y-3">
          {slide.s.map((step, i) => (
            <li key={step} className="flex items-start gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal-800 text-sm text-white">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      )}
      {slide.l && slide.r && (
        <div className="grid gap-4 sm:grid-cols-2">
          {[slide.l, slide.r].map((side) => (
            <div key={side.h} className="rounded-xl border border-teal-200 bg-white/75 p-4">
              <h4 className="mb-3 font-semibold">{side.h}</h4>
              <BulletList items={side.b} />
            </div>
          ))}
        </div>
      )}
      {slide.ex && (
        <div className="rounded-lg bg-white p-4">
          <ResourceDocument html={slide.ex} />
        </div>
      )}
      {slide.t === "activity" && (
        <div className="mt-5 text-foreground">
          <WorkshopTimer minutes={slide.min} />
        </div>
      )}
      {slide.t === "quiz" && (
        <div className="space-y-3">
          <p className="font-medium">{slide.q}</p>
          <div className="grid gap-2">
            {slide.o?.map((option, i) => (
              <button
                key={i}
                className={`rounded-lg border p-3 text-left text-sm ${choice === i ? "border-teal-800 bg-teal-100" : "border-teal-200 bg-white"}`}
                aria-pressed={choice === i}
                onClick={() => setChoice(i)}
              >
                {String.fromCharCode(65 + i)}. {option}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={() => setRevealed(!revealed)}>
            {revealed ? "Hide explanation" : "Reveal explanation"}
          </Button>
          {revealed && (
            <p role="status" className="rounded-lg bg-white p-3 text-sm">
              {slide.a !== undefined && slide.a >= 0 && (
                <strong>Answer: {String.fromCharCode(65 + slide.a)}. </strong>
              )}
              {slide.e}
            </p>
          )}
        </div>
      )}
      {slide.t === "connect" && (
        <ul className="space-y-3">
          <li>
            <a
              className="underline"
              href="https://www.instagram.com/beyondmedicineresearch/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Instagram · beyondmedicineresearch
            </a>
          </li>
          <li>
            <a
              className="underline"
              href="https://www.tiktok.com/@beyond.medicine.research"
              target="_blank"
              rel="noopener noreferrer"
            >
              TikTok · beyond.medicine.research
            </a>
          </li>
        </ul>
      )}
      {slide.t === "whatsapp" && (
        <div className="space-y-3">
          <p>
            Use your portal conversations to reach your mentor and cohort. Ask your mentor for any
            additional group invitation.
          </p>
          <Button asChild>
            <Link to="/portal/messages">Open portal messages</Link>
          </Button>
        </div>
      )}
    </article>
  );
}

function SlideDeck({ meeting, notes }: { meeting: Meeting; notes?: string[] }) {
  const [index, setIndex] = useState(0);
  const [presenting, setPresenting] = useState(false);
  const slide = meeting.slides[index];
  const move = (delta: number) =>
    setIndex((i) => Math.max(0, Math.min(meeting.slides.length - 1, i + delta)));
  const deck = (
    <div
      className="flex min-h-0 flex-col gap-3"
      tabIndex={0}
      aria-label={`${meeting.code} presentation. Use left and right arrow keys to change slides.`}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest("input,textarea,select,button,a")) return;
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          move(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <SlideContent key={index} slide={slide} meeting={meeting} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={index === 0}
          onClick={() => move(-1)}
          aria-label="Previous slide"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <label className="flex items-center gap-2 text-xs">
          Slide
          <select
            className="rounded-md border bg-background p-1"
            aria-label="Jump to slide"
            value={index}
            onChange={(e) => setIndex(+e.target.value)}
          >
            {meeting.slides.map((s, i) => (
              <option key={i} value={i}>
                {i + 1}. {s.h || s.k || s.t}
              </option>
            ))}
          </select>
          <span>of {meeting.slides.length}</span>
        </label>
        <Button
          size="sm"
          variant="outline"
          disabled={index === meeting.slides.length - 1}
          onClick={() => move(1)}
          aria-label="Next slide"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => setPresenting(true)}>
          <Maximize2 className="mr-2 h-4 w-4" />
          Present
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            downloadResource(
              `${meeting.code} slides`,
              meeting.slides
                .map((s) => slideDocument(s, meeting))
                .join('<hr style="page-break-after:always">'),
            )
          }
        >
          <Download className="mr-2 h-4 w-4" />
          Download slides
        </Button>
      </div>
      {!presenting && deck}
      {!presenting && notes && (
        <details className="rounded-lg border bg-muted/40 p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            Mentor speaker notes · slide {index + 1}
          </summary>
          <p className="mt-2">{notes[index] || "No additional notes for this slide."}</p>
        </details>
      )}
      <Dialog open={presenting} onOpenChange={setPresenting}>
        <DialogContent className="max-h-[95dvh] w-[96vw] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{meeting.code} · Presentation</DialogTitle>
            <DialogDescription>
              Use the arrow controls or focus the slide and press ← / →. Escape closes the
              presentation.
            </DialogDescription>
          </DialogHeader>
          {presenting && (
            <div className="research-presentation bg-background p-1" id="research-presentation">
              <Button
                className="mb-3"
                size="sm"
                variant="outline"
                onClick={() => {
                  const target = document.getElementById("research-presentation");
                  if (target?.requestFullscreen)
                    void target
                      .requestFullscreen()
                      .catch(() => toast.error("Fullscreen is unavailable in this browser."));
                  else toast.error("Fullscreen is unavailable in this browser.");
                }}
              >
                Fill screen
              </Button>
              {deck}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}
function slideDocument(s: Slide, meeting: Meeting) {
  const list = (items: (string | string[])[]): string =>
    `<ul>${items.map((item) => `<li>${Array.isArray(item) ? list(item) : escapeHtml(item)}</li>`).join("")}</ul>`;
  return `<section><h1>${escapeHtml(s.h || s.k || meeting.code)}</h1>${s.q ? `<p>${escapeHtml(s.q)}</p>` : ""}${s.b || s.items || s.s ? list(s.b || s.items || s.s || []) : ""}${s.l && s.r ? [s.l, s.r].map((part) => `<h2>${escapeHtml(part.h)}</h2>${list(part.b)}`).join("") : ""}${s.ex || ""}${s.o ? list(s.o) + `<p>${s.a !== undefined && s.a >= 0 ? `Answer: ${String.fromCharCode(65 + s.a)}. ` : ""}${escapeHtml(s.e || "")}</p>` : ""}${s.t === "title" ? `<p>${escapeHtml(meeting.title)} — Beyond Medicine</p>` : ""}${s.t === "connect" ? "<p>Instagram: beyondmedicineresearch · TikTok: beyond.medicine.research</p>" : ""}${s.t === "whatsapp" ? "<p>Contact your mentor through portal messages for your cohort’s group invitation.</p>" : ""}${s.t === "thanks" ? "<p>Thank you! Any questions?</p>" : ""}</section>`;
}

function PlanningTimeline() {
  const [cohort, setCohort] = useState("0");
  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl">Cohort planning timeline</h2>
      <p className="rounded-lg bg-muted p-3 text-sm">
        Reference schedule supplied by the mentorship team for the 2026–27 program. These dates do
        not create course deadlines or calendar events. Check Coursework and Calendar for your
        assigned schedule.
      </p>
      <ResourceSelect
        label="Reference cohort"
        value={cohort}
        onChange={setCohort}
        items={curriculum.cohorts.map((c, i) => ({ id: String(i), label: `${c} 2026` }))}
      />
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className="border-b p-2 text-left">Milestone</th>
            <th className="border-b p-2 text-left">Reference date</th>
          </tr>
        </thead>
        <tbody>
          {curriculum.milestones.map(([label, , , dates]) => (
            <tr key={String(label)}>
              <td className="border-b p-2">{String(label)}</td>
              <td className="whitespace-nowrap border-b p-2">
                {new Date(`${(dates as string[])[Number(cohort)]}T12:00:00`).toLocaleDateString(
                  undefined,
                  { month: "short", day: "numeric", year: "numeric" },
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button asChild variant="outline" size="sm">
        <Link to="/portal/calendar">Open your calendar</Link>
      </Button>
    </div>
  );
}

function MentorHandbook({ data }: { data: Teaching }) {
  return (
    <div className="space-y-5">
      <h2 className="font-display text-xl">{data.guide.title}</h2>
      <p className="text-sm text-muted-foreground">{data.guide.lead}</p>
      <ResourceDocument html={data.guide.html} />
      <h3 className="font-display text-lg">Feedback comment bank</h3>
      <p className="text-sm text-muted-foreground">
        Adapt comments to the student’s actual work before sharing.
      </p>
      <div className="space-y-2">
        {data.comments.map((comment) => (
          <div
            key={comment}
            className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm"
          >
            <p>{comment}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void copyResource(`<p>${escapeHtml(comment)}</p>`)}
            >
              Copy
            </Button>
          </div>
        ))}
      </div>
      <h3 className="font-display text-lg">Message templates</h3>
      {data.messages.map(([title, message]) => (
        <details key={title} className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{title}</summary>
          <p className="my-3 whitespace-pre-wrap">{message}</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void copyResource(`<p>${escapeHtml(message)}</p>`)}
          >
            Copy message
          </Button>
        </details>
      ))}
    </div>
  );
}
