type DataCardProps = {
  label: string;
  value: string;
  helper?: string;
};

export function DataCard({ label, value, helper }: DataCardProps) {
  return (
    <article className="rounded-lg border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
      <p className="text-xs font-semibold uppercase text-foreground/50">
        {label}
      </p>
      <p className="mt-3 break-words text-lg font-semibold">{value}</p>
      {helper ? (
        <p className="mt-2 text-sm text-foreground/55">{helper}</p>
      ) : null}
    </article>
  );
}
