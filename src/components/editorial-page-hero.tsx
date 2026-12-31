export function EditorialPageHero({
  label,
  title,
  description,
}: {
  label: string;
  title: string;
  description: string;
}) {
  return (
    <header className="border-b border-border bg-cream bg-linear-to-br from-mist/70 to-cream">
      <div className="container-bm py-14 sm:py-20">
        <div className="max-w-4xl border-t border-primary/30 pt-6 motion-safe:animate-in motion-safe:fade-in-85 motion-safe:slide-in-from-bottom-2 motion-safe:duration-400 sm:pt-8">
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">{label}</p>
          <h1 className="mt-4 text-4xl leading-[1.08] text-balance text-ink sm:text-5xl lg:text-7xl">
            {title}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {description}
          </p>
        </div>
      </div>
    </header>
  );
}
