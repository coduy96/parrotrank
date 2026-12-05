"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bot,
  Check,
  ExternalLink,
  GitPullRequest,
  Radar,
  ShieldCheck,
} from "lucide-react";

type ShowcaseTabId = "visibility" | "radar" | "edge" | "approval";

const TABS: ReadonlyArray<{
  id: ShowcaseTabId;
  step: string;
  label: string;
  summary: string;
  icon: typeof Activity;
}> = [
  {
    id: "visibility",
    step: "01",
    label: "Daily Multi-LLM SoV",
    summary: "Measure real mention rank & URL citations across 4 engines.",
    icon: Activity,
  },
  {
    id: "radar",
    step: "02",
    label: "Off-Site Citation Radar",
    summary: "Pinpoint exact Reddit, GitHub & G2 threads AI models quote.",
    icon: Radar,
  },
  {
    id: "edge",
    step: "03",
    label: "/llms.txt & Bot Logs",
    summary: "Serve dynamic context & track GPTBot/ClaudeBot live.",
    icon: Bot,
  },
  {
    id: "approval",
    step: "04",
    label: "Approval Queue → PR",
    summary: "Human-reviewed comparison pages & schema diffs via GitHub App.",
    icon: GitPullRequest,
  },
];

const SAMPLE_TREND = [32, 34, 38, 36, 42, 45, 48, 51, 50, 56, 59, 64] as const;

