import Link from "next/link";
import {
  ArrowRight,
  Bot,
  GitBranch,
  Layers,
  Radar,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { getParrotRankMode, PLAN_LIMITS } from "@parrotrank/core/config";
import { MarketingHeader } from "@/components/marketing-header";
import { InstantFreeScan } from "@/components/instant-free-scan";

export default function HomePage() {
  const mode = getParrotRankMode(process.env.NEXT_PUBLIC_PARROTRANK_MODE);
  const tiers = [PLAN_LIMITS.starter, PLAN_LIMITS.growth, PLAN_LIMITS.agency];

  return (
    <div className="min-h-screen bg-teal-canvas bg-teal-radial text-ivory">
      <MarketingHeader />

      <main className="mx-auto max-w-6xl px-6 py-16">
        <div className="max-w-4xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-lime-core/30 bg-lime-core/10 px-3.5 py-1 text-xs font-semibold tracking-tight text-lime-bright">
            <Terminal className="h-3.5 w-3.5 text-lime-core" />
            Open-source alternative to Profound, Peec.ai &amp; Ahrefs for AI Agents
          </div>
          <h1 className="text-4xl font-bold tracking-[-0.035em] text-ivory sm:text-6xl">
            Get cited <span className="text-lime-gradient">#1 in ChatGPT</span>{" "}
            &amp; Perplexity — on autopilot.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ivory-muted">
            ParrotRank monitors your daily AI Search Share-of-Voice, uncovers the
            exact Reddit, GitHub, X &amp; LinkedIn threads LLMs cite instead of
            you, hosts dynamic{" "}
            <code className="rounded border border-teal-border bg-teal-deep px-1.5 py-0.5 font-mono text-sm text-lime-bright">
              /llms.txt
            </code>{" "}
            with live AI Bot Analytics, and lets OpenClaw, Claude Code, ChatGPT,
            or n8n ship fixes safely via an Approval Queue.
          </p>

          <InstantFreeScan />

          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-lg border border-lime-core/50 bg-lime-core/10 px-4 py-2.5 text-xs font-bold tracking-tight text-lime-bright transition hover:bg-lime-core/20"
            >
              {mode === "cloud"
                ? "View Cloud Plans (7-Day Trial · 20% Off)"
                : "Compare Self-Host vs Cloud Plans"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center gap-2 rounded-lg border border-teal-border bg-teal-surface px-4 py-2.5 text-xs font-semibold text-ivory transition hover:border-lime-core/50"
            >
              Explore 5 Free AEO Tools
            </Link>
            <Link
              href="/docs/quickstart"
              className="inline-flex items-center gap-2 rounded-lg border border-teal-border bg-teal-surface px-4 py-2.5 text-xs font-semibold text-ivory-muted transition hover:text-ivory"
            >
              <GitBranch className="h-3.5 w-3.5 text-lime-core" />
              Self-Host Docker Docs
            </Link>
          </div>
        </div>

        <section className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Radar,
              title: "Daily Multi-LLM Tracking",
              desc: "Automated grounded checks across ChatGPT, Perplexity, Claude, and Google AI Overviews.",
            },
            {
              icon: Layers,
              title: "Off-Site Citation Radar",
              desc: "Pinpoint the exact Reddit threads, GitHub lists, and X/LinkedIn posts competitors own.",
            },
            {
              icon: Bot,
              title: "Hosted llms.txt & Bot Logs",
              desc: "Serve auto-synced /llms.txt and track GPTBot, PerplexityBot & ClaudeBot crawls in real time.",
            },
            {
              icon: ShieldCheck,
              title: "CLI + MCP + Approval Queue",
              desc: "Zero API keys in LLM context. Review comparison pages and schema diffs before opening PRs.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-teal-border/90 bg-teal-surface/70 p-6 transition hover:border-lime-core/40"
            >
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-lime-core/12 ring-1 ring-lime-core/25">
                <item.icon className="h-4 w-4 text-lime-bright" />
              </div>
              <h2 className="mt-4 font-semibold tracking-tight text-ivory">
                {item.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ivory-muted">
                {item.desc}
              </p>
            </div>
          ))}
        </section>

        <section className="mt-24 border-t border-teal-border/80 pt-16">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-[-0.025em] text-ivory">
                Transparent Cloud Pricing — or Self-Host Free Forever
              </h2>
              <p className="mt-2 text-sm text-ivory-muted">
                All Cloud plans bundle OpenAI, Perplexity, Anthropic, and SERP
                data with zero API key setup. Powered by Polar.sh.
              </p>
            </div>
            <Link
              href="/pricing"
              className="text-xs font-semibold text-lime-bright hover:underline"
            >
              Compare all plans &amp; Burst Credit Packs →
            </Link>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {tiers.map((tier) => (
              <div
                key={tier.tier}
                className={`rounded-xl border p-6 ${
                  tier.tier === "growth"
                    ? "border-lime-core/60 bg-teal-surface shadow-[0_0_32px_rgba(134,239,36,0.08)]"
                    : "border-teal-border bg-teal-surface/55"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold tracking-tight text-ivory">
                    {tier.label}
                  </h3>
                  {tier.tier === "growth" ? (
                    <span className="rounded-full bg-lime-core/15 px-2.5 py-0.5 text-xs font-semibold text-lime-bright">
                      Most Popular
                    </span>
                  ) : null}
                </div>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-3xl font-bold tracking-tight text-ivory">
                    ${tier.priceMonthlyUsd}
                  </span>
                  <span className="text-sm text-ivory-muted">/month</span>
                </div>
                <p className="mt-1 font-mono text-xs text-ivory-subtle">
                  or ${tier.priceYearlyMonthlyUsd}/mo billed annually (-25%)
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-ivory-muted">
                  <li>• Up to {tier.maxDomains} domain(s)</li>
                  <li>• {tier.maxDailyPrompts} daily tracked prompts</li>
                  <li>
                    • {tier.monthlyContentGenerations} AEO/comparison page runs/mo
                  </li>
                  <li>
                    • Off-site Citation Radar:{" "}
                    <span className="text-ivory">
                      {tier.offsiteCitationRadar ? "Included" : "Upgrade to Growth"}
                    </span>
                  </li>
                </ul>
                <Link
                  href="/pricing"
                  className={`mt-6 block rounded-lg py-2.5 text-center text-sm font-semibold tracking-tight transition ${
                    tier.tier === "growth"
                      ? "bg-lime-gradient text-teal-deep hover:brightness-110"
                      : "border border-teal-border bg-teal-deep text-ivory hover:border-lime-core/50 hover:text-lime-bright"
                  }`}
                >
                  Start {tier.trialDays}-Day Free Trial
                </Link>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-teal-border/70 bg-teal-deep/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 text-xs text-ivory-muted sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-semibold text-ivory">
              ParrotRank · Open-Source AGPLv3 AI Search &amp; SEO Engine
            </div>
            <div className="mt-1 text-ivory-subtle">
              Self-host in 2 containers or deploy on ParrotRank Cloud.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/tools" className="hover:text-lime-bright">
              Free AEO Tools
            </Link>
            <Link href="/docs" className="hover:text-lime-bright">
              Docs
            </Link>
            <Link href="/pricing" className="hover:text-lime-bright">
              Pricing
            </Link>
            <Link href="/vs/rankspot" className="hover:text-lime-bright">
              vs RankSpot
            </Link>
            <Link href="/vs/peec-ai" className="hover:text-lime-bright">
              vs Peec AI
            </Link>
            <Link href="/vs/profound" className="hover:text-lime-bright">
              vs Profound
            </Link>
            <a href="/llms.txt" className="font-mono text-lime-bright hover:underline">
              /llms.txt
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
