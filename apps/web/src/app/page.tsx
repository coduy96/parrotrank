import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Check,
  GitBranch,
  Layers,
  Radar,
  ShieldCheck,
  Terminal,
  Workflow,
} from "lucide-react";
import { getParrotRankMode, PLAN_LIMITS } from "@parrotrank/core/config";
import { MarketingHeader } from "@/components/marketing-header";
import { InstantFreeScan } from "@/components/instant-free-scan";
import { FaqAccordion, type FaqItem } from "@/components/marketing/faq-accordion";
import { SiteFooter } from "@/components/marketing/site-footer";
import { escapeJsonLd } from "@/lib/url-safety";

export const metadata: Metadata = {
  title: {
    absolute: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
  },
  description:
    "Track ChatGPT, Perplexity, Claude & Google AI Overview citations daily, uncover off-site citation gaps, serve dynamic /llms.txt, and ship fixes via MCP, CLI & GitHub PRs.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    siteName: "ParrotRank",
    locale: "en_US",
    url: "/",
    title: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    description:
      "Track ChatGPT, Perplexity, Claude & Google AI Overview citations daily, uncover off-site citation gaps, serve dynamic /llms.txt, and ship fixes via MCP, CLI & GitHub PRs.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    description:
      "Track ChatGPT, Perplexity, Claude & Google AI Overview citations daily and let AI agents ship verified AEO fixes via GitHub PRs.",
    images: ["/twitter-image"],
  },
};

const HOME_FAQS: readonly FaqItem[] = [
  {
    question: "What is ParrotRank and how is it different from traditional SEO tools?",
    answer:
      "ParrotRank is an open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine. Instead of only tracking 10 blue links, it monitors your daily Share-of-Voice across ChatGPT, Perplexity, Claude, and Google AI Overviews, surfaces the exact Reddit/GitHub/X/LinkedIn threads LLMs cite, serves dynamic /llms.txt with real-time AI bot logs, and lets AI agents ship fixes via a human-approved GitHub PR queue.",
  },
  {
    question: "Can I self-host ParrotRank for free instead of using ParrotRank Cloud?",
    answer:
      "Yes. ParrotRank runs in 2 Docker containers (ParrotRank all-in-one + PostgreSQL 16 with native pg-boss jobs, zero Redis required) under AGPLv3 with Bring Your Own API Keys encrypted via AES-256-GCM and zero artificial paywalls. Choose ParrotRank Cloud if you want OpenAI, Perplexity, Anthropic, and Google AIO data bundled with zero API key setup.",
  },
  {
    question: "Do AI agents auto-merge or auto-publish changes to my site without approval?",
    answer:
      "Never. When Claude Code, OpenClaw, ChatGPT, or n8n drafts a comparison page or /llms.txt patch via ParrotRank's MCP server or CLI, it enters your Human-in-the-Loop Approval Queue. A human always reviews the diff and clicks Approve before ParrotRank opens a GitHub PR.",
  },
  {
    question: "How does ParrotRank keep API keys out of LLM prompt context?",
    answer:
      "Agents authenticate using either our Remote Streamable HTTP MCP server with OAuth 2.1 Dynamic Client Registration + PKCE S256, or the official npm CLI (`parrotrank auth login`) which stores tokens in `~/.config/parrotrank/credentials.json` with `chmod 600` permissions so raw secrets never enter prompt context.",
  },
];

const HOME_FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: HOME_FAQS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

const CORE_MODULES = [
  {
    step: "01",
    icon: Radar,
    title: "Daily Multi-LLM Tracking",
    desc: "Automated grounded visibility checks & Share-of-Voice history across ChatGPT, Perplexity Sonar, Claude, and Google AI Overviews.",
    href: "/tools/chatgpt-citation-checker",
    cta: "Test Citation Readiness",
  },
  {
    step: "02",
    icon: Layers,
    title: "Off-Site Citation Radar",
    desc: "Pinpoint the exact Reddit threads, GitHub awesome lists, G2 pages, and X/LinkedIn posts LLMs cite instead of your brand.",
    href: "/docs/cli",
    cta: "Query Gaps via CLI",
  },
  {
    step: "03",
    icon: Bot,
    title: "Hosted /llms.txt & Bot Logs",
    desc: "Serve auto-synced /llms.txt at 0ms edge overhead with @parrotrank/edge and track GPTBot, PerplexityBot & ClaudeBot crawls live.",
    href: "/docs/edge",
    cta: "Setup Edge Middleware",
  },
  {
    step: "04",
    icon: ShieldCheck,
    title: "Approval Queue → GitHub PR",
    desc: "Ground drafts in Brand Memory, review comparison MDX & schema diffs in one click, and ship clean PRs via the GitHub App.",
    href: "/tools/comparison-page-outline",
    cta: "Try Outline Generator",
  },
] as const;

