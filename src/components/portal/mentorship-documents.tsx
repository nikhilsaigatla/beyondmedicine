import {
  copyResource,
  documentText,
  downloadResource,
} from "@/lib/portal/mentorship/document-export";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import {
  curriculum,
  rubricReport,
  type ResourceTemplate,
  type Rubric,
} from "@/lib/portal/mentorship/materials";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Only reviewed, repository-owned curriculum HTML is rendered here. Student work
// and mentor comments always use React text nodes or Markdown without raw HTML.
export function ResourceDocument({ html }: { html: string }) {
  return <div className="research-document" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function TemplateActions({
  template,
  canTeach,
}: {
  template: ResourceTemplate;
  canTeach: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => void copyResource(template.html)}>
        Copy for Google Docs
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => downloadResource(template.name, template.html)}
      >
        Download document
      </Button>
      {canTeach && (
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          Use in a course
        </Button>
      )}
      {open && <TemplateAssignment template={template} close={() => setOpen(false)} />}
    </div>
  );
}

function TemplateAssignment({
  template,
  close,
}: {
  template: ResourceTemplate;
  close: () => void;
}) {
  const { data: me } = useCurrentUser();
  const qc = useQueryClient();
  const [courseId, setCourseId] = useState("");
  const [title, setTitle] = useState(template.name);
  const [due, setDue] = useState("");
  const courses = useQuery({
    queryKey: ["mentorship-author-courses", me?.user.id, me?.isOfficer],
    enabled: !!me,
    queryFn: async () => {
      let query = supabase.from("courses").select("id,title,mentor_id").order("title");
      if (!me?.isOfficer) query = query.eq("mentor_id", me!.user.id);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
  const create = useMutation({
    mutationFn: async () => {
      if (!courses.data?.some((course) => course.id === courseId))
        throw new Error("Select a course you manage.");
      if (!title.trim()) throw new Error("Enter an assignment title.");
      const link = new URL("/portal/courses", window.location.origin);
      link.search = new URLSearchParams({
        section: "resources",
        resource: "templates",
        item: template.id,
      }).toString();
      const { error } = await supabase.from("assignments").insert({
        course_id: courseId,
        title: title.trim(),
        description: `${template.desc}\n\n${documentText(template.html)}\n\nTemplate: ${link.href}`,
        due_date: due ? new Date(due).toISOString() : null,
        status: "hidden",
        submission_type: "either",
        resource_links: [link.href],
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void Promise.all(
        ["course-workspace-assignments", "mentor-assignments", "dashboard-coursework"].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      );
      toast.success("Draft assignment created. Review and publish it in Courses.");
      close();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Dialog
      open
      onOpenChange={(value) => {
        if (!value && !create.isPending) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Use this template in a course</DialogTitle>
          <DialogDescription>
            Create a hidden draft, then review and publish it from Assignments.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <label className="block text-sm">
            Course
            <select
              className="mt-1 w-full rounded-md border bg-background p-2"
              value={courseId}
              required
              onChange={(e) => setCourseId(e.target.value)}
            >
              <option value="">Select your course</option>
              {courses.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          {courses.isLoading && <p role="status">Loading courses…</p>}
          {courses.error && (
            <p role="alert" className="text-sm text-destructive">
              Could not load courses.{" "}
              <button type="button" className="underline" onClick={() => void courses.refetch()}>
                Retry
              </button>
            </p>
          )}
          {courses.isSuccess && !courses.data.length && (
            <p className="text-sm text-muted-foreground">
              You need a course assigned to you before creating coursework.
            </p>
          )}
          <label className="block text-sm">
            Title
            <Input
              value={title}
              maxLength={200}
              required
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            Due date (optional, your local time)
            <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <Button disabled={!courseId || create.isPending || !!courses.error}>
            {create.isPending ? "Creating…" : "Create draft assignment"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RubricTable({ rubric }: { rubric: Rubric }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[650px] border-collapse text-sm">
        <caption className="sr-only">{rubric.name}</caption>
        <thead>
          <tr>
            {["Criterion", ...rubric.levels].map((x) => (
              <th key={x} className="border bg-muted p-3 text-left">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rubric.rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, i) => (
                <td key={i} className="border p-3 align-top">
                  {i === 0 ? <strong>{cell}</strong> : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RubricAssessment({
  onApply,
}: {
  onApply: (report: { grade: string; feedback: string }) => void;
}) {
  const [rubricId, setRubricId] = useState(curriculum.rubrics[0].id);
  const rubric = curriculum.rubrics.find((r) => r.id === rubricId)!;
  return (
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">
        Assess with the research program rubric
      </summary>
      <label className="mt-3 block text-sm">
        Rubric
        <select
          value={rubricId}
          onChange={(e) => setRubricId(e.target.value)}
          className="mt-1 w-full rounded-md border bg-background p-2"
        >
          {curriculum.rubrics.map((r) => (
            <option value={r.id} key={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <RubricScoring key={rubricId} rubric={rubric} onApply={onApply} />
    </details>
  );
}

function RubricScoring({
  rubric,
  onApply,
}: {
  rubric: Rubric;
  onApply: (report: { grade: string; feedback: string }) => void;
}) {
  const [scores, setScores] = useState<number[]>(Array(rubric.rows.length).fill(0));
  const [comments, setComments] = useState<string[]>(Array(rubric.rows.length).fill(""));
  return (
    <div className="mt-3 space-y-3">
      <p className="text-xs text-muted-foreground">
        Read the submitted work, select each score, and add evidence. Applying fills the feedback
        draft; Save feedback publishes it.
      </p>
      {rubric.rows.map((row, i) => (
        <fieldset className="space-y-2 rounded-md bg-muted/40 p-3" key={row[0]}>
          <legend className="px-1 text-sm font-medium">{row[0]}</legend>
          <label className="block text-sm">
            <span className="sr-only">Score for {row[0]}</span>
            <select
              className="w-full rounded-md border bg-background p-2"
              value={scores[i]}
              onChange={(e) => setScores(scores.map((v, j) => (j === i ? +e.target.value : v)))}
            >
              <option value="0">Choose a score</option>
              {rubric.levels.map((level, j) => (
                <option value={4 - j} key={level}>
                  {level} — {row[j + 1]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            Evidence or next step
            <Textarea
              value={comments[i]}
              onChange={(e) => setComments(comments.map((v, j) => (j === i ? e.target.value : v)))}
            />
          </label>
        </fieldset>
      ))}
      <Button
        size="sm"
        variant="outline"
        disabled={scores.some((n) => !n)}
        onClick={() => {
          onApply(rubricReport(rubric, scores, comments));
          toast.success("Rubric applied to feedback draft. Review, then save.");
        }}
      >
        Apply to feedback draft
      </Button>
    </div>
  );
}
