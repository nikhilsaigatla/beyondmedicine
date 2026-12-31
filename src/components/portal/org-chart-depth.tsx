import * as Slider from "@radix-ui/react-slider";
import { ORG_CHART_DEPTHS } from "@/lib/portal/org-chart";
import { cn } from "@/lib/utils";

export function OrgChartDepth({
  value,
  onChange,
}: {
  value: number;
  onChange: (depth: number) => void;
}) {
  function range(vertical: boolean) {
    return (
      <Slider.Root
        value={[value]}
        min={0}
        max={ORG_CHART_DEPTHS.length - 1}
        step={1}
        orientation={vertical ? "vertical" : "horizontal"}
        inverted={vertical}
        onValueChange={([depth]) => onChange(depth)}
        className={cn(
          "relative flex touch-none items-center justify-center select-none",
          vertical ? "h-[10.625rem] w-7 flex-col" : "h-5 w-full px-2",
        )}
      >
        <Slider.Track
          className={cn(
            "relative grow overflow-hidden rounded-full bg-primary/15",
            vertical ? "w-1.5 bg-linear-to-b from-primary/10 to-primary/35" : "h-1.5",
          )}
        >
          <Slider.Range
            className={cn("absolute rounded-full bg-primary", vertical ? "w-full" : "h-full")}
          />
        </Slider.Track>
        <Slider.Thumb
          aria-label="Hierarchy depth"
          aria-valuetext={`Level ${value}: ${ORG_CHART_DEPTHS[value]}`}
          className="block size-4 rounded-full border-[3px] border-primary bg-background shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
      </Slider.Root>
    );
  }

  function stops(compact: boolean) {
    return ORG_CHART_DEPTHS.map((label, depth) => (
      <button
        key={label}
        type="button"
        aria-label={`Level ${depth}: ${label}`}
        aria-pressed={value === depth}
        onClick={() => onChange(depth)}
        className={cn(
          "flex min-w-0 cursor-pointer items-center rounded-md font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          compact ? "h-7 justify-center text-xs" : "h-8 gap-2 px-1.5 text-start text-[0.7rem]",
          value === depth
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <span className={cn("font-mono tabular-nums", !compact && "opacity-75")}>{depth}</span>
        {!compact && <span>{label}</span>}
      </button>
    ));
  }

  return (
    <aside
      aria-label="Iceberg depth"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] start-4 end-24 z-20 rounded-xl border border-border bg-background/95 px-3 py-2 shadow-lg backdrop-blur lg:inset-auto lg:end-5 lg:top-1/2 lg:w-44 lg:-translate-y-1/2 lg:p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
        <h2 className="font-semibold text-ink">Iceberg depth</h2>
        <span className="text-muted-foreground lg:hidden">{ORG_CHART_DEPTHS[value]}</span>
      </div>
      <div className="mt-1 lg:hidden">
        {range(false)}
        <div className="mt-1 grid grid-cols-5 gap-1">{stops(true)}</div>
      </div>
      <div className="relative mt-1 hidden items-center lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-2/5 border-t border-dashed border-primary/25"
        />
        {range(true)}
        <div className="relative grid h-48 min-w-0 flex-1 grid-rows-[repeat(5,1fr)] items-center ps-1">
          {stops(false)}
        </div>
      </div>
    </aside>
  );
}
