export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[2px] border border-cv-line/70 bg-cv-bg p-3">
      <dt className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{label}</dt>
      <dd className="mt-1 font-mono text-sm tabular-nums text-cv-text">{value}</dd>
    </div>
  );
}
