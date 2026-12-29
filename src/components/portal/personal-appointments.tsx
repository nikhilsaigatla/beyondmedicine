import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import type { PersonalAppointment } from "@/lib/portal/schema";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

const empty = {
  title: "",
  description: "",
  location: "",
  starts_at: "",
  ends_at: "",
  reminder_hours: "",
};
function localTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function PersonalAppointments() {
  const { data: me } = useCurrentUser();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ["personal-appointments", me?.user.id],
    enabled: !!me?.hasFullAccess,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("personal_appointments")
        .select("*")
        .eq("user_id", me!.user.id)
        .order("starts_at");
      if (error) throw error;
      return data;
    },
  });
  async function act(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["personal-appointments"] }),
        qc.invalidateQueries({ queryKey: ["portal-calendar"] }),
      ]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save appointment");
    } finally {
      setBusy(false);
    }
  }
  function edit(item: PersonalAppointment) {
    setEditing(item.id);
    setForm({
      ...item,
      starts_at: localTime(item.starts_at),
      ends_at: localTime(item.ends_at),
      reminder_hours: item.reminder_hours?.toString() || "",
    });
    setOpen(true);
  }
  const items = query.data || [];
  const currentPage = Math.min(page, Math.max(0, Math.ceil(items.length / 5) - 1));
  return (
    <Card id="personal-appointments" className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">Personal appointments</h2>
          <p className="text-sm text-muted-foreground">
            Private to your account, including from officers and mentors.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setForm(empty);
            setOpen(true);
          }}
        >
          New appointment
        </Button>
      </div>
      {query.isLoading && <p role="status">Loading appointments…</p>}
      {query.error && (
        <p role="alert" className="text-sm text-destructive">
          Could not load personal appointments.{" "}
          <button className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      )}
      {!query.isLoading && !query.error && !items.length && (
        <p className="text-sm text-muted-foreground">No personal appointments yet.</p>
      )}
      <ul className="divide-y">
        {items.slice(currentPage * 5, currentPage * 5 + 5).map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{item.title}</p>
              <p className="text-xs text-muted-foreground">
                {new Date(item.starts_at).toLocaleString()} · {item.location || "No location"}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => edit(item)}>
                Edit
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Delete this personal appointment?"))
                    void act(async () => {
                      const { error } = await supabase
                        .from("personal_appointments")
                        .delete()
                        .eq("id", item.id)
                        .eq("user_id", me!.user.id);
                      if (error) throw error;
                      toast.success("Appointment deleted");
                    });
                }}
              >
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {items.length > 5 && (
        <div className="flex items-center justify-between text-sm">
          <Button
            size="sm"
            variant="outline"
            disabled={!currentPage}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous
          </Button>
          <span>
            {currentPage + 1} / {Math.ceil(items.length / 5)}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={(currentPage + 1) * 5 >= items.length}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </Button>
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh_-_2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit appointment" : "New personal appointment"}</DialogTitle>
            <DialogDescription>
              Only you can see this appointment. Times use your device’s time zone.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void act(async () => {
                if (!me) throw new Error("Sign in first.");
                if (new Date(form.ends_at) <= new Date(form.starts_at))
                  throw new Error("End time must be after the start time.");
                const values = {
                  user_id: me.user.id,
                  title: form.title.trim(),
                  description: form.description,
                  location: form.location,
                  starts_at: new Date(form.starts_at).toISOString(),
                  ends_at: new Date(form.ends_at).toISOString(),
                  reminder_hours: form.reminder_hours ? Number(form.reminder_hours) : null,
                };
                const result = editing
                  ? await supabase
                      .from("personal_appointments")
                      .update(values)
                      .eq("id", editing)
                      .eq("user_id", me.user.id)
                  : await supabase.from("personal_appointments").insert(values);
                if (result.error) throw result.error;
                setOpen(false);
                toast.success("Personal appointment saved");
              });
            }}
          >
            <label className="block text-sm">
              Title
              <Input
                required
                maxLength={200}
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                Starts
                <Input
                  required
                  type="datetime-local"
                  value={form.starts_at}
                  onChange={(event) => setForm({ ...form, starts_at: event.target.value })}
                />
              </label>
              <label className="block text-sm">
                Ends
                <Input
                  required
                  type="datetime-local"
                  value={form.ends_at}
                  onChange={(event) => setForm({ ...form, ends_at: event.target.value })}
                />
              </label>
            </div>
            <label className="block text-sm">
              Location
              <Input
                maxLength={500}
                value={form.location}
                onChange={(event) => setForm({ ...form, location: event.target.value })}
              />
            </label>
            <label className="block text-sm">
              Notes
              <Textarea
                maxLength={4000}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </label>
            <label className="block text-sm">
              Additional reminder (hours before, optional)
              <Input
                type="number"
                min={1}
                max={720}
                value={form.reminder_hours}
                onChange={(event) => setForm({ ...form, reminder_hours: event.target.value })}
              />
            </label>
            <p className="text-xs text-muted-foreground">
              A one-day reminder follows your Events notification preferences. Calendar exports
              happen only when you choose Download calendar.
            </p>
            <Button disabled={busy}>{busy ? "Saving…" : "Save appointment"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
