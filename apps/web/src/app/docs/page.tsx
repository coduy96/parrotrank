import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Terminal,
} from "lucide-react";
import { DOC_PAGES } from "@/lib/docs-content";
import { COMPARISONS } from "@/lib/comparisons";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { escapeJsonLd } from "@/lib/url-safety";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "Documentation — Self-Host Docker, MCP, CLI, Edge & API",
  description:
    "Official ParrotRank documentation: deploy with 2-container Docker Compose (AGPLv3 BYOK), connect Remote OAuth 2.1 MCP, run the npm CLI, serve dynamic /llms.txt with @parrotrank/edge, and automate via n8n.",
  keywords: [
    "ParrotRank docs",
    "AEO documentation",
    "Docker Compose self-host AEO",
    "OAuth 2.1 MCP server docs",
    "parrotrank CLI docs",
    "llms.txt edge middleware",
  ],
  alternates: {
    canonical: "/docs",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "ParrotRank",
    url: `${APP_URL}/docs`,
    title: "ParrotRank Documentation — Self-Host, MCP, CLI, Edge & REST API",
    description:
      "Deploy ParrotRank in 60 seconds, connect AI coding agents via OAuth 2.1 MCP or CLI, and serve dynamic /llms.txt with live AI bot analytics.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "ParrotRank Documentation — Self-Host, MCP, CLI, Edge & REST API",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    creator: "@parrotrank",
    title: "ParrotRank Documentation — Self-Host, MCP, CLI, Edge & REST API",
    description:
      "Complete developer guides for Docker self-hosting, Remote MCP, parrotrank CLI, @parrotrank/edge, n8n, and REST API v1.",
    images: ["/twitter-image"],
  },
};

export default function DocsIndexPage() {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${APP_URL}/docs#webpage`,
        url: `${APP_URL}/docs`,
        name: "ParrotRank Documentation",
        description:
          "Official guides for deploying ParrotRank (Docker AGPLv3 & Cloud), connecting MCP/CLI/n8n agents, serving dynamic /llms.txt, and using REST API v1.",
        isPartOf: { "@id": `${APP_URL}/#website` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: DOC_PAGES.map((doc, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            name: doc.title,
            description: doc.summary,
            url: `${APP_URL}/docs/${doc.slug}`,
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: `${APP_URL}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Documentation",
            item: `${APP_URL}/docs`,
          },
        ],
      },
    ],
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas bg-obsidian-spotlight text-ink">
      <MarketingHeader />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(structuredData) }}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 space-y-12 px-4 py-12 sm:px-6 lg:px-8"
      >
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-muted"
        >
          <Link href="/" className="hover:text-ink">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
          <span className="font-medium text-ink">Documentation</span>
        </nav>

        <header className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-surface px-3 py-1 text-xs font-medium text-ink-muted">
            <BookOpen className="h-3.5 w-3.5 text-primary" />
            Developer &amp; AI Agent Documentation
          </div>
          <h1 className="heading-display text-display-gradient text-3xl font-semibold sm:text-5xl">
            ParrotRank Documentation
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
            ParrotRank is an open-source (AGPLv3), agent-first AI Search
            Visibility (AEO/GEO) &amp; SEO engine. Follow these guides to deploy
            with 2-container Docker Compose, connect Claude Code or ChatGPT via
            OAuth 2.1 MCP and the npm CLI, serve dynamic{" "}
            <code className="rounded border border-white/[0.08] bg-recessed px-1.5 py-0.5 font-mono text-xs text-ink">
              /llms.txt
            </code>{" "}
            with live AI bot logs, or automate via n8n and REST API v1.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/docs/quickstart"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
            >
              <Terminal className="h-3.5 w-3.5" />
              Start 60-Second Quickstart
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-surface px-4 py-2.5 text-xs font-medium text-ink transition hover:border-white/25"
            >
              Try 5 Free AEO Tools
            </Link>
          </div>
        </header>

        <section aria-labelledby="guides-heading" className="space-y-5">
          <h2
            id="guides-heading"
            className="text-xl font-semibold tracking-tight text-ink"
          >
            Core Guides &amp; References
          </h2>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {DOC_PAGES.map((doc) => (
              <Link
                key={doc.slug}
                href={`/docs/${doc.slug}`}
                className="surface-card group flex flex-col rounded-2xl p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md border border-white/[0.08] bg-recessed px-2.5 py-0.5 font-mono text-[11px] text-ink-muted">
                    {doc.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-ink-subtle">
                    <Clock className="h-3 w-3" />
                    {doc.readingTimeMinutes} min
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight text-ink">
                  {doc.title}
                </h3>
                <p className="mt-2 flex-1 text-xs leading-relaxed text-ink-muted">
                  {doc.summary}
                </p>
                <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary group-hover:underline">
                  Read guide
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="ai-docs-heading"
          className="rounded-2xl border border-white/[0.09] bg-surface/75 p-6 sm:p-8"
        >
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-muted">
                <FileText className="h-3.5 w-3.5" />
                Machine-Readable Context
              </div>
              <h2
                id="ai-docs-heading"
                className="text-xl font-semibold tracking-tight text-ink"
              >
                Feed ParrotRank Docs Directly to Your AI Coding Agent
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                Every guide on this site is mirrored in plain Markdown for
                Claude Code, Cursor, ChatGPT, and Perplexity — zero HTML
                scraping required.
              </p>
            </div>
            <div className="grid gap-2.5 font-mono text-xs sm:grid-cols-2">
              {[
                { href: "/docs/llms.txt", label: "/docs/llms.txt" },
                { href: "/docs/llms-full.txt", label: "/docs/llms-full.txt" },
                { href: "/llms.txt", label: "/llms.txt" },
                { href: "/llms-full.txt", label: "/llms-full.txt" },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-recessed px-3.5 py-2 text-ink transition hover:border-white/25"
                >
                  <span>{item.label}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-ink-subtle" />
                </a>
              ))}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="explore-more-heading"
          className="grid gap-6 border-t border-white/[0.07] pt-10 md:grid-cols-2"
        >
          <div className="rounded-2xl border border-white/[0.08] bg-surface/55 p-6">
            <h2
              id="explore-more-heading"
              className="text-base font-semibold text-ink"
            >
              Compare AEO Platforms
            </h2>
            <p className="mt-1.5 text-xs text-ink-muted">
              See how ParrotRank&apos;s open-source agentic workflow compares to
              closed monitoring suites:
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {COMPARISONS.map((cmp) => (
                <Link
                  key={cmp.slug}
                  href={`/vs/${cmp.slug}`}
                  className="rounded-lg border border-white/[0.08] bg-recessed px-3 py-1.5 text-xs font-medium text-ink transition hover:border-white/25"
                >
                  ParrotRank vs. {cmp.competitor}
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-surface/55 p-6">
            <h2 className="text-base font-semibold text-ink">
              Ready to Track Daily AI Citations?
            </h2>
            <p className="mt-1.5 text-xs text-ink-muted">
              Run our free 0–100 AEO homepage scan or start a 7-day ParrotRank
              Cloud trial with code{" "}
              <code className="font-mono text-ink">LAUNCH20</code> (-20% month 1).
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/"
                className="rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-ink transition hover:bg-primary-hover"
              >
                Run Instant Free Scan
              </Link>
              <Link
                href="/pricing"
                className="rounded-lg border border-white/[0.1] bg-recessed px-3.5 py-2 text-xs font-medium text-ink transition hover:border-white/25"
              >
                View Pricing
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
