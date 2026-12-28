"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Hover/focus definition box. It renders in a layer on top of the whole page
 * (a portal with fixed position), so it is never covered by a neighboring panel
 * or chart and never runs off the edge of the screen.
 */
export function HoverTip({ name, short, good, children }:
  { name: string; short: string; good?: string | null; children: React.ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const W = 288;

  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const left = Math.min(Math.max(8, r.left), window.innerWidth - W - 8);
    const above = r.bottom + 140 > window.innerHeight && r.top > 160;
    setPos({ top: above ? r.top - 6 : r.bottom + 6, left, above });
  };
  const hide = () => setPos(null);
  useEffect(() => {
    if (!pos) return;
    window.addEventListener("scroll", hide, true);
    return () => window.removeEventListener("scroll", hide, true);
  }, [pos]);

  return (
    <span ref={ref} tabIndex={0} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}
      className="cursor-help border-b border-dotted border-ink-3 outline-none focus-visible:ring-1 focus-visible:ring-accent">
      {children}
      {pos && createPortal(
        <span role="tooltip"
          style={{ position: "fixed", top: pos.top, left: pos.left, width: W, transform: pos.above ? "translateY(-100%)" : undefined }}
          className="pointer-events-none z-[1000] block rounded-md border border-line bg-panel-2 p-2.5 text-left text-xs font-normal normal-case tracking-normal leading-relaxed text-ink-2 shadow-2xl whitespace-normal">
          <b className="text-ink font-semibold">{name}.</b> {short}
          {good ? <span className="block mt-1 text-ink-3">{good}</span> : null}
        </span>,
        document.body,
      )}
    </span>
  );
}
