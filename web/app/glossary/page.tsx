import { api, GlossaryItem } from "@/lib/api";

export const metadata = { title: "Glossary" };

export default async function Glossary() {
  const g = await api<GlossaryItem[]>("/api/glossary");
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="font-display text-4xl font-bold uppercase">Glossary</h1>
      <p className="text-ink-2">What every stat means, in plain English. Hover over any underlined stat on the site to see the short version.</p>
      {g.data.map((x) => (
        <section key={x.key} id={x.key} className="bg-panel border border-line rounded-md p-4 scroll-mt-20">
          <h2 className="font-display text-2xl font-semibold uppercase tracking-wide">{x.name}</h2>
          <p className="mt-1 text-ink">{x.short}</p>
          {x.long && <p className="mt-2 text-sm text-ink-2">{x.long}</p>}
          <div className="mt-3 grid sm:grid-cols-2 gap-3 text-xs">
            <div><span className="label">What&apos;s good</span><p className="text-ink-2 mt-0.5">{x.good}</p></div>
            <div><span className="label">Source</span><p className="text-ink-2 mt-0.5">{x.source}</p></div>
          </div>
        </section>
      ))}
    </div>
  );
}
