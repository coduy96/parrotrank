import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight, Wrench } from "lucide-react";
import { FREE_TOOLS, TOOLS_HUB_FAQS } from "@/lib/free-tools";
import { COMPARISONS } from "@/lib/comparisons";
import { MarketingHeader } from "@/components/marketing-header";
import { escapeJsonLd } from "@/lib/url-safety";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "Free AEO & AI Search Tools (No Signup)",
  description:
    "5 free no-signup AEO tools: llms.txt generator, AI crawler robots.txt checker, JSON-LD AEO validator, ChatGPT citation readiness checker, and comparison page outline generator.",
  keywords: [
    "free AEO tools",
    "llms.txt generator",
    "AI crawler robots.txt checker",
    "JSON-LD AEO validator",
    "ChatGPT citation checker",
    "comparison page outline generator",
  ],
  alternates: {
    canonical: "/tools",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "ParrotRank",
    url: `${APP_URL}/tools`,
    title: "Free AEO & AI Search Optimization Tools | ParrotRank",
    description:
      "5 free no-signup tools to generate /llms.txt, check GPTBot/PerplexityBot/ClaudeBot access, validate JSON-LD, and audit AI citation readiness.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "ParrotRank Free AEO & AI Search Optimization Tools",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    creator: "@parrotrank",
    title: "Free AEO & AI Search Optimization Tools | ParrotRank",
    description:
      "Diagnose why ChatGPT, Perplexity, and Claude cite competitors instead of your brand with 5 free AEO tools.",
    images: ["/twitter-image"],
  },
};

export default function FreeToolsDirectoryPage() {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${APP_URL}/tools#webpage`,
        url: `${APP_URL}/tools`,
        name: "Free AEO & AI Search Optimization Tools",
        description:
          "5 free no-signup tools built for founders, developers, and AI agent operators to audit and improve AI search visibility.",
        isPartOf: { "@id": `${APP_URL}/#website` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: FREE_TOOLS.map((tool, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: tool.name,
            description: tool.description,
            url: `${APP_URL}/tools/${tool.slug}`,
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
            name: "Free AEO Tools",
            item: `${APP_URL}/tools`,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: TOOLS_HUB_FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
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
          <span className="font-medium text-lime-bright">Free AEO Tools</span>
        </nav>

        <header className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-lime-core/30 bg-lime-core/10 px-3 py-1 text-xs font-semibold text-lime-bright">
            <Wrench className="h-3.5 w-3.5" />
            100% Free · No Signup Required
          </div>
          <h1 className="text-3xl font-bold tracking-[-0.035em] text-ivory sm:text-5xl">
            Free AEO &amp; AI Search Optimization Tools
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-ivory-muted sm:text-base">
            Use ParrotRank&apos;s five free diagnostic and generation tools to
            create a standards-compliant{" "}
            <code className="rounded bg-teal-deep px-1.5 py-0.5 font-mono text-xs text-lime-bright">
              /llms.txt
            </code>
            , verify AI crawler permissions in{" "}
            <code className="rounded bg-teal-deep px-1.5 py-0.5 font-mono text-xs text-lime-bright">
              robots.txt
            </code>
            , validate SSR JSON-LD entity schemas, score your domain 0–100, and
            outline high-citation comparison pages.
          </p>
        </header>

        <section aria-labelledby="tool-grid-heading" className="space-y-5">
          <h2 id="tool-grid-heading" className="sr-only">
            Available Free AEO Tools
          </h2>
          <div className="grid gap-5 sm:grid-cols-2">
            {FREE_TOOLS.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group flex flex-col rounded-2xl border border-teal-border bg-teal-surface/75 p-6 transition hover:border-lime-core/60"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-teal-deep px-2.5 py-0.5 font-mono text-[11px] text-lime-bright">
                    {tool.badge}
                  </span>
                  <ArrowRight className="h-4 w-4 text-ivory-subtle transition group-hover:translate-x-0.5 group-hover:text-lime-bright" />
                </div>
                <h3 className="mt-4 text-lg font-bold tracking-tight text-ivory group-hover:text-lime-bright">
                  {tool.name}
                </h3>
                <p className="mt-1.5 flex-1 text-xs leading-relaxed text-ivory-muted">
                  {tool.description}
                </p>
                <div className="mt-4 text-xs font-semibold text-lime-bright">
                  Launch tool →
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="tools-faq-heading" className="space-y-4">
          <h2
            id="tools-faq-heading"
            className="text-2xl font-bold tracking-tight text-ivory"
          >
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {TOOLS_HUB_FAQS.map((faq) => (
              <div
                key={faq.question}
                className="rounded-xl border border-teal-border bg-teal-surface/70 p-5"
              >
                <h3 className="text-base font-semibold text-ivory">
                  {faq.question}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ivory-muted">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-border bg-teal-deep p-6">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-ivory">
              Go from one-off checks to daily AI Search Autopilot
            </h2>
            <p className="text-xs text-ivory-muted">
              Explore our{" "}
              <Link href="/docs" className="text-lime-bright hover:underline">
                Docker &amp; MCP Docs
              </Link>
              , compare{" "}
              {COMPARISONS.map((cmp, idx) => (
                <span key={cmp.slug}>
                  {idx > 0 ? ", " : ""}
                  <Link
                    href={`/vs/${cmp.slug}`}
                    className="text-lime-bright hover:underline"
                  >
                    vs. {cmp.competitor}
                  </Link>
                </span>
              ))}
              , or run the{" "}
              <Link href="/" className="text-lime-bright hover:underline">
                homepage scan
              </Link>
              .
            </p>
          </div>
          <Link
            href="/pricing"
            className="bg-lime-gradient inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-teal-deep transition hover:brightness-110"
          >
            Start 7-Day Free Trial
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      </main>
    </div>
  );
}
