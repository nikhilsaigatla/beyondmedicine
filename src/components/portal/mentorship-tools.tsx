import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { curriculum, makeGroups } from "@/lib/portal/mentorship/materials";

export function WorkshopTimer({ minutes = 5 }: { minutes?: number }) {
  const [duration, setDuration] = useState(minutes);
  const [left, setLeft] = useState(minutes * 60);
  const [deadline, setDeadline] = useState<number | null>(null);
  useEffect(() => {
    if (!deadline) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(remaining);
      if (!remaining) setDeadline(null);
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [deadline]);
  return (
    <section className="rounded-xl border bg-card p-4">
      <h3 className="font-medium">Workshop timer</h3>
      <div
        className="my-2 font-mono text-4xl tabular-nums"
        role="timer"
        aria-label={`${Math.floor(left / 60)} minutes ${left % 60} seconds remaining`}
      >
        {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
      </div>
      <p role="status" className="text-sm text-primary">
        {left === 0 ? "Time is up." : deadline ? "Running" : "Ready"}
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="text-xs">
          Minutes
          <Input
            className="w-20"
            type="number"
            min={1}
            max={120}
            value={duration}
            disabled={!!deadline}
            onChange={(e) => {
              const value = Math.max(1, Math.min(120, Number(e.target.value) || 1));
              setDuration(value);
              setLeft(value * 60);
            }}
          />
        </label>
        <Button
          size="sm"
          onClick={() => setDeadline(deadline ? null : Date.now() + (left || duration * 60) * 1000)}
        >
          {deadline ? "Pause" : "Start"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setDeadline(null);
            setLeft(duration * 60);
          }}
        >
          Reset
        </Button>
      </div>
    </section>
  );
}

const sources = [
  ["A study that surveyed 1,200 nurses about burnout during COVID-19", 0],
  ["A textbook chapter on the immune system", 1],
  ["A meta-analysis combining 30 trials of a diabetes drug", 1],
  ["A CDC dataset of 2022 vaccination rates by county", 0],
  ["A New York Times article about a new cancer study", 1],
  ["A case report describing one patient’s rare reaction to a drug", 0],
  ["An interview study with 20 teens about telehealth therapy", 0],
  ["An encyclopedia entry on Alzheimer’s disease", 1],
] as const;

export function MentorshipTools({ canTeach }: { canTeach: boolean }) {
  const [fields, setFields] = useState<string[]>([]);
  const [sourceIndex, setSourceIndex] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const source = sources[sourceIndex];
  const spin = () => {
    const medical =
      curriculum.medicalFields[Math.floor(Math.random() * curriculum.medicalFields.length)];
    const disciplines = [...curriculum.disciplines];
    const first = disciplines.splice(Math.floor(Math.random() * disciplines.length), 1)[0];
    setFields([medical, first, disciplines[Math.floor(Math.random() * disciplines.length)]]);
  };
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h3 className="font-medium">Field mashup</h3>
        <p className="text-sm text-muted-foreground">
          Connect medicine with two other disciplines. Write a focused research question that uses
          all three.
        </p>
        <div className="flex min-h-16 flex-wrap items-center gap-2" aria-live="polite">
          {fields.length ? (
            fields.map((f) => (
              <span
                key={f}
                className="rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-primary"
              >
                {f}
              </span>
            ))
          ) : (
            <span className="text-sm text-muted-foreground">Spin to choose three fields.</span>
          )}
        </div>
        <Button size="sm" onClick={spin}>
          Spin fields
        </Button>
      </section>
      <WorkshopTimer />
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h3 className="font-medium">
          Source sorter · {sourceIndex + 1}/{sources.length}
        </h3>
        <p className="text-sm">{source[0]}</p>
        <div className="flex gap-2">
          {["Primary", "Secondary"].map((label, i) => (
            <Button
              key={label}
              size="sm"
              variant={answer === i ? "default" : "outline"}
              onClick={() => setAnswer(i)}
            >
              {label}
            </Button>
          ))}
        </div>
        {answer !== null && (
          <p role="status" className="text-sm">
            {answer === source[1] ? "Correct." : "Try the other category."}{" "}
            {source[1] === 0
              ? "Primary sources report original data or observations."
              : "Secondary sources explain, summarize, or synthesize existing work."}
          </p>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setSourceIndex((sourceIndex + 1) % sources.length);
            setAnswer(null);
          }}
        >
          Next source →
        </Button>
      </section>
      {canTeach && <ClassroomGroups />}
    </div>
  );
}

function ClassroomGroups() {
  const [input, setInput] = useState("");
  const [size, setSize] = useState(3);
  const [groups, setGroups] = useState<string[][]>([]);
  const [picked, setPicked] = useState("");
  const [used, setUsed] = useState<number[]>([]);
  const names = input
    .split("\n")
    .map((n) => n.trim())
    .filter(Boolean);
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h3 className="font-medium">Groups and participation</h3>
      <label className="block text-sm">
        One name per line
        <Textarea
          value={input}
          maxLength={10000}
          onChange={(e) => {
            setInput(e.target.value);
            setUsed([]);
            setPicked("");
            setGroups([]);
          }}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Names stay in this page’s memory and clear when you leave.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">
          Group size
          <Input
            className="w-20"
            type="number"
            min={2}
            max={12}
            value={size}
            onChange={(e) => setSize(Math.max(2, Math.min(12, Math.floor(+e.target.value) || 2)))}
          />
        </label>
        <Button
          size="sm"
          disabled={!names.length}
          onClick={() => setGroups(makeGroups(names, size))}
        >
          Make groups
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!names.length}
          onClick={() => {
            const pool = names.map((_, i) => i).filter((i) => !used.includes(i));
            const available = pool.length ? pool : names.map((_, i) => i);
            const selected = available[Math.floor(Math.random() * available.length)];
            setPicked(names[selected]);
            setUsed(pool.length ? [...used, selected] : [selected]);
          }}
        >
          Pick a name
        </Button>
      </div>
      <p role="status" className="font-medium text-primary">
        {picked}
      </p>
      {groups.map((group, i) => (
        <p className="text-sm" key={i}>
          <strong>Group {i + 1}:</strong> {group.join(", ")}
        </p>
      ))}
    </section>
  );
}
