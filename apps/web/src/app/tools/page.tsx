import Link from "next/link";
import { ArrowRight, Wrench } from "lucide-react";
import { FREE_TOOLS } from "@/lib/free-tools";
import { MarketingHeader } from "@/components/marketing-header";

export const metadata = {
  title: "Free AEO & AI Search Tools — ParrotRank",
  description:
    "5 free no-signup AEO tools: llms.txt generator, AI crawler robots.txt checker, JSON-LD validator, ChatGPT citation checker, and comparison page outline generator.",
};

export default function FreeToolsDirectoryPage() {
  return (
    <div className="min-h-screen bg-teal-canvas bg-teal-radial text-ivory">
      <MarketingHeader />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <div className="inline-flex items-center gap-2 rounded-full border border-lime-core/30 bg-lime-core/10 px-3 py-1 text-xs font-semibold text-lime-bright">
          <Wrench className="h-3.5 w-3.5" />
          100% Free · No Signup Required
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-[-0.035em] text-ivory sm:text-5xl">
          Free AEO &amp; AI Search Optimization Tools
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-ivory-muted">
          Built for founders, developers, and AI agent operators to diagnose why
          ChatGPT, Perplexity, and Claude cite competitors instead of your brand.
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {FREE_TOOLS.map((tool) => (
            <Link
              key={tool.slug}
              href={`/tools/${tool.slug}`}
              className="group rounded-2xl border border-teal-border bg-teal-surface/75 p-6 transition hover:border-lime-core/60"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-teal-deep px-2.5 py-0.5 font-mono text-[11px] text-lime-bright">
                  {tool.badge}
                </span>
                <ArrowRight className="h-4 w-4 text-ivory-subtle transition group-hover:translate-x-0.5 group-hover:text-lime-bright" />
              </div>
              <h2 className="mt-4 text-lg font-bold tracking-tight text-ivory">
                {tool.name}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ivory-muted">
                {tool.description}
              </p>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
