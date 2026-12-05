import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, GitBranch } from "lucide-react";
import { getParrotRankMode } from "@parrotrank/core/config";
import { MarketingHeader } from "@/components/marketing-header";
import { InstantFreeScan } from "@/components/instant-free-scan";
import { ProductShowcase } from "@/components/marketing/product-showcase";
import { AgentWorkflowTabs } from "@/components/marketing/agent-workflow-tabs";
import { CloudPricingGrid } from "@/components/marketing/cloud-pricing-grid";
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
      "Track ChatGPT, Perplexity, Claude & Google AI Overviews daily and let AI agents ship verified AEO fixes via GitHub PRs.",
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
    question: "Why upgrade to ParrotRank Cloud instead of running DIY scripts?",
    answer:
      "Managing grounded searches across OpenAI, Perplexity, Anthropic, and SERP providers yourself means juggling four separate API bills, rate limits, crawlers, and Postgres storage. ParrotRank Cloud bundles all four engines, daily SoV history, Off-Site Citation Radar, and managed hosting from $29/mo billed annually — with a 7-day free trial and 20% off month 1 (LAUNCH20).",
  },
  {
    question: "Can I self-host ParrotRank for free instead of using ParrotRank Cloud?",
    answer:
      "Yes. ParrotRank runs in 2 Docker containers (ParrotRank all-in-one + PostgreSQL 16 with native pg-boss jobs, zero Redis required) under AGPLv3 with Bring Your Own API Keys encrypted via AES-256-GCM and zero artificial paywalls.",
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

const ENGINE_STRIP = [
  {
    engine: "ChatGPT Search",
    provider: "OpenAI web_search",
    metric: "Daily SoV + URL rank",
  },
  {
    engine: "Perplexity Sonar",
    provider: "Live citation extraction",
    metric: "Source-level telemetry",
  },
  {
    engine: "Claude Web Search",
    provider: "Anthropic search tool",
    metric: "Brand & sentiment",
  },
  {
    engine: "Google AI Overviews",
    provider: "SERP AIO extraction",
    metric: "Zero-click placement",
  },
] as const;

const VALUE_PILLARS = [
  {
    step: "01",
    title: "Stop losing buyers inside invisible AI answers",
    desc: "Ranking #2 on Google no longer guarantees traffic when buyers ask ChatGPT or Perplexity for recommendations and get three competitors instead of you.",
  },
  {
    step: "02",
    title: "All 4 grounded engines in one predictable plan",
    desc: "Skip fragmented OpenAI, Anthropic, Perplexity, and SERP billing. ParrotRank Cloud bundles live multi-engine telemetry starting at $29/mo annual.",
  },
  {
    step: "03",
    title: "Turn citation gaps into merged GitHub PRs",
    desc: "Passive monitoring tools charge $300–$1,000+/mo just to show dashboards. ParrotRank generates verified MDX pages & /llms.txt patches ready for 1-click approval.",
  },
] as const;

export default function HomePage() {
  const mode = getParrotRankMode(process.env.NEXT_PUBLIC_PARROTRANK_MODE);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(HOME_FAQ_JSON_LD) }}
      />

      <MarketingHeader />

      <main id="main-content">
        {/* Hero Section with subtle architectural obsidian grid + monochrome spotlight */}
        <section
          aria-labelledby="hero-heading"
          className="relative overflow-hidden border-b border-white/[0.06] bg-obsidian-spotlight"
        >
          <div
            aria-hidden="true"
            className="bg-obsidian-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]"
          />

          <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-14 text-center sm:px-6 sm:pb-20 sm:pt-20 lg:px-8">
            <div className="mx-auto max-w-3xl">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-surface/90 px-3.5 py-1 text-[11px] font-medium text-ink-muted">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                  aria-hidden="true"
                />
                <span>
                  Open-Source AGPLv3 · 4 Grounded AI Search Engines
                </span>
              </div>

              <h1
                id="hero-heading"
                className="heading-display text-display-gradient text-4xl font-semibold leading-[1.04] sm:text-6xl lg:text-[64px]"
              >
                Own how AI search recommends your brand.
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-ink-muted sm:text-[17px]">
                Monitor your daily Share-of-Voice across 4 grounded AI engines,
                uncover the exact Reddit &amp; GitHub threads models cite, serve
                dynamic <code className="font-mono text-sm text-ink">/llms.txt</code>,
                and ship human-approved fixes via MCP, CLI &amp; GitHub PRs.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
                >
                  <span>
                    {mode === "cloud"
                      ? "Start 7-Day Free Trial"
                      : "View Cloud & Self-Host Plans"}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/docs/quickstart"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-surface/80 px-5 py-2.5 text-sm font-medium text-ink transition hover:border-white/25 hover:bg-elevated"
                >
                  <GitBranch className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <span>Self-Host with Docker</span>
                </Link>
              </div>
            </div>

            {/* Live No-Signup Audit Workbench */}
            <InstantFreeScan />

            {/* Grounded Engine Strip (clean hairline cells, zero colorful badges) */}
            <div
              aria-label="Grounded AI search engines tracked"
              className="mx-auto mt-10 grid max-w-5xl grid-cols-2 divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.08] bg-recessed/80 text-left sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
            >
              {ENGINE_STRIP.map((item) => (
                <div key={item.engine} className="px-4 py-3.5 sm:px-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink">
                      {item.engine}
                    </span>
                    <span className="font-mono text-[10px] text-ink-subtle">
                      {item.metric}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-ink-subtle">
                    {item.provider}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
          {/* Why Founders & Growth Teams Pay for ParrotRank */}
          <section aria-labelledby="roi-heading" className="pt-20 sm:pt-24">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
                Why ParrotRank
              </p>
              <h2
                id="roi-heading"
                className="heading-display text-display-gradient mt-2.5 text-3xl font-semibold sm:text-4xl"
              >
                Built to earn citations, not collect vanity screenshots.
              </h2>
            </div>

            <div className="mt-8 grid divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08] bg-surface/60 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
              {VALUE_PILLARS.map((item) => (
                <article key={item.step} className="p-6 sm:p-7">
                  <div className="font-mono text-[11px] text-ink-subtle">
                    {item.step}
                  </div>
                  <h3 className="mt-3 text-base font-semibold tracking-tight text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    {item.desc}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* Interactive 4-Module Product Walkthrough */}
          <ProductShowcase />

          {/* Resend-Style Developer & Agent Workflow Switcher */}
          <section
            aria-labelledby="agents-heading"
            className="mt-24 border-t border-white/[0.06] pt-20 sm:mt-28 sm:pt-24"
          >
            <AgentWorkflowTabs />
          </section>

          {/* Interactive Pricing & Conversion Section */}
          <section
            aria-labelledby="pricing-heading"
            className="mt-24 border-t border-white/[0.06] pt-20 sm:mt-28 sm:pt-24"
          >
            <div className="mx-auto max-w-2xl text-center">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
                Pricing
              </p>
              <h2
                id="pricing-heading"
                className="heading-display text-display-gradient mt-2.5 text-3xl font-semibold sm:text-4xl"
              >
                Start your 7-day free trial. Cancel in one click.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                Every Cloud plan includes all 4 AI search engines with zero API
                key setup and automatic 20% off month 1 (
                <code className="font-mono text-ink">LAUNCH20</code>).
              </p>
            </div>

            <div className="mt-8">
              <CloudPricingGrid showRoleSelector={false} />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-recessed px-5 py-4 text-xs">
              <div className="flex items-center gap-2.5 text-ink-muted">
                <GitBranch
                  className="h-4 w-4 shrink-0 text-ink-subtle"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-medium text-ink">
                    Prefer Self-Hosting?
                  </strong>{" "}
                  Run ParrotRank free forever under AGPLv3 with 2 Docker
                  containers &amp; BYOK keys.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/docs/quickstart"
                  className="font-medium text-ink-muted transition hover:text-ink"
                >
                  Docker Guide →
                </Link>
                <Link
                  href="/pricing"
                  className="font-medium text-primary transition hover:text-primary-hover"
                >
                  Full feature matrix &amp; Burst Packs →
                </Link>
              </div>
            </div>
          </section>

          {/* Homepage FAQ */}
          <section
            aria-labelledby="home-faq-heading"
            className="mt-24 border-t border-white/[0.06] pt-20 sm:mt-28 sm:pt-24"
          >
            <div className="mb-8 max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
                FAQ
              </p>
              <h2
                id="home-faq-heading"
                className="heading-display text-display-gradient mt-2 text-3xl font-semibold sm:text-4xl"
              >
                Everything you need to know
              </h2>
            </div>

            <FaqAccordion items={HOME_FAQS} defaultOpenIndex={0} />
          </section>

          {/* Final Monochrome Conversion Block */}
          <section
            aria-labelledby="final-cta-heading"
            className="mt-24 rounded-2xl border border-white/[0.09] bg-surface/70 px-6 py-12 text-center sm:mt-28 sm:px-10 sm:py-16"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
              Ready to measure your AI Share-of-Voice?
            </p>
            <h2
              id="final-cta-heading"
              className="heading-display text-display-gradient mx-auto mt-3 max-w-2xl text-3xl font-semibold sm:text-4xl"
            >
              Make ChatGPT, Perplexity &amp; Claude cite your product first.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-ink-muted">
              Start a 7-day free trial with code{" "}
              <code className="font-mono text-ink">LAUNCH20</code> (-20% off
              month 1), or run a zero-signup technical audit above.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-ink transition hover:bg-primary-hover"
              >
                <span>Start 7-Day Free Trial</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/tools"
                className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-recessed px-5 py-2.5 text-sm font-medium text-ink transition hover:border-white/25"
              >
                Explore 5 Free AEO Tools
              </Link>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
