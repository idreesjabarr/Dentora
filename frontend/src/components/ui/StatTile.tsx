export function StatTile({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-hairline bg-soft/50 p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="mt-1.5 text-2xl font-medium tracking-tight text-ink ltr-numeric">{typeof value === "number" ? value.toLocaleString("en-US") : value}</p>
    </div>
  );
}
