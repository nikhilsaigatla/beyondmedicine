import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import type { CohortEvaluation } from "@/lib/portal/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function CohortEvaluations({
  applicationId,
  editable,
}: {
  applicationId: string;
  editable: boolean;
}) {
  const { data: me } = useCurrentUser();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    research_score: "",
    readiness_score: "",
    recommendation: "" as "" | CohortEvaluation["recommendation"],
    notes: "",
  });
  const initialized = useRef(false);
  const query = useQuery({
    queryKey: ["cohort-evaluations", applicationId, me?.user.id],
    enabled: !!me?.hasFullAccess,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cohort_evaluations")
        .select("*")
        .eq("application_id", applicationId)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    if (!query.isSuccess || initialized.current) return;
    initialized.current = true;
    const own = query.data.find((item) => item.reviewer_id === me?.user.id);
    if (own)
      setForm({
        research_score: String(own.research_score),
        readiness_score: String(own.readiness_score),
        recommendation: own.recommendation,
        notes: own.notes,
      });
  }, [query.isSuccess, query.data, me?.user.id]);
  return (
    <section className="space-y-3 border-t pt-4">
      <div>
        <h4 className="font-medium">Private reviewer evaluations</h4>
        <p className="text-xs text-muted-foreground">
          Visible to the assigned review committee and authorized officers. Applicants cannot read
          these notes. Final placement remains an officer decision.
        </p>
      </div>
      {query.isLoading && (
        <p role="status" className="text-sm">
          Loading evaluations…
        </p>
      )}
      {query.error && (
        <p role="alert" className="text-sm text-destructive">
          Could not load evaluations.{" "}
          <button className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      )}
      {query.data?.map((item) => (
        <article key={item.id} className="space-y-1 rounded-lg border bg-muted/30 p-3 text-sm">
          <p className="font-medium">
            {item.reviewer_id === me?.user.id ? "Your evaluation" : "Review committee evaluation"}
          </p>
          <p className="text-xs text-muted-foreground">
            Research {item.research_score}/5 · Readiness {item.readiness_score}/5 ·{" "}
            {item.recommendation.replaceAll("_", " ")}
          </p>
          <p className="whitespace-pre-wrap">{item.notes}</p>
        </article>
      ))}
      {query.isSuccess && !query.data.length && (
        <p className="text-sm text-muted-foreground">No evaluations have been submitted.</p>
      )}
      {editable && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!me || !form.recommendation) return;
            setBusy(true);
            void (async () => {
              try {
                const { error } = await supabase.from("cohort_evaluations").upsert(
                  {
                    application_id: applicationId,
                    reviewer_id: me.user.id,
                    research_score: Number(form.research_score),
                    readiness_score: Number(form.readiness_score),
                    recommendation: form.recommendation as CohortEvaluation["recommendation"],
                    notes: form.notes.trim(),
                  },
                  { onConflict: "application_id,reviewer_id" },
                );
                if (error) throw error;
                await qc.invalidateQueries({ queryKey: ["cohort-evaluations", applicationId] });
                toast.success("Evaluation saved");
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Could not save evaluation");
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              Research methods (1–5)
              <Input
                type="number"
                required
                min={1}
                max={5}
                value={form.research_score}
                onChange={(event) => setForm({ ...form, research_score: event.target.value })}
              />
            </label>
            <label className="block text-sm">
              Cohort readiness (1–5)
              <Input
                type="number"
                required
                min={1}
                max={5}
                value={form.readiness_score}
                onChange={(event) => setForm({ ...form, readiness_score: event.target.value })}
              />
            </label>
          </div>
          <label className="block space-y-1 text-sm">
            Recommendation
            <select
              required
              className="h-10 w-full rounded-md border bg-background px-3"
              value={form.recommendation}
              onChange={(event) =>
                setForm({
                  ...form,
                  recommendation: event.target.value as CohortEvaluation["recommendation"],
                })
              }
            >
              <option value="">Choose recommendation</option>
              <option value="ready">Ready</option>
              <option value="follow_up">Needs follow-up</option>
              <option value="not_ready">Not ready yet</option>
            </select>
          </label>
          <label className="block text-sm">
            Assessment notes
            <Textarea
              required
              maxLength={8000}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </label>
          <Button disabled={busy || query.isLoading || !!query.error}>
            {busy ? "Saving…" : "Save your evaluation"}
          </Button>
        </form>
      )}
    </section>
  );
}
