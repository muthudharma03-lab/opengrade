"use client";
import type { GlossaryItem } from "@/lib/api";

/** Client-side version of <Term>: label with a hover/focus definition. */
export function Tip({ g, children }: { g?: GlossaryItem; children: React.ReactNode }) {
  if (!g) return <>{children}</>;
  return (
    <span className="relative group cursor-help border-b border-dotted border-ink-3" tabIndex={0}>
      {children}
      <span role="tooltip"
        className="pointer-events-none absolute right-0 top-full z-40 mt-1 hidden w-64 rounded border border-line bg-bg p-2 text-left text-xs font-normal normal-case tracking-normal text-ink-2 shadow-xl group-hover:block group-focus:block whitespace-normal">
        <b className="text-ink">{g.name}.</b> {g.short} {g.good ? <span className="block mt-1 text-ink-3">{g.good}</span> : null}
      </span>
    </span>
  );
}

export function TierTabs({ tier, setTier }: { tier: string; setTier: (t: "beginner" | "intermediate" | "advanced") => void }) {
  const tabs = [["beginner", "Beginner"], ["intermediate", "Intermediate"], ["advanced", "Advanced"]] as const;
  return (
    <div role="tablist" className="inline-flex rounded border border-line overflow-hidden">
      {tabs.map(([k, l]) => (
        <button key={k} role="tab" aria-selected={tier === k} onClick={() => setTier(k)}
          className={`px-3 py-1 text-sm font-display font-semibold uppercase tracking-wide ${tier === k ? "bg-accent text-bg" : "text-ink-2 hover:text-ink hover:bg-panel-2"}`}>{l}</button>
      ))}
    </div>
  );
}