export function ProductShowcase() {
  const [activeTab, setActiveTab] = useState<ShowcaseTabId>("visibility");

  return (
    <section
      aria-labelledby="showcase-heading"
      className="mt-24 border-t border-white/[0.06] pt-20 sm:mt-28 sm:pt-24"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
            Product Walkthrough · Sample Workspace Preview
          </p>
          <h2
            id="showcase-heading"
            className="heading-display text-display-gradient mt-2.5 text-3xl font-semibold sm:text-4xl"
          >
            See why monitoring alone fails — and how ParrotRank closes the loop.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Inspect the four connected workflows inside every ParrotRank
            workspace before you start your 7-day trial.
          </p>
        </div>

        <Link
          href="/pricing"
          className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-primary transition hover:text-primary-hover"
        >
          <span>Start 7-day free trial</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Tab Selector */}
      <div
        role="tablist"
        aria-label="ParrotRank core module previews"
        className="mt-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
      >
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl border p-4 text-left transition ${
                active
                  ? "border-primary/45 bg-surface"
                  : "border-white/[0.07] bg-recessed/70 hover:border-white/[0.14] hover:bg-surface/60"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-ink">
                  <t.icon
                    className={`h-3.5 w-3.5 ${
                      active ? "text-primary" : "text-ink-subtle"
                    }`}
                    aria-hidden="true"
                  />
                  {t.label}
                </span>
                <span className="font-mono text-[10px] text-ink-subtle">
                  {t.step}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                {t.summary}
              </p>
            </button>
          );
        })}
      </div>

      {/* Simulated Product Frame */}
      <div
        role="tabpanel"
        className="mt-4 overflow-hidden rounded-2xl border border-white/[0.09] bg-recessed shadow-[0_24px_80px_-24px_rgba(0,0,0,0.9)]"
      >
        {/* Window Chrome */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-surface/70 px-4 py-2.5 text-[11px]">
          <div className="flex items-center gap-2 font-mono text-ink-subtle">
            <span className="inline-flex gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            </span>
            <span className="ml-2 text-ink-muted">
              app.parrotrank.com / sample-workspace
            </span>
          </div>
          <span className="rounded-md border border-white/[0.08] bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-subtle">
            Interactive Preview
          </span>
        </div>

        {/* Panel 1: Visibility Monitor */}
        {activeTab === "visibility" ? (
          <div className="p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { label: "AI Share-of-Voice (30d)", value: "64%", sub: "120 checks" },
                { label: "Direct URL Citations", value: "41%", sub: "Avg rank #1.8" },
                { label: "Grounded Engines", value: "4 / 4", sub: "Daily cadence" },
                { label: "Open Citation Gaps", value: "14", sub: "Score ≥ 65" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-white/[0.07] bg-surface/70 p-4"
                >
                  <div className="text-[11px] text-ink-subtle">{stat.label}</div>
                  <div className="tabular-nums-metric mt-1.5 text-2xl font-semibold text-ink">
                    {stat.value}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-ink-muted">
                    {stat.sub}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              <div className="min-w-0 rounded-xl border border-white/[0.07] bg-surface/60 p-4 lg:col-span-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">
                    Daily Share-of-Voice Progression (Example Trend)
                  </span>
                  <span className="font-mono text-[11px] text-ink-subtle">
                    Last 12 sweeps
                  </span>
                </div>
                <div className="mt-5 flex h-32 items-end gap-2 border-b border-white/[0.06] pb-2">
                  {SAMPLE_TREND.map((pct, i) => (
                    <div
                      key={i}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                    >
                      <div
                        className="w-full rounded-t bg-gradient-to-t from-primary-deep/45 to-primary"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-3 rounded-lg border border-white/[0.06] bg-canvas p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-ink">
                      &ldquo;Best open-source AI search monitoring platform?&rdquo;
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-signal-emerald">
                      <span className="h-1.5 w-1.5 rounded-full bg-signal-emerald" />
                      Mentioned #1 · URL Cited
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">
                    Extracted live via <code className="font-mono text-ink">openai web_search</code> &amp;{" "}
                    <code className="font-mono text-ink">perplexity sonar</code> — tracks sentiment, competitor share, and verbatim citations.
                  </p>
                </div>
              </div>

              <div className="min-w-0 rounded-xl border border-white/[0.07] bg-surface/60 p-4">
                <div className="text-xs font-medium text-ink">
                  Coverage by Engine
                </div>
                <div className="mt-4 space-y-3.5 text-xs">
                  {[
                    { name: "ChatGPT (OpenAI)", pct: 72 },
                    { name: "Perplexity Sonar", pct: 68 },
                    { name: "Claude Web Search", pct: 61 },
                    { name: "Google AI Overviews", pct: 54 },
                  ].map((eng) => (
                    <div key={eng.name}>
                      <div className="flex justify-between font-mono text-[11px]">
                        <span className="text-ink-muted">{eng.name}</span>
                        <span className="tabular-nums-metric text-ink">
                          {eng.pct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${eng.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* Panel 2: Off-Site Citation Radar */}
        {activeTab === "radar" ? (
          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
              <div className="text-xs font-medium text-ink">
                High-opportunity third-party URLs cited by LLMs instead of your domain
              </div>
              <span className="font-mono text-[11px] text-ink-subtle">
                Sorted by Opportunity Score
              </span>
            </div>
            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-surface/60">
              {[
                {
                  score: 94,
                  source: "REDDIT",
                  title: "r/SaaS — What tools actually track ChatGPT citations?",
                  url: "reddit.com/r/SaaS/comments/example-aeo-stack",
                  status: "Brand missing",
                },
                {
                  score: 86,
                  source: "GITHUB",
                  title: "awesome-ai-seo / Curated list of GEO & AEO tooling",
                  url: "github.com/example/awesome-aeo-tools",
                  status: "Competitor cited",
                },
                {
                  score: 79,
                  source: "G2",
                  title: "Answer Engine Optimization Software Category Grid",
                  url: "g2.com/categories/answer-engine-optimization",
                  status: "Brand missing",
                },
              ].map((item) => (
                <div
                  key={item.url}
                  className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums-metric rounded border border-white/15 bg-canvas px-2 py-0.5 font-mono text-[11px] font-semibold text-ink">
                        Score {item.score}
                      </span>
                      <span className="rounded border border-white/[0.08] px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                        {item.source}
                      </span>
                      <span className="rounded bg-signal-amber/10 px-2 py-0.5 font-mono text-[10px] text-signal-amber">
                        {item.status}
                      </span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                      <span>{item.title}</span>
                      <ExternalLink className="h-3 w-3 text-ink-subtle" aria-hidden="true" />
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-ink-subtle">
                      {item.url}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg border border-white/[0.08] bg-canvas px-3 py-1.5 font-mono text-[11px] text-ink-muted">
                    Status: Open
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Panel 3: Hosted /llms.txt & Bot Logs */}
        {activeTab === "edge" ? (
          <div className="grid gap-4 p-5 sm:p-6 lg:grid-cols-2">
            <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-canvas">
              <div className="flex items-center justify-between border-b border-white/[0.07] bg-surface/60 px-4 py-2 font-mono text-[11px] text-ink-muted">
                <span>middleware.ts (@parrotrank/edge)</span>
                <span>0ms TTFB overhead</span>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-ink-muted">
                <code>{`import { createParrotRankNextMiddleware } from "@parrotrank/edge";

export const middleware = createParrotRankNextMiddleware({
  projectSlug: "acme-cloud",
  ingestToken: process.env.PARROTRANK_EDGE_TOKEN!,
});

export const config = {
  matcher: ["/llms.txt", "/llms-full.txt", "/((?!_next).*)"],
};`}</code>
              </pre>
            </div>

            <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-canvas">
              <div className="flex items-center justify-between border-b border-white/[0.07] bg-surface/60 px-4 py-2 font-mono text-[11px] text-ink-muted">
                <span>Live AI Crawler &amp; Referral Stream</span>
                <span className="inline-flex items-center gap-1.5 text-signal-emerald">
                  <span className="h-1.5 w-1.5 rounded-full bg-signal-emerald" />
                  Ingesting
                </span>
              </div>
              <div className="divide-y divide-white/[0.06] font-mono text-xs">
                {[
                  { bot: "GPTBot", path: "/llms.txt", type: "crawl", code: 200, time: "12s ago" },
                  { bot: "PerplexityBot", path: "/pricing", type: "crawl", code: 200, time: "41s ago" },
                  { bot: "ClaudeBot", path: "/docs/mcp", type: "crawl", code: 200, time: "2m ago" },
                  { bot: "ChatGPT-User", path: "/vs/competitor", type: "referral", code: 200, time: "4m ago" },
                  { bot: "OAI-SearchBot", path: "/llms-full.txt", type: "crawl", code: 200, time: "6m ago" },
                ].map((ev) => (
                  <div
                    key={`${ev.bot}-${ev.path}`}
                    className="flex items-center justify-between gap-2 px-4 py-2.5"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-medium text-ink">{ev.bot}</span>
                      <span className="ml-2 text-ink-muted">{ev.path}</span>
                    </div>
                    <div className="shrink-0 text-[11px] text-ink-subtle">
                      <span>{ev.type}</span> ·{" "}
                      <span className="text-signal-emerald">{ev.code}</span> ·{" "}
                      <span>{ev.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* Panel 4: Approval Queue -> GitHub PR */}
        {activeTab === "approval" ? (
          <div className="p-5 sm:p-6">
            <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-canvas">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-surface/60 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-signal-amber/30 bg-signal-amber/10 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase text-signal-amber">
                    pending approval
                  </span>
                  <span className="font-mono text-xs text-ink">
                    content/compare/acme-vs-competitor.mdx
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-surface px-2.5 py-1 text-ink-muted">
                    Reject
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1 font-semibold text-primary-ink">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Approve &amp; Open PR
                  </span>
                </div>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-ink-muted">
                <code>{`+ ## Quick Verdict (Grounded in Brand Memory)
+ Acme cuts multi-engine citation monitoring cost by 70% while hosting
+ dynamic /llms.txt and opening human-reviewed GitHub remediation PRs.
+
+ | Capability              | Acme Cloud        | Legacy Tool       |
+ | ----------------------- | ----------------- | ----------------- |
+ | Grounded AI Engines     | 4 (ChatGPT, PPLX, Claude, AIO) | 2      |
+ | GitHub Auto-PR Queue    | Human-approved PR | Manual CSV export |
+
+ <!-- Auto-generated FAQPage JSON-LD verified against Brand Memory guardrails -->`}</code>
              </pre>
              <div className="flex items-center gap-2 border-t border-white/[0.07] bg-surface/40 px-4 py-2.5 font-mono text-[11px] text-ink-subtle">
                <ShieldCheck className="h-3.5 w-3.5 text-signal-emerald" aria-hidden="true" />
                <span>
                  Human-in-the-loop safety: AI agents can queue drafts via MCP/CLI, never merge without approval.
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
