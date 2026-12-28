"use client";
import type { GlossaryItem } from "@/lib/api";
import { HoverTip } from "./HoverTip";

/** Client-side version of <Term>: label with a hover/focus definition. */
export function Tip({ g, children }: { g?: GlossaryItem; children: React.ReactNode }) {
  if (!g) return <>{children}</>;
  return <HoverTip name={g.name} short={g.short} good={g.good}>{children}</HoverTip>;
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
