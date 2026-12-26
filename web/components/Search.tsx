"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Hit = { player_id: string; name: string; position: string; team: string };

export default function Search() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => r.json()).then((j) => setHits(j.data.players)).catch(() => {});
    }, 150);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  return (
    <div ref={box} className="relative">
      <input
        value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        placeholder="Search players" aria-label="Search players"
        className="w-44 md:w-64 bg-bg border border-line rounded px-3 py-1.5 text-sm placeholder:text-ink-3 focus:outline-none focus:border-accent"
      />
      {open && hits.length > 0 && (
        <ul className="absolute right-0 mt-1 w-72 bg-panel border border-line rounded shadow-xl overflow-hidden">
          {hits.map((h) => (
            <li key={h.player_id}>
              <Link href={`/players/${h.player_id}`} onClick={() => setOpen(false)}
                className="flex justify-between px-3 py-2 text-sm hover:bg-panel-2">
                <span>{h.name}</span><span className="text-ink-3">{h.position} · {h.team}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
