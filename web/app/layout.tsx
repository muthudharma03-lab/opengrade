import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import Search from "@/components/Search";

export const metadata: Metadata = {
  title: { default: "OpenGrade — transparent NFL analytics", template: "%s · OpenGrade" },
  description: "Open, explainable NFL player ratings and team efficiency, built on public data.",
};

const NAV = [
  ["/", "Home"], ["/teams", "Teams"], ["/stats", "Stats"], ["/rankings", "Ratings"],
  ["/methodology", "Methodology"], ["/glossary", "Glossary"],
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <header className="border-b border-line bg-panel/80 backdrop-blur sticky top-0 z-30">
          <div className="mx-auto max-w-7xl px-4 h-14 flex items-center gap-6">
            <Link href="/" className="font-display text-2xl font-bold tracking-wide uppercase">
              Open<span className="text-accent">Grade</span>
            </Link>
            <nav className="hidden md:flex gap-5 text-sm text-ink-2">
              {NAV.map(([href, label]) => (
                <Link key={href} href={href} className="hover:text-ink">{label}</Link>
              ))}
            </nav>
            <div className="ml-auto"><Search /></div>
          </div>
          {/* Phones: the same links in a row that scrolls sideways. */}
          <nav className="md:hidden flex gap-5 overflow-x-auto px-4 pb-2 text-sm text-ink-2 whitespace-nowrap">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="hover:text-ink">{label}</Link>
            ))}
          </nav>
        </header>
        <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6">{children}</main>
        <footer className="border-t border-line text-xs text-ink-3">
          <div className="mx-auto max-w-7xl px-4 py-5 flex flex-wrap gap-x-6 gap-y-2">
            <span>Data: nflverse (CC-BY 4.0). Charting: FTN Data via nflverse (CC-BY-SA 4.0).</span>
            <span>Ratings are statistical estimates, not film grades. See Methodology.</span>
            <span>Not affiliated with the NFL or any team.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
