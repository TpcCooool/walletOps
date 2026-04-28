type EmptyStateProps = {
  title: string;
};

export function EmptyState({ title }: EmptyStateProps) {
  return (
    <section className="rounded-lg border border-dashed border-black/20 bg-white px-5 py-12 text-center shadow-sm dark:border-white/20 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-2xl text-sm text-foreground/60">
        This route is intentionally scaffolded so data fetching, filters, and
        tables can be added without changing the project structure.
      </p>
    </section>
  );
}
