import { api, GlossaryItem, Meta } from "@/lib/api";
import { tone } from "@/lib/format";

export function Panel({ title, right, children, className = "" }:
  { title?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bg-panel border border-line rounded-md ${className}`}>
      {(title || right) && (
        <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-2">
          {title && <h2 className="label">{title}</h2>}
          {right}
        </div>
      )}
      <div className="px-4 pb-4">{children}</div>
    </section>
  );
}

/** Every data panel shows where its numbers came from and when. */
export function Source({ meta, extra }: { meta: Meta; extra?: string }) {
  return (
    <p className="mt-3 text-[11px] text-ink-3 leading-relaxed">
      Source: {meta.source}. Updated {meta.updated?.slice(0, 10)} (through {meta.current_season} week {meta.current_week}).
      {extra ? ` ${extra}` : ""}
    </p>
  );
}

async function glossaryMap() {
  const g = await api<GlossaryItem[]>("/api/glossary");
  return Object.fromEntries(g.data.map((x) => [x.key, x]));
}

/** A stat name with a hover definition pulled from the glossary. */
export async function Term({ k, children }: { k: string; children?: React.ReactNode }) {
  const g = (await glossaryMap())[k];
  if (!g) return <>{children}</>;
  return (
    <span className="relative group cursor-help border-b border-dotted border-ink-3" tabIndex={0}>
      {children ?? g.name}
      <span role="tooltip"
        className="pointer-events-none absolute left-0 top-full z-40 mt-1 hidden w-64 rounded border border-line bg-bg p-2 text-left text-xs font-normal normal-case tracking-normal text-ink-2 shadow-xl group-hover:block group-focus:block">
        <b className="text-ink">{g.name}.</b> {g.short}
      </span>
    </span>
  );
}

/** Rating with its 80% interval drawn as a band behind the point. */
export function RatingBar({ value, lo, hi, width = 120 }: { value: number; lo: number; hi: number; width?: number }) {
  const x = (v: number) => (v / 100) * width;
  return (
    <svg width={width} height={12} role="img" aria-label={`Rating ${Math.round(value)}, range ${Math.round(lo)} to ${Math.round(hi)}`}>
      <rect x={0} y={5} width={width} height={2} fill="var(--color-line)" />
      <rect x={x(lo)} y={3} width={Math.max(x(hi) - x(lo), 2)} height={6} rx={3} fill={tone(value)} opacity={0.25} />
      <circle cx={x(value)} cy={6} r={4} fill={tone(value)} />
    </svg>
  );
}

export function Stat({ label, value, sub, k }: { label: string; value: React.ReactNode; sub?: React.ReactNode; k?: string }) {
  return (
    <div className="min-w-0">
      <div className="label">{k ? <Term k={k}>{label}</Term> : label}</div>
      <div className="num text-2xl mt-1">{value}</div>
      {sub && <div className="text-xs text-ink-3 mt-0.5">{sub}</div>}
    </div>
  );
}

export function SeasonPicker({ seasons, current, base }: { seasons: number[]; current: number; base: string }) {
  const sep = base.includes("?") ? "&" : "?";
  return (
    <div className="flex flex-wrap gap-1">
      {seasons.slice(-6).map((s) => (
        <a key={s} href={`${base}${sep}season=${s}`}
          className={`px-2 py-0.5 rounded text-xs num border ${s === current ? "border-accent text-accent" : "border-line text-ink-3 hover:text-ink"}`}>
          {s}
        </a>
      ))}
    </div>
  );
}
