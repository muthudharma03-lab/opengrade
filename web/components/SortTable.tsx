"use client";
import { useMemo, useState } from "react";

export type SortVal = number | string | null | undefined;
export type Col = { key: string; label: React.ReactNode; l?: boolean; desc?: boolean; title?: string; className?: string };
export type Row = { id: string; cells: Record<string, React.ReactNode>; sort: Record<string, SortVal>; className?: string };

/** Sort helper shared by every table: nulls last, numbers numeric, text A-Z. */
export function useSort<T>(rows: T[], get: (r: T, key: string) => SortVal, initial?: { key: string; desc: boolean }) {
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(initial ?? null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const dir = sort.desc ? -1 : 1;
    return [...rows].sort((a, b) => {
      const va = get(a, sort.key), vb = get(b, sort.key);
      const na = va == null || (typeof va === "number" && Number.isNaN(va));
      const nb = vb == null || (typeof vb === "number" && Number.isNaN(vb));
      if (na || nb) return na === nb ? 0 : na ? 1 : -1;
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);
  /** Click a column: first click uses its natural direction, the next click flips it. */
  const click = (key: string, desc = true) =>
    setSort((s) => (s?.key === key ? { key, desc: !s.desc } : { key, desc }));
  const arrow = (key: string) => (sort?.key === key ? (sort.desc ? " ▼" : " ▲") : "");
  const active = (key: string) => sort?.key === key;
  return { sorted, click, arrow, active, sort };
}

/** Header cell that sorts on click (or Enter/Space). */
export function SortTh({ k, desc = true, s, l, title, className = "", children }:
  { k: string; desc?: boolean; s: ReturnType<typeof useSort<unknown>> | { click: (k: string, d?: boolean) => void; arrow: (k: string) => string; active: (k: string) => boolean };
    l?: boolean; title?: string; className?: string; children: React.ReactNode }) {
  return (
    <th title={title ?? "Click to sort"} onClick={() => s.click(k, desc)} tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); s.click(k, desc); } }}
      aria-sort={s.active(k) ? (s.arrow(k).includes("▼") ? "descending" : "ascending") : undefined}
      className={`cursor-pointer select-none hover:text-ink ${l ? "l" : ""} ${s.active(k) ? "!text-accent" : ""} ${className}`}>
      {children}{s.arrow(k)}
    </th>
  );
}

/** A server page hands over cells (already rendered) plus a sort value per column. */
export function SortTable({ cols, rows, initial, numbered }:
  { cols: Col[]; rows: Row[]; initial?: { key: string; desc: boolean }; numbered?: boolean }) {
  const s = useSort(rows, (r, k) => r.sort[k], initial);
  return (
    <table className="data">
      <thead><tr>
        {numbered && <th className="l">#</th>}
        {cols.map((c) => <SortTh key={c.key} k={c.key} desc={c.desc ?? true} s={s} l={c.l} title={c.title} className={c.className}>{c.label}</SortTh>)}
      </tr></thead>
      <tbody>{s.sorted.map((r, i) => (
        <tr key={r.id} className={r.className}>
          {numbered && <td className="l num text-ink-3">{i + 1}</td>}
          {cols.map((c) => <td key={c.key} className={`${c.l ? "l" : "num"} ${c.className ?? ""}`}>{r.cells[c.key]}</td>)}
        </tr>
      ))}</tbody>
    </table>
  );
}
