import { CourseWork, CourseDiscussion } from "@/components/portal/course-work";
import { MentorshipResources } from "@/components/portal/mentorship-resources";
import {
  CourseAdministration,
  CourseDetailsEditor,
} from "@/components/portal/course-administration";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { z } from "zod";
import {
  ChevronLeft,
  ChevronRight,
  Inbox,
  BookOpen,
  ClipboardList,
  Eye,
  EyeOff,
  FileQuestion,
  FileText,
  GraduationCap,
  LibraryBig,
  MessagesSquare,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const courseSections = [
  "overview",
  "assignments",
  "quizzes",
  "discussions",
  "articles",
  "papers",
] as const;

type CourseSection = (typeof courseSections)[number];
type ContentKind = "assignment" | "quiz" | "discussion" | "article" | "paper";
type AssignmentStatus = "published" | "hidden";

const searchSchema = z.object({
  section: z
    .enum([...courseSections, "resources"])
    .optional()
    .catch("overview"),
  resource: z
    .enum(["sessions", "templates", "guides", "rubrics", "tools", "timeline", "teaching"])
    .optional()
    .catch(undefined),
  item: z.string().max(50).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/portal/courses")({
  validateSearch: (search) => searchSchema.parse(search),
  component: CoursesPage,
});

type Course = {
  id: string;
  mentor_id: string;
  cohort: string;
  title: string;
  description: string | null;
  created_at: string;
};

type CourseEnrollment = {
  id: string;
  course_id: string;
  student_id: string;
};

type Assignment = {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  created_at: string;
  status?: AssignmentStatus;
  resource_links?: string[];
  resource_paths?: string[];
  submission_type?: string;
};

type Submission = {
  id: string;
  assignment_id: string;
  student_id: string;
  content: string;
  feedback: string | null;
  grade: string | null;
  submitted_at: string;
};

type ProfileSummary = {
  id: string;
  full_name: string | null;
  email: string | null;
};

const sectionMeta: Record<
  CourseSection,
  { label: string; eyebrow: string; title: string; description: string; icon: typeof BookOpen }
> = {
  overview: {
    label: "Assigned Courses",
    eyebrow: "Course hub",
    title: "Assigned Courses",
    description: "Open a course to see its assignments, learning materials, and research work.",
    icon: LibraryBig,
  },
  assignments: {
    label: "Assignments",
    eyebrow: "Coursework",
    title: "Assignments",
    description: "Create and manage due dates, instructions, student submissions, and feedback.",
    icon: ClipboardList,
  },
  quizzes: {
    label: "Quizzes",
    eyebrow: "Checks for understanding",
    title: "Quiz Builder",
    description: "Draft short knowledge checks that can live inside a course assignment.",
    icon: FileQuestion,
  },
  discussions: {
    label: "Discussions",
    eyebrow: "Seminar prompts",
    title: "Discussion Boards",
    description: "Frame prompts for mentor-led debates, reading responses, and peer critique.",
    icon: MessagesSquare,
  },
  articles: {
    label: "Articles",
    eyebrow: "Learning library",
    title: "Articles",
    description: "Organize readings, explainers, and member-facing research education.",
    icon: FileText,
  },
  papers: {
    label: "Research Papers",
    eyebrow: "Research management",
    title: "Research Papers",
    description: "Track paper drafts, literature reviews, citations, and publication milestones.",
    icon: GraduationCap,
  },
};

const builderCopy: Record<
  ContentKind,
  {
    title: string;
    noun: string;
    prompt: string;
    bodyLabel: string;
    placeholder: string;
    template: string;
  }
> = {
  assignment: {
    title: "Create assignment",
    noun: "Assignment",
    prompt: "A structured deliverable with instructions, deadline, and optional submission.",
    bodyLabel: "Instructions",
    placeholder: "Describe the task, deliverables, rubric, and submission expectations.",
    template: "",
  },
  quiz: {
    title: "Create quiz",
    noun: "Quiz",
    prompt: "A quick check for research methods, readings, or mentor lesson content.",
    bodyLabel: "Questions",
    placeholder: "Question 1: ...\nA. ...\nB. ...\nCorrect answer: ...",
    template: "Quiz focus:\nQuestions:\nAnswer key:\nRetake policy:",
  },
  discussion: {
    title: "Create discussion",
    noun: "Discussion",
    prompt: "A guided thread for students to respond to literature or research dilemmas.",
    bodyLabel: "Discussion prompt",
    placeholder: "Prompt, response expectations, and peer reply instructions.",
    template: "Opening prompt:\nRequired evidence:\nReply requirement:\nFacilitation notes:",
  },
  article: {
    title: "Create article",
    noun: "Article",
    prompt: "A reading or explainer that students can complete before a meeting.",
    bodyLabel: "Article notes",
    placeholder: "Summary, reading link, questions to answer, and key terms.",
    template: "Reading link:\nSummary:\nKey terms:\nReflection questions:",
  },
  paper: {
    title: "Create paper milestone",
    noun: "Research Paper",
    prompt: "A paper-management checkpoint for abstracts, drafts, revisions, or submission prep.",
    bodyLabel: "Paper milestone",
    placeholder: "Milestone requirements, target journal/conference, and review checklist.",
    template: "Paper stage:\nDeliverable:\nCitation requirements:\nReview checklist:",
  },
};

const emptyCourseForm = { title: "", description: "" };
const emptyBuilderForm = {
  status: "hidden" as AssignmentStatus,
  course_id: "",
  title: "",
  description: "",
  due_date: "",
};

function formatDate(value: string | null) {
  if (!value) return "No due date";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message);
  }
  return "Unknown error";
}