export default function HomePage() {
  const mode = getParrotRankMode(process.env.NEXT_PUBLIC_PARROTRANK_MODE);
  const tiers = [PLAN_LIMITS.starter, PLAN_LIMITS.growth, PLAN_LIMITS.agency];

  return (
    <div className="min-h-screen bg-teal-canvas bg-teal-radial text-ivory">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(HOME_FAQ_JSON_LD) }}
      />

      <MarketingHeader />

      <main id="main-content" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
        {/* Hero Section */}
        <section aria-labelledby="hero-heading" className="text-center">
          <div className="mx-auto max-w-4xl">
            <div className="mb-5 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-lime-core/35 bg-lime-core/10 px-3.5 py-1.5 text-xs font-semibold tracking-tight text-lime-bright">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-lime-core" aria-hidden="true" />
              <span>Open-source AGPLv3 alternative to Profound, Peec AI &amp; Otterly.ai</span>
            </div>

            <h1
              id="hero-heading"
              className="heading-display text-4xl font-bold leading-[1.06] text-ivory sm:text-5xl lg:text-6xl"
            >
              Get cited <span className="text-lime-gradient">#1 in ChatGPT</span>{" "}
              &amp; Perplexity — on autopilot.
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-ivory-muted sm:text-lg">
              ParrotRank monitors your daily AI Search Share-of-Voice across 4
              grounded engines, uncovers off-site Reddit &amp; GitHub citation
              gaps, hosts dynamic{" "}
              <code className="rounded border border-teal-border bg-teal-deep px-1.5 py-0.5 font-mono text-sm text-lime-bright">
                /llms.txt
              </code>{" "}
              with live AI bot logs, and lets Claude Code, OpenClaw, ChatGPT, or
              n8n ship fixes safely via an Approval Queue.
            </p>

            {/* Compact Trust & Architecture Signals */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-ivory-muted">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-lime-core" aria-hidden="true" />
                ChatGPT, Perplexity, Claude &amp; Google AIO
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-lime-core" aria-hidden="true" />
                Remote MCP + CLI + n8n
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-lime-core" aria-hidden="true" />
                2-Container Docker Self-Host
              </span>
            </div>
          </div>

          <InstantFreeScan />

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-xl border border-lime-core/50 bg-lime-core/12 px-4 py-2.5 text-xs font-bold tracking-tight text-lime-bright transition hover:bg-lime-core/20 sm:text-sm"
            >
              {mode === "cloud"
                ? "View Cloud Plans (7-Day Trial · 20% Off)"
                : "Compare Self-Host vs Cloud Plans"}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center gap-2 rounded-xl border border-teal-border bg-teal-surface px-4 py-2.5 text-xs font-semibold text-ivory transition hover:border-lime-core/50 sm:text-sm"
            >
              Explore 5 Free AEO Tools
            </Link>
            <Link
              href="/docs/quickstart"
              className="inline-flex items-center gap-2 rounded-xl border border-teal-border bg-teal-surface/70 px-4 py-2.5 text-xs font-semibold text-ivory-muted transition hover:border-lime-core/40 hover:text-ivory sm:text-sm"
            >
              <GitBranch className="h-3.5 w-3.5 text-lime-core" aria-hidden="true" />
              Self-Host Docker Docs
            </Link>
          </div>

          {/* Grounded Engine Coverage Strip */}
          <div
            aria-label="Grounded AI search engines tracked"
            className="mt-10 grid grid-cols-2 gap-3 text-left lg:grid-cols-4"
          >
            {[
              { engine: "ChatGPT Search", detail: "OpenAI web_search", badge: "Daily SoV" },
              { engine: "Perplexity Sonar", detail: "Live citations & rank", badge: "Grounded" },
              { engine: "Claude Web Search", detail: "Anthropic search tool", badge: "Citations" },
              { engine: "Google AI Overviews", detail: "SERP AIO extraction", badge: "SERP + AIO" },
            ].map((item) => (
              <div
                key={item.engine}
                className="rounded-xl border border-teal-border/80 bg-teal-surface/55 px-4 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ivory">{item.engine}</span>
                  <span className="rounded-full border border-lime-core/30 bg-lime-core/10 px-2 py-0.5 font-mono text-[10px] font-medium text-lime-bright">
                    {item.badge}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-ivory-subtle">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Core 4-Module Retention Loop */}
        <section
          aria-labelledby="modules-heading"
          className="mt-20 border-t border-teal-border/70 pt-16 sm:mt-24"
        >
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-lime-bright">
              Closed-Loop AEO Engine
            </p>
            <h2
              id="modules-heading"
              className="heading-display mt-2 text-2xl font-bold text-ivory sm:text-3xl"
            >
              From citation blindness to merged GitHub PRs in 4 modules
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-ivory-muted">
              Monitoring dashboards alone don&apos;t move Share-of-Voice.
              ParrotRank connects daily multi-LLM telemetry directly to
              technical AEO audits, hosted{" "}
              <code className="font-mono text-xs text-lime-bright">/llms.txt</code>,
              and human-approved remediation.
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CORE_MODULES.map((item) => (
              <article
                key={item.title}
                className="surface-card flex flex-col justify-between rounded-2xl p-6"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-lime-core/12 ring-1 ring-lime-core/25">
                      <item.icon
                        className="h-5 w-5 text-lime-bright"
                        aria-hidden="true"
                      />
                    </div>
                    <span className="font-mono text-xs font-semibold text-ivory-subtle">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold tracking-tight text-ivory">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ivory-muted">
                    {item.desc}
                  </p>
                </div>
                <Link
                  href={item.href}
                  className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-lime-bright transition hover:underline"
                >
                  <span>{item.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </section>

        {/* Triple Agentic Interface Section */}
        <section
          aria-labelledby="agents-heading"
          className="mt-20 border-t border-teal-border/70 pt-16 sm:mt-24"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-lime-bright">
                Agent-Native Execution
              </p>
              <h2
                id="agents-heading"
                className="heading-display mt-2 text-2xl font-bold text-ivory sm:text-3xl"
              >
                Built for Claude Code, OpenClaw, ChatGPT &amp; n8n
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-ivory-muted">
                Every workflow works over Remote MCP, our OAuth CLI, or the
                community n8n node — with zero raw API keys exposed in prompt
                context and human approval required before any PR opens.
              </p>
            </div>
            <Link
              href="/docs/mcp"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-bright hover:underline"
            >
              Read MCP &amp; CLI Documentation
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-3">
            <div className="surface-card flex flex-col justify-between rounded-2xl p-6">
              <div>
                <div className="inline-flex items-center gap-2 font-mono text-xs text-lime-bright">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                  Remote MCP (/mcp)
                </div>
                <h3 className="mt-3 text-base font-semibold text-ivory">
                  OAuth 2.1 DCR + 8 Tools
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-ivory-muted">
                  Connect Claude Code, Cursor, or ChatGPT Connectors with RFC
                  9728 discovery and PKCE S256 — no manual tokens to paste.
                </p>
              </div>
              <pre className="mt-4 overflow-x-auto rounded-xl border border-teal-border bg-teal-deep p-3 font-mono text-[11px] text-lime-bright">
                <code>claude mcp add --transport http parrotrank https://api.parrotrank.com/mcp</code>
              </pre>
            </div>

            <div className="surface-card flex flex-col justify-between rounded-2xl p-6">
              <div>
                <div className="inline-flex items-center gap-2 font-mono text-xs text-lime-bright">
                  <Terminal className="h-4 w-4" aria-hidden="true" />
                  Official npm CLI
                </div>
                <h3 className="mt-3 text-base font-semibold text-ivory">
                  Zero-Secret Terminal Workflow
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-ivory-muted">
                  Credentials live in{" "}
                  <code className="font-mono text-ivory">chmod 600</code> local
                  storage. Ships with{" "}
                  <code className="font-mono text-ivory">SKILL.md</code> for
                  autonomous agents.
                </p>
              </div>
              <pre className="mt-4 overflow-x-auto rounded-xl border border-teal-border bg-teal-deep p-3 font-mono text-[11px] text-ivory">
                <code>{`npm i -g parrotrank\nparrotrank auth login\nparrotrank audit run --project app --json`}</code>
              </pre>
            </div>

            <div className="surface-card flex flex-col justify-between rounded-2xl p-6">
              <div>
                <div className="inline-flex items-center gap-2 font-mono text-xs text-lime-bright">
                  <Workflow className="h-4 w-4" aria-hidden="true" />
                  n8n-nodes-parrotrank
                </div>
                <h3 className="mt-3 text-base font-semibold text-ivory">
                  Automated Citation Alerts
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-ivory-muted">
                  Trigger Slack or Telegram alerts whenever a high-score Reddit
                  or GitHub citation gap appears, and queue draft comparison
                  pages automatically.
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-xl border border-teal-border bg-teal-deep px-3.5 py-2.5 font-mono text-[11px] text-ivory-muted">
                <span>Action + Trigger nodes included</span>
                <Link
                  href="/docs/n8n"
                  className="font-semibold text-lime-bright hover:underline"
                >
                  Template →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Transparent Pricing Preview */}
        <section
          aria-labelledby="pricing-heading"
          className="mt-20 border-t border-teal-border/70 pt-16 sm:mt-24"
        >
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-lime-bright">
                Simple Pricing
              </p>
              <h2
                id="pricing-heading"
                className="heading-display mt-2 text-2xl font-bold text-ivory sm:text-3xl"
              >
                Transparent Cloud Pricing — or Self-Host Free Forever
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-ivory-muted">
                All Cloud plans bundle OpenAI, Perplexity, Anthropic, and SERP
                data with zero API key setup. Start a 7-day free trial with 20%
                off month 1 (<code className="font-mono text-xs text-lime-bright">LAUNCH20</code>).
              </p>
            </div>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-bright hover:underline"
            >
              Compare all plans, matrix &amp; Burst Packs
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {tiers.map((tier) => {
              const isPopular = tier.tier === "growth";
              return (
                <article
                  key={tier.tier}
                  className={`flex flex-col rounded-2xl border p-6 transition ${
                    isPopular
                      ? "border-lime-core/65 bg-teal-surface shadow-[0_0_36px_rgba(134,239,36,0.1)]"
                      : "border-teal-border bg-teal-surface/55 hover:border-lime-core/35"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold tracking-tight text-ivory">
                      {tier.label}
                    </h3>
                    {isPopular ? (
                      <span className="rounded-full border border-lime-core/35 bg-lime-core/15 px-2.5 py-0.5 text-[11px] font-semibold text-lime-bright">
                        Most Popular
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="tabular-nums-metric text-3xl font-bold tracking-tight text-ivory">
                      ${tier.priceMonthlyUsd}
                    </span>
                    <span className="text-sm text-ivory-muted">/month</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-lime-bright/85">
                    or ${tier.priceYearlyMonthlyUsd}/mo billed annually (save up to 25%)
                  </p>
                  <ul className="mt-6 flex-1 space-y-2.5 text-sm text-ivory-muted">
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" aria-hidden="true" />
                      <span>Up to {tier.maxDomains} tracked domain(s)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" aria-hidden="true" />
                      <span>{tier.maxDailyPrompts.toLocaleString()} daily tracked prompts</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" aria-hidden="true" />
                      <span>{tier.monthlyContentGenerations} AEO/comparison runs/mo</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" aria-hidden="true" />
                      <span>
                        Off-site Citation Radar:{" "}
                        <strong className="font-medium text-ivory">
                          {tier.offsiteCitationRadar ? "Included" : "Growth+"}
                        </strong>
                      </span>
                    </li>
                  </ul>
                  <Link
                    href="/pricing"
                    className={`mt-6 block rounded-xl py-2.5 text-center text-sm font-semibold tracking-tight transition ${
                      isPopular
                        ? "bg-lime-gradient text-teal-deep hover:brightness-110"
                        : "border border-teal-border bg-teal-deep text-ivory hover:border-lime-core/50 hover:text-lime-bright"
                    }`}
                  >
                    Start {tier.trialDays}-Day Free Trial
                  </Link>
                </article>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-border bg-teal-deep/75 px-5 py-4 text-xs">
            <div className="flex items-center gap-2.5 text-ivory-muted">
              <GitBranch className="h-4 w-4 shrink-0 text-lime-core" aria-hidden="true" />
              <span>
                <strong className="text-ivory">Prefer Self-Hosting?</strong> Run
                ParrotRank free forever under AGPLv3 with 2 Docker containers &amp;
                BYOK keys.
              </span>
            </div>
            <Link
              href="/docs/quickstart"
              className="font-semibold text-lime-bright hover:underline"
            >
              Docker Compose Guide →
            </Link>
          </div>
        </section>

        {/* Homepage FAQ Section */}
        <section
          aria-labelledby="home-faq-heading"
          className="mt-20 border-t border-teal-border/70 pt-16 sm:mt-24"
        >
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-lime-bright">
              Frequently Asked Questions
            </p>
            <h2
              id="home-faq-heading"
              className="heading-display mt-2 text-2xl font-bold text-ivory sm:text-3xl"
            >
              Everything you need to know about ParrotRank
            </h2>
          </div>

          <FaqAccordion items={HOME_FAQS} defaultOpenIndex={0} />
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
