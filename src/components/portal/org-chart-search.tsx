import { Search, X } from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { OrgChartAvatar } from "@/components/portal/org-chart-member";
import { Input } from "@/components/ui/input";
import { getOrgChartView, searchOrgChart, type OrgChartNode } from "@/lib/portal/org-chart";
import { cn } from "@/lib/utils";

export function OrgChartSearch({
  entries,
  byId,
  onSelect,
}: {
  entries: OrgChartNode[];
  byId: ReadonlyMap<string, OrgChartNode>;
  onSelect: (entry: OrgChartNode) => void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = useMemo(() => searchOrgChart(entries, query), [entries, query]);
  const results = matches.slice(0, 12);
  const current = results[active];
  const showResults = open && Boolean(query.trim());

  function select(entry: OrgChartNode) {
    setQuery("");
    setOpen(false);
    setActive(-1);
    onSelect(entry);
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && showResults) {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
      return;
    }
    if ((event.key !== "ArrowDown" && event.key !== "ArrowUp") || !results.length) return;
    event.preventDefault();
    const last = results.length - 1;
    const next =
      event.key === "ArrowDown"
        ? !showResults || active >= last
          ? 0
          : active + 1
        : !showResults || active <= 0
          ? last
          : active - 1;
    setOpen(true);
    setActive(next);
    requestAnimationFrame(() =>
      document.getElementById(`${id}-option-${next}`)?.scrollIntoView({
        block: "nearest",
      }),
    );
  }

  return (
    <form
      role="search"
      aria-label="Search org chart"
      className="relative z-30 mb-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (showResults && results.length) select(current ?? results[0]);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setActive(-1);
        }
      }}
    >
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={inputRef}
          role="combobox"
          aria-label="Find a member or role in the org chart"
          aria-autocomplete="list"
          aria-expanded={showResults}
          aria-controls={showResults ? `${id}-results` : undefined}
          aria-activedescendant={showResults && current ? `${id}-option-${active}` : undefined}
          className="h-11 rounded-xl bg-background pe-12 ps-10 text-base sm:text-sm"
          autoComplete="off"
          placeholder="Search members or roles"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={navigate}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear org chart search"
            className="absolute inset-y-0 end-0 grid w-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => {
              setQuery("");
              setActive(-1);
              inputRef.current?.focus();
            }}
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>
      {showResults && (
        <div className="absolute inset-x-0 top-full mt-1 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg">
          <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
            {matches.length
              ? `${matches.length} ${matches.length === 1 ? "match" : "matches"}${matches.length > results.length ? " · First 12 shown" : ""}`
              : "No matching members or roles. Try another name or title."}
          </p>
          <ul
            id={`${id}-results`}
            role="listbox"
            aria-label="Org chart matches"
            className="max-h-[min(50dvh,22rem)] overflow-y-auto overscroll-contain"
          >
            {results.map((entry, index) => {
              const title = entry.lead_title ?? entry.title;
              const path = getOrgChartView(byId, entry.id, 2)
                .trail.slice(0, -1)
                .map((ancestor) =>
                  ancestor.kind === "mentor"
                    ? (ancestor.member_name ?? ancestor.title)
                    : ancestor.title,
                );
              return (
                <li key={entry.id} role="presentation">
                  <button
                    type="button"
                    id={`${id}-option-${index}`}
                    role="option"
                    aria-selected={index === active}
                    tabIndex={-1}
                    className={cn(
                      "flex w-full items-center gap-2.5 px-3 py-2.5 text-start hover:bg-muted",
                      index === active && "bg-muted",
                    )}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => select(entry)}
                  >
                    {entry.member_name && (
                      <OrgChartAvatar name={entry.member_name} photo={entry.avatar_url} />
                    )}
                    <span className="min-w-0 wrap-break-word">
                      <span className="block text-sm font-medium">
                        {entry.member_name || title}
                      </span>
                      {(entry.member_name || entry.lead_title || path.length > 0) && (
                        <span className="block text-xs text-muted-foreground">
                          {[...path, entry.member_name && title, entry.lead_title && entry.title]
                            .filter(Boolean)
                            .join(" / ")}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </form>
  );
}
