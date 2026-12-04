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
    <div className="min-h-screen bg-teal-canvas bg-teal-radial text-ivory">
      <MarketingHeader />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(structuredData) }}
      />

      <main id="main-content" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-12">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ivory-muted"
        >
          <Link href="/" className="hover:text-ivory">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-ivory-subtle" />
          <span className="font-medium text-lime-bright">Documentation</span>
        </nav>

        <header className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-lime-core/30 bg-lime-core/10 px-3 py-1 text-xs font-semibold text-lime-bright">
            <BookOpen className="h-3.5 w-3.5" />
            Developer &amp; AI Agent Documentation
          </div>
          <h1 className="text-3xl font-bold tracking-[-0.035em] text-ivory sm:text-5xl">
            ParrotRank Documentation
          </h1>
          <p className="text-sm leading-relaxed text-ivory-muted sm:text-base">
            ParrotRank is an open-source (AGPLv3), agent-first AI Search
            Visibility (AEO/GEO) &amp; SEO engine. Follow these guides to deploy
            with 2-container Docker Compose, connect Claude Code or ChatGPT via
            OAuth 2.1 MCP and the npm CLI, serve dynamic{" "}
            <code className="rounded bg-teal-deep px-1.5 py-0.5 font-mono text-xs text-lime-bright">
              /llms.txt
            </code>{" "}
            with live AI bot logs, or automate via n8n and REST API v1.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/docs/quickstart"
              className="bg-lime-gradient inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110"
            >
              <Terminal className="h-3.5 w-3.5" />
              Start 60-Second Quickstart
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center gap-2 rounded-lg border border-teal-border bg-teal-surface px-4 py-2.5 text-xs font-semibold text-ivory transition hover:border-lime-core/50 hover:text-lime-bright"
            >
              Try 5 Free AEO Tools
            </Link>
          </div>
        </header>

        <section aria-labelledby="guides-heading" className="space-y-5">
          <h2
            id="guides-heading"
            className="text-xl font-bold tracking-tight text-ivory"
          >
            Core Guides &amp; References
          </h2>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {DOC_PAGES.map((doc) => (
              <Link
                key={doc.slug}
                href={`/docs/${doc.slug}`}
                className="group flex flex-col rounded-2xl border border-teal-border bg-teal-surface/75 p-6 transition hover:border-lime-core/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-teal-deep px-2.5 py-0.5 font-mono text-[11px] text-lime-bright">
                    {doc.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-ivory-subtle">
                    <Clock className="h-3 w-3" />
                    {doc.readingTimeMinutes} min
                  </span>
                </div>
                <h3 className="mt-4 text-base font-bold tracking-tight text-ivory group-hover:text-lime-bright">
                  {doc.title}
                </h3>
                <p className="mt-2 flex-1 text-xs leading-relaxed text-ivory-muted">
                  {doc.summary}
                </p>
                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-lime-bright">
                  Read guide
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="ai-docs-heading"
          className="rounded-2xl border border-lime-core/35 bg-teal-surface/80 p-6 sm:p-8"
        >
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-1.5 font-mono text-xs text-lime-bright">
                <FileText className="h-3.5 w-3.5" />
                Machine-Readable Context
              </div>
              <h2
                id="ai-docs-heading"
                className="text-xl font-bold tracking-tight text-ivory"
              >
                Feed ParrotRank Docs Directly to Your AI Coding Agent
              </h2>
              <p className="text-sm leading-relaxed text-ivory-muted">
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
                  className="inline-flex items-center justify-between gap-2 rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2 text-lime-bright transition hover:border-lime-core/60"
                >
                  <span>{item.label}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="explore-more-heading"
          className="grid gap-6 border-t border-teal-border/80 pt-10 md:grid-cols-2"
        >
          <div className="rounded-2xl border border-teal-border bg-teal-surface/55 p-6">
            <h2
              id="explore-more-heading"
              className="text-base font-bold text-ivory"
            >
              Compare AEO Platforms
            </h2>
            <p className="mt-1.5 text-xs text-ivory-muted">
              See how ParrotRank&apos;s open-source agentic workflow compares to
              closed monitoring suites:
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {COMPARISONS.map((cmp) => (
                <Link
                  key={cmp.slug}
                  href={`/vs/${cmp.slug}`}
                  className="rounded-lg border border-teal-border bg-teal-deep px-3 py-1.5 text-xs font-medium text-ivory transition hover:border-lime-core/50 hover:text-lime-bright"
                >
                  ParrotRank vs. {cmp.competitor}
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-teal-border bg-teal-surface/55 p-6">
            <h2 className="text-base font-bold text-ivory">
              Ready to Track Daily AI Citations?
            </h2>
            <p className="mt-1.5 text-xs text-ivory-muted">
              Run our free 0–100 AEO homepage scan or start a 7-day ParrotRank
              Cloud trial with code{" "}
              <code className="text-lime-bright">LAUNCH20</code> (-20% month 1).
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/"
                className="rounded-lg bg-lime-gradient px-3.5 py-2 text-xs font-bold text-teal-deep transition hover:brightness-110"
              >
                Run Instant Free Scan
              </Link>
              <Link
                href="/pricing"
                className="rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2 text-xs font-semibold text-ivory transition hover:border-lime-core/50 hover:text-lime-bright"
              >
                View Pricing
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