function getContentKind(assignment: Assignment): ContentKind {
  const text = `${assignment.title}\n${assignment.description ?? ""}`.toLowerCase();
  if (text.includes("quiz")) return "quiz";
  if (text.includes("discussion")) return "discussion";
  if (text.includes("article") || text.includes("reading")) return "article";
  if (text.includes("paper") || text.includes("manuscript") || text.includes("draft"))
    return "paper";
  return "assignment";
}

function getAssignmentStatus(assignment: Assignment): AssignmentStatus {
  return assignment.status ?? "published";
}

function CoursesPage() {
  const search = Route.useSearch();
  if (search.section === "resources")
    return (
      <MentorshipResources
        key={`${search.resource}:${search.item}`}
        initialView={search.resource}
        initialItem={search.item}
      />
    );
  return <CourseWorkspace />;
}

function CourseWorkspace() {
  const { data: me } = useCurrentUser();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const activeSection: CourseSection =
    search.section === "resources" ? "overview" : (search.section ?? "overview");
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [courseForm, setCourseForm] = useState(emptyCourseForm);
  const [builderKind, setBuilderKind] = useState<ContentKind>("assignment");
  const [builderForm, setBuilderForm] = useState(emptyBuilderForm);
  const [dialog, setDialog] = useState<
    "course" | "content" | "edit" | "discussion" | "manage" | "details" | null
  >(null);

  const coursesQuery = useQuery({
    queryKey: ["courses-workspace", me?.user.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Course[];
    },
  });

  const assignmentsQuery = useQuery({
    queryKey: ["course-workspace-assignments", me?.user.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assignments")
        .select("*")
        .order("due_date", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return (data ?? []) as Assignment[];
    },
  });

  const enrollmentsQuery = useQuery({
    queryKey: ["course-workspace-enrollments", me?.user.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.from("course_enrollments").select("*");
      if (error) throw error;
      return (data ?? []) as CourseEnrollment[];
    },
  });

  const submissionsQuery = useQuery({
    queryKey: ["course-workspace-submissions", me?.user.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.from("submissions").select("*");
      if (error) throw error;
      return (data ?? []) as Submission[];
    },
  });

  const courses = useMemo(() => coursesQuery.data ?? [], [coursesQuery.data]);
  const canAuthor = !!(me?.isMentor || me?.isOfficer);
  const assignments = useMemo(() => {
    const items = assignmentsQuery.data ?? [];
    return canAuthor
      ? items
      : items.filter((assignment) => getAssignmentStatus(assignment) === "published");
  }, [assignmentsQuery.data, canAuthor]);
  const enrollments = useMemo(() => enrollmentsQuery.data ?? [], [enrollmentsQuery.data]);
  const visibleAssignmentIds = useMemo(
    () => new Set(assignments.map((assignment) => assignment.id)),
    [assignments],
  );
  const submissions = useMemo(
    () =>
      (submissionsQuery.data ?? []).filter((submission) =>
        visibleAssignmentIds.has(submission.assignment_id),
      ),
    [submissionsQuery.data, visibleAssignmentIds],
  );
  const mentorIds = useMemo(
    () => [...new Set(courses.map((course) => course.mentor_id))],
    [courses],
  );

  const mentorsQuery = useQuery({
    queryKey: ["course-workspace-mentors", mentorIds],
    enabled: mentorIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", mentorIds);
      if (error) throw error;
      return (data ?? []) as ProfileSummary[];
    },
  });

  const mentorById = useMemo(
    () => new Map((mentorsQuery.data ?? []).map((mentor) => [mentor.id, mentor])),
    [mentorsQuery.data],
  );

  const filteredCourses = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return courses;
    return courses.filter((course) => {
      const mentor = mentorById.get(course.mentor_id);
      return [course.title, course.description, mentor?.full_name, mentor?.email]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(normalized));
    });
  }, [courses, mentorById, query]);

  const selectedCourse = courses.find((course) => course.id === selectedCourseId) ?? courses[0];
  const canManageSelectedCourse =
    canAuthor && (!!me?.isOfficer || selectedCourse?.mentor_id === me?.user.id);
  const selectedCourseAssignments = selectedCourse
    ? assignments.filter((assignment) => assignment.course_id === selectedCourse.id)
    : [];
  const selectedCourseEnrollmentCount = selectedCourse
    ? enrollments.filter((enrollment) => enrollment.course_id === selectedCourse.id).length
    : 0;
  const myOpenItems = assignments.filter((assignment) => {
    if (getAssignmentStatus(assignment) !== "published") return false;
    const submitted = submissions.some(
      (submission) =>
        submission.assignment_id === assignment.id && submission.student_id === me?.user.id,
    );
    return !submitted;
  });
  const dashboardError =
    coursesQuery.error ??
    assignmentsQuery.error ??
    enrollmentsQuery.error ??
    submissionsQuery.error;

  const createCourseMutation = useMutation({
    mutationFn: async () => {
      if (!me) throw new Error("Sign in before creating a course.");
      const title = courseForm.title.trim();
      if (!title) throw new Error("Add a course title.");
      const { error } = await supabase.from("courses").insert({
        mentor_id: me.user.id,
        title,
        description: courseForm.description.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Course created");
      setDialog(null);
      setCourseForm(emptyCourseForm);
      qc.invalidateQueries({ queryKey: ["courses-workspace"] });
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const createContentMutation = useMutation({
    mutationFn: async () => {
      const courseId = builderForm.course_id || selectedCourse?.id;
      if (!courseId) throw new Error("Choose a course first.");
      const title = builderForm.title.trim();
      if (!title) throw new Error(`Add a ${builderCopy[builderKind].noun.toLowerCase()} title.`);
      const description = builderForm.description.trim();
      const copy = builderCopy[builderKind];
      const body = [
        builderKind === "assignment" ? null : `${copy.noun} workspace item`,
        description || copy.template,
      ]
        .filter(Boolean)
        .join("\n\n");
      const { error } = await supabase.from("assignments").insert({
        course_id: courseId,
        title: builderKind === "assignment" ? title : `${copy.noun}: ${title}`,
        description: body || null,
        due_date: builderForm.due_date ? new Date(builderForm.due_date).toISOString() : null,
        status: builderForm.status,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`${builderCopy[builderKind].noun} created`);
      setDialog(null);
      setBuilderForm((current) => ({ ...emptyBuilderForm, course_id: current.course_id }));
      qc.invalidateQueries({ queryKey: ["course-workspace-assignments"] });
      qc.invalidateQueries({ queryKey: ["dashboard-coursework"] });
      qc.invalidateQueries({ queryKey: ["mentor-assignments"] });
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const toggleAssignmentVisibilityMutation = useMutation({
    mutationFn: async (assignment: Assignment) => {
      const nextStatus: AssignmentStatus =
        getAssignmentStatus(assignment) === "published" ? "hidden" : "published";
      const { error } = await supabase
        .from("assignments")
        .update({ status: nextStatus })
        .eq("id", assignment.id);
      if (error) throw error;
      return nextStatus;
    },
    onSuccess: (nextStatus) => {
      toast.success(nextStatus === "hidden" ? "Assignment hidden" : "Assignment published");
      qc.invalidateQueries({ queryKey: ["course-workspace-assignments"] });
      qc.invalidateQueries({ queryKey: ["dashboard-coursework"] });
      qc.invalidateQueries({ queryKey: ["mentor-assignments"] });
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const deleteAssignmentMutation = useMutation({
    mutationFn: async (assignment: Assignment) => {
      const { error } = await supabase.from("assignments").delete().eq("id", assignment.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Assignment deleted");
      qc.invalidateQueries({ queryKey: ["course-workspace-assignments"] });
      qc.invalidateQueries({ queryKey: ["course-workspace-submissions"] });
      qc.invalidateQueries({ queryKey: ["dashboard-coursework"] });
      qc.invalidateQueries({ queryKey: ["dashboard-coursework-submissions"] });
      qc.invalidateQueries({ queryKey: ["mentor-assignments"] });
      qc.invalidateQueries({ queryKey: ["mentor-submissions"] });
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  function changeSection(section: CourseSection) {
    navigate({ to: "/portal/courses", search: { section } });
  }

  function chooseCourse(courseId: string) {
    setSelectedCourseId(courseId);
    setBuilderForm((current) => ({ ...current, course_id: courseId }));
  }

  function startBuilder(kind: ContentKind, courseId?: string) {
    setDialog("content");
    setBuilderKind(kind);
    setBuilderForm((current) => ({
      ...current,
      course_id: courseId ?? selectedCourse?.id ?? current.course_id,
      description: current.description || builderCopy[kind].template,
    }));
    const targetSection: CourseSection =
      kind === "assignment"
        ? "assignments"
        : kind === "quiz"
          ? "quizzes"
          : kind === "discussion"
            ? "discussions"
            : kind === "article"
              ? "articles"
              : "papers";
    changeSection(targetSection);
  }

  function confirmDeleteAssignment(assignment: Assignment) {
    const submitted = submissions.filter(
      (submission) => submission.assignment_id === assignment.id,
    ).length;
    const message =
      submitted > 0
        ? `Delete "${assignment.title}" and ${submitted} submission${
            submitted === 1 ? "" : "s"
          }? This cannot be undone.`
        : `Delete "${assignment.title}"? This cannot be undone.`;
    if (window.confirm(message)) deleteAssignmentMutation.mutate(assignment);
  }

  return (
    <div className="mx-auto flex h-full min-h-0 max-w-7xl flex-col gap-3" data-course-workspace>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl text-ink">Courses</h1>
            <p className="text-xs text-muted-foreground">
              {courses.length} courses · {assignments.length} learning items · {myOpenItems.length}{" "}
              open
            </p>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <select
            aria-label="Selected course"
            className="h-9 min-w-0 max-w-52 rounded-lg border bg-background px-3 text-sm"
            value={selectedCourse?.id ?? ""}
            onChange={(event) => chooseCourse(event.target.value)}
          >
            {!courses.length && <option value="">No courses assigned</option>}
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
          <Select
            value=""
            onValueChange={(action) => {
              if (action === "content")
                startBuilder(
                  activeSection === "quizzes"
                    ? "quiz"
                    : activeSection === "discussions"
                      ? "discussion"
                      : activeSection === "articles"
                        ? "article"
                        : activeSection === "papers"
                          ? "paper"
                          : "assignment",
                );
              else setDialog(action as typeof dialog);
            }}
          >
            <SelectTrigger className="h-9 w-28">
              <SelectValue placeholder="Actions" />
            </SelectTrigger>
            <SelectContent>
              {selectedCourse && <SelectItem value="details">Course details</SelectItem>}
              {selectedCourse && <SelectItem value="discussion">Course conversations</SelectItem>}
              {canManageSelectedCourse && (
                <SelectItem value="content">Create learning item</SelectItem>
              )}
              {canManageSelectedCourse && <SelectItem value="edit">Edit course</SelectItem>}
              {canAuthor && <SelectItem value="course">Create a course</SelectItem>}
              {me?.isOfficer && <SelectItem value="manage">Manage enrollments</SelectItem>}
            </SelectContent>
          </Select>
        </div>
      </header>
      {dashboardError && (
        <div
          role="alert"
          className="shrink-0 rounded-lg border border-destructive/30 p-2 text-sm text-destructive"
        >
          Could not load courses: {getErrorMessage(dashboardError)}{" "}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void qc.invalidateQueries({ queryKey: ["courses-workspace"] })}
          >
            Retry
          </Button>
        </div>
      )}
      <nav
        aria-label="Course sections"
        className="flex shrink-0 gap-1 overflow-x-auto rounded-xl border bg-background p-1"
      >
        {courseSections.map((section) => {
          const Icon = sectionMeta[section].icon;
          return (
            <button
              key={section}
              type="button"
              aria-current={activeSection === section ? "page" : undefined}
              onClick={() => changeSection(section)}
              className={cn(
                "flex min-w-max flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                activeSection === section
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              <Icon className="h-4 w-4" />
              {section === "overview" ? "My courses" : sectionMeta[section].label}
            </button>
          );
        })}
      </nav>
      {activeSection === "overview" ? (
        <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card className="flex min-h-0 flex-col overflow-hidden">
            <div className="shrink-0 border-b p-3">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label="Search courses"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="h-10 pl-9"
                  placeholder="Find a course or mentor…"
                />
              </div>
            </div>
            {coursesQuery.isPending ? (
              <p role="status" className="p-5 text-sm">
                Loading your courses…
              </p>
            ) : (
              <ViewportList
                key={query}
                items={filteredCourses}
                empty="No courses match. Your assigned courses will appear here."
                renderItem={(course) => (
                  <button
                    type="button"
                    aria-pressed={selectedCourse?.id === course.id}
                    onClick={() => chooseCourse(course.id)}
                    className={cn(
                      "flex h-20 w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors",
                      selectedCourse?.id === course.id
                        ? "border-primary bg-primary/5"
                        : "border-transparent hover:bg-muted",
                    )}
                  >
                    <BookOpen className="h-5 w-5 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{course.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {mentorById.get(course.mentor_id)?.full_name || "Assigned mentor"} ·{" "}
                        {course.cohort}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {assignments.filter((item) => item.course_id === course.id).length} learning
                        items
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </button>
                )}
              />
            )}
            <div className="shrink-0 border-t p-3 md:hidden">
              <Button
                className="w-full"
                disabled={!selectedCourse}
                onClick={() => setDialog("details")}
              >
                Open selected course
              </Button>
            </div>
          </Card>
          <div className="hidden min-h-0 md:flex">
            <CourseSummary
              course={selectedCourse}
              mentor={selectedCourse ? mentorById.get(selectedCourse.mentor_id) : undefined}
              assignments={selectedCourseAssignments}
              enrollmentCount={selectedCourseEnrollmentCount}
              onSection={changeSection}
              onConversation={() => setDialog("discussion")}
            />
          </div>
        </div>
      ) : (
        <LearningWorkspace
          key={activeSection + selectedCourse?.id}
          kind={
            activeSection === "quizzes"
              ? "quiz"
              : activeSection === "discussions"
                ? "discussion"
                : activeSection === "articles"
                  ? "article"
                  : activeSection === "papers"
                    ? "paper"
                    : "assignment"
          }
          course={selectedCourse}
          assignments={selectedCourseAssignments}
          submissions={submissions}
          canManage={canManageSelectedCourse}
          onCreate={() =>
            startBuilder(
              activeSection === "quizzes"
                ? "quiz"
                : activeSection === "discussions"
                  ? "discussion"
                  : activeSection === "articles"
                    ? "article"
                    : activeSection === "papers"
                      ? "paper"
                      : "assignment",
            )
          }
          onVisibility={(assignment) => toggleAssignmentVisibilityMutation.mutate(assignment)}
          onDelete={confirmDeleteAssignment}
          busy={toggleAssignmentVisibilityMutation.isPending || deleteAssignmentMutation.isPending}
        />
      )}

      <WorkspaceDialog
        title={
          dialog === "course"
            ? "Create a course"
            : dialog === "content"
              ? builderCopy[builderKind].title
              : dialog === "edit"
                ? "Edit course"
                : dialog === "manage"
                  ? "Course membership"
                  : dialog === "discussion"
                    ? "Course conversations"
                    : selectedCourse?.title || "Course details"
        }
        open={!!dialog}
        onClose={() => setDialog(null)}
      >
        {dialog === "details" && (
          <div className="h-[min(65dvh,500px)]">
            <CourseSummary
              course={selectedCourse}
              mentor={selectedCourse ? mentorById.get(selectedCourse.mentor_id) : undefined}
              assignments={selectedCourseAssignments}
              enrollmentCount={selectedCourseEnrollmentCount}
              onSection={(section) => {
                changeSection(section);
                setDialog(null);
              }}
              onConversation={() => setDialog("discussion")}
            />
          </div>
        )}
        {dialog === "edit" && selectedCourse && canManageSelectedCourse && (
          <CourseDetailsEditor key={selectedCourse.id} course={selectedCourse} />
        )}
        {dialog === "discussion" && selectedCourse && (
          <CourseDiscussion
            key={selectedCourse.id}
            courseId={selectedCourse.id}
            canManage={canManageSelectedCourse}
          />
        )}
        {dialog === "manage" && me?.isOfficer && <CourseAdministration />}
        {dialog === "course" && canAuthor && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              createCourseMutation.mutate();
            }}
          >
            <label className="block space-y-1 text-sm">
              Course title
              <Input
                required
                value={courseForm.title}
                onChange={(event) =>
                  setCourseForm((current) => ({ ...current, title: event.target.value }))
                }
              />
            </label>
            <label className="block space-y-1 text-sm">
              Description
              <Textarea
                rows={4}
                value={courseForm.description}
                onChange={(event) =>
                  setCourseForm((current) => ({ ...current, description: event.target.value }))
                }
              />
            </label>
            <Button disabled={createCourseMutation.isPending}>
              {createCourseMutation.isPending ? "Creating…" : "Create course"}
            </Button>
          </form>
        )}
        {dialog === "content" && canManageSelectedCourse && (
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              createContentMutation.mutate();
            }}
          >
            <label className="block space-y-1 text-sm">
              Item type
              <select
                className="h-10 w-full rounded-md border bg-background px-3"
                value={builderKind}
                onChange={(event) => setBuilderKind(event.target.value as ContentKind)}
              >
                {(Object.keys(builderCopy) as ContentKind[]).map((kind) => (
                  <option key={kind} value={kind}>
                    {builderCopy[kind].noun}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              Course
              <select
                required
                className="h-10 w-full rounded-md border bg-background px-3"
                value={builderForm.course_id || selectedCourse?.id || ""}
                onChange={(event) =>
                  setBuilderForm((current) => ({ ...current, course_id: event.target.value }))
                }
              >
                {courses
                  .filter((course) => me?.isOfficer || course.mentor_id === me?.user.id)
                  .map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm sm:col-span-2">
              Title
              <Input
                required
                value={builderForm.title}
                onChange={(event) =>
                  setBuilderForm((current) => ({ ...current, title: event.target.value }))
                }
              />
            </label>
            <label className="block space-y-1 text-sm">
              Due date
              <Input
                type="datetime-local"
                value={builderForm.due_date}
                onChange={(event) =>
                  setBuilderForm((current) => ({ ...current, due_date: event.target.value }))
                }
              />
            </label>
            <label className="block space-y-1 text-sm">
              Publication
              <select
                className="h-10 w-full rounded-md border bg-background px-3"
                value={builderForm.status}
                onChange={(event) =>
                  setBuilderForm((current) => ({
                    ...current,
                    status: event.target.value as AssignmentStatus,
                  }))
                }
              >
                <option value="hidden">Draft</option>
                <option value="published">Published</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm sm:col-span-2">
              {builderCopy[builderKind].bodyLabel}
              <Textarea
                rows={4}
                value={builderForm.description}
                placeholder={builderCopy[builderKind].placeholder}
                onChange={(event) =>
                  setBuilderForm((current) => ({ ...current, description: event.target.value }))
                }
              />
            </label>
            <Button disabled={createContentMutation.isPending}>
              {createContentMutation.isPending
                ? "Creating…"
                : "Create " + builderCopy[builderKind].noun.toLowerCase()}
            </Button>
          </form>
        )}
      </WorkspaceDialog>
    </div>
  );
}

function WorkspaceDialog({
  title,
  open,
  onClose,
  children,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent className="flex max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-3xl flex-col overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b p-4 pr-12">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            View and manage the selected course content.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

function ViewportList<T extends { id: string }>({
  items,
  renderItem,
  empty,
}: {
  items: T[];
  renderItem: (item: T) => React.ReactNode;
  empty: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [capacity, setCapacity] = useState(3);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setCapacity(Math.max(1, Math.floor(entry.contentRect.height / 88))),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const pageCount = Math.max(1, Math.ceil(items.length / capacity));
  const currentPage = Math.min(page, pageCount - 1);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={ref} className="min-h-0 flex-1 overflow-y-auto p-2">
        <div className="space-y-2">
          {items.slice(currentPage * capacity, (currentPage + 1) * capacity).map((item) => (
            <div key={item.id}>{renderItem(item)}</div>
          ))}
        </div>
        {!items.length && (
          <div className="grid h-full place-items-center p-4 text-center text-sm text-muted-foreground">
            <div>
              <Inbox className="mx-auto mb-3 h-8 w-8 opacity-40" />
              {empty}
            </div>
          </div>
        )}
      </div>
      <div className="flex h-12 shrink-0 items-center justify-between border-t px-3 text-xs text-muted-foreground">
        <span>
          {items.length} items · {currentPage + 1} / {pageCount}
        </span>
        <div className="flex gap-1">
          <Button
            aria-label="Previous page"
            size="sm"
            variant="ghost"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            aria-label="Next page"
            size="sm"
            variant="ghost"
            disabled={currentPage === pageCount - 1}
            onClick={() => setPage(currentPage + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function CourseSummary({
  course,
  mentor,
  assignments,
  enrollmentCount,
  onSection,
  onConversation,
}: {
  course?: Course;
  mentor?: ProfileSummary;
  assignments: Assignment[];
  enrollmentCount: number;
  onSection: (section: CourseSection) => void;
  onConversation: () => void;
}) {
  if (!course)
    return (
      <Card className="grid h-full w-full place-items-center p-6 text-center text-sm text-muted-foreground">
        Select a course to explore its workspace.
      </Card>
    );
  return (
    <Card className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      <div className="shrink-0 border-b p-4">
        <Badge variant="secondary">{course.cohort} cohort</Badge>
        <h2 className="mt-2 truncate font-display text-xl">{course.title}</h2>
        <p className="text-xs text-muted-foreground">
          {mentor?.full_name || "Assigned mentor"} · {enrollmentCount} members ·{" "}
          {assignments.length} items
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <p className="whitespace-pre-wrap text-sm text-muted-foreground">
          {course.description ||
            "Your learning materials, coursework, and conversations in one place."}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {courseSections
            .filter((section) => section !== "overview")
            .map((section) => {
              const Icon = sectionMeta[section].icon;
              return (
                <Button
                  key={section}
                  variant="outline"
                  className="justify-start gap-2"
                  onClick={() => onSection(section)}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate text-xs">{sectionMeta[section].label}</span>
                </Button>
              );
            })}
        </div>
      </div>
      <div className="shrink-0 border-t p-3">
        <Button className="w-full gap-2" variant="outline" onClick={onConversation}>
          <MessagesSquare className="h-4 w-4" />
          Course conversations
        </Button>
      </div>
    </Card>
  );
}

function LearningWorkspace({
  kind,
  course,
  assignments,
  submissions,
  canManage,
  onCreate,
  onVisibility,
  onDelete,
  busy,
}: {
  kind: ContentKind;
  course?: Course;
  assignments: Assignment[];
  submissions: Submission[];
  canManage: boolean;
  onCreate: () => void;
  onVisibility: (assignment: Assignment) => void;
  onDelete: (assignment: Assignment) => void;
  busy: boolean;
}) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [view, setView] = useState("instructions");
  const items = assignments.filter(
    (assignment) =>
      getContentKind(assignment) === kind &&
      (assignment.title + " " + (assignment.description || ""))
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const selected = items.find((assignment) => assignment.id === selectedId) ?? items[0];
  const detail = selected ? (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{builderCopy[kind].noun}</Badge>
          <Badge variant="secondary">
            {getAssignmentStatus(selected) === "hidden" ? "Draft" : "Published"}
          </Badge>
        </div>
        <h2 className="mt-2 truncate font-display text-xl" title={selected.title}>
          {selected.title}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {formatDate(selected.due_date)} ·{" "}
          {submissions.filter((submission) => submission.assignment_id === selected.id).length}{" "}
          submitted
        </p>
      </div>
      <Tabs value={view} onValueChange={setView} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="m-3 shrink-0 self-start">
          <TabsTrigger value="instructions">Instructions</TabsTrigger>
          <TabsTrigger value="work">{canManage ? "Review & edit" : "Your work"}</TabsTrigger>
        </TabsList>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
          <TabsContent value="instructions" className="mt-0">
            <div className="space-y-3 break-words text-sm leading-relaxed [&_a]:text-primary [&_a]:underline">
              <ReactMarkdown>{selected.description || "No additional instructions."}</ReactMarkdown>
            </div>
          </TabsContent>
          <TabsContent value="work" className="mt-0">
            <CourseWork
              key={selected.id + selected.description + selected.due_date}
              assignment={selected}
              canManage={canManage}
            />
          </TabsContent>
        </div>
      </Tabs>
      {canManage && (
        <div className="flex shrink-0 justify-between gap-2 border-t p-3">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => onVisibility(selected)}
          >
            {getAssignmentStatus(selected) === "published" ? (
              <EyeOff className="mr-2 h-4 w-4" />
            ) : (
              <Eye className="mr-2 h-4 w-4" />
            )}
            {getAssignmentStatus(selected) === "published" ? "Hide" : "Publish"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive"
            disabled={busy}
            onClick={() => onDelete(selected)}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Delete
          </Button>
        </div>
      )}
    </div>
  ) : (
    <div className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground">
      Choose an item to read its instructions and open your work.
    </div>
  );
  return (
    <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[minmax(220px,.85fr)_minmax(0,1.3fr)]">
      <Card className="flex min-h-0 flex-col overflow-hidden">
        <div className="shrink-0 space-y-3 border-b p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="truncate text-sm font-semibold">{course?.title || "Learning items"}</h2>
            {canManage && (
              <Button size="sm" className="gap-1" onClick={onCreate}>
                <Plus className="h-4 w-4" />
                New
              </Button>
            )}
          </div>
          <Input
            aria-label="Search learning items"
            className="h-9"
            placeholder={"Search " + builderCopy[kind].noun.toLowerCase() + "…"}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <ViewportList
          key={search}
          items={items}
          empty={"No " + builderCopy[kind].noun.toLowerCase() + " items in this course yet."}
          renderItem={(assignment) => (
            <button
              type="button"
              aria-pressed={selected?.id === assignment.id}
              onClick={() => {
                setSelectedId(assignment.id);
                setView("instructions");
                setMobileOpen(window.matchMedia("(max-width: 767px)").matches);
              }}
              className={cn(
                "flex h-20 w-full items-center gap-3 rounded-lg border p-3 text-left",
                selected?.id === assignment.id
                  ? "border-primary bg-primary/5"
                  : "border-transparent hover:bg-muted",
              )}
            >
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{assignment.title}</span>
                <span className="mt-1 block truncate text-xs text-muted-foreground">
                  {formatDate(assignment.due_date)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {getAssignmentStatus(assignment) === "hidden" ? "Draft" : "Published"}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0" />
            </button>
          )}
        />
      </Card>
      <Card className="hidden min-h-0 overflow-hidden md:block">{detail}</Card>
      <WorkspaceDialog
        title={selected?.title || "Learning item"}
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
      >
        <div className="h-[min(70dvh,600px)]">{detail}</div>
      </WorkspaceDialog>
    </div>
  );
}
