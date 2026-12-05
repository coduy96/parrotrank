import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { COMPARISONS, getComparison } from "@/lib/comparisons";
import { escapeJsonLd } from "@/lib/url-safety";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

export function generateStaticParams() {
  return COMPARISONS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const spec = getComparison(slug);
  if (!spec) return {};

  const canonicalPath = `/vs/${spec.slug}`;
  return {
    title: spec.headline,
    description: spec.summary,
    keywords: spec.keywords,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "article",
      locale: "en_US",
      siteName: "ParrotRank",
      url: `${APP_URL}${canonicalPath}`,
      title: `${spec.headline} | ParrotRank`,
      description: spec.summary,
      modifiedTime: `${spec.updatedAt}T00:00:00.000Z`,
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: `${spec.headline} — ParrotRank`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      creator: "@parrotrank",
      title: `${spec.headline} | ParrotRank`,
      description: spec.summary,
      images: ["/twitter-image"],
    },
  };
}

export default async function ComparisonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const spec = getComparison(slug);
  if (!spec) notFound();

  const canonicalUrl = `${APP_URL}/vs/${spec.slug}`;
  const siblingComparisons = COMPARISONS.filter((c) => c.slug !== spec.slug);

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${canonicalUrl}#article`,
        headline: spec.headline,
        description: spec.summary,
        keywords: spec.keywords.join(", "),
        datePublished: "2026-03-01T00:00:00.000Z",
        dateModified: `${spec.updatedAt}T00:00:00.000Z`,
        inLanguage: "en-US",
        url: canonicalUrl,
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": canonicalUrl,
        },
        author: { "@id": `${APP_URL}/#organization` },
        publisher: { "@id": `${APP_URL}/#organization` },
        about: [
          { "@id": `${APP_URL}/#software` },
          {
            "@type": "SoftwareApplication",
            name: spec.competitor,
            applicationCategory: "BusinessApplication",
          },
        ],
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
            name: `ParrotRank vs. ${spec.competitor}`,
            item: canonicalUrl,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: spec.faqs.map((faq) => ({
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
    <div className="flex min-h-screen flex-col bg-canvas bg-obsidian-spotlight text-ink">
      <MarketingHeader />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(structuredData) }}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl flex-1 space-y-10 px-4 py-12 sm:px-6 lg:px-8"
      >
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted"
        >
          <Link href="/" className="hover:text-ink">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
          <span className="font-medium text-ink">
            ParrotRank vs. {spec.competitor}
          </span>
        </nav>

        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-surface px-3 py-1 text-xs font-medium text-ink-muted">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              2026 AEO Platform Comparison
            </div>
            <time
              dateTime={spec.updatedAt}
              className="font-mono text-xs text-ink-subtle"
            >
              Updated {spec.updatedAt}
            </time>
          </div>
          <h1 className="heading-display text-display-gradient text-3xl font-semibold sm:text-5xl">
            {spec.headline}
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-ink-muted">
            {spec.quickAnswer}
          </p>
        </header>

        <section
          aria-labelledby="quick-verdict-heading"
          className="rounded-2xl border border-white/[0.12] bg-surface p-6"
        >
          <h2
            id="quick-verdict-heading"
            className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle"
          >
            Quick Verdict
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink">
            {spec.verdict}
          </p>
        </section>

        <section
          aria-labelledby="comparison-table-heading"
          className="space-y-4"
        >
          <h2
            id="comparison-table-heading"
            className="text-2xl font-semibold tracking-tight text-ink"
          >
            Side-by-Side Feature Comparison
          </h2>
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-recessed">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">
                  ParrotRank vs. {spec.competitor} feature and pricing
                  comparison
                </caption>
                <thead className="border-b border-white/[0.08] bg-surface/80 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                  <tr>
                    <th scope="col" className="px-5 py-3.5 font-medium">
                      Capability
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3.5 font-semibold text-primary"
                    >
                      ParrotRank
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-medium">
                      {spec.competitor}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {spec.rows.map((row) => (
                    <tr key={row.feature} className="hover:bg-white/[0.02]">
                      <th
                        scope="row"
                        className="px-5 py-4 font-medium text-ink"
                      >
                        {row.feature}
                      </th>
                      <td className="px-5 py-4 text-ink">
                        <span className="inline-flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-signal-emerald" />
                          <span>{row.parrotrank}</span>
                        </span>
                      </td>
                      <td className="px-5 py-4 text-ink-muted">
                        {row.competitor}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="who-should-choose-heading"
          className="space-y-4"
        >
          <h2
            id="who-should-choose-heading"
            className="text-2xl font-semibold tracking-tight text-ink"
          >
            Who Should Choose Which Platform?
          </h2>
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-primary/35 bg-surface p-6">
              <h3 className="text-base font-semibold text-ink">
                Choose ParrotRank if you need…
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink-muted">
                {spec.bestForParrotRank.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-signal-emerald" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-recessed p-6">
              <h3 className="text-base font-semibold text-ink">
                Consider {spec.competitor} if you need…
              </h3>
              <ul className="mt-3 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-ink-muted">
                {spec.bestForCompetitor.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section aria-labelledby="vs-faq-heading" className="space-y-4">
          <h2
            id="vs-faq-heading"
            className="text-2xl font-semibold tracking-tight text-ink"
          >
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {spec.faqs.map((faq) => (
              <div
                key={faq.question}
                className="rounded-xl border border-white/[0.08] bg-surface/70 p-5"
              >
                <h3 className="text-base font-medium text-ink">
                  {faq.question}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="more-comparisons-heading"
          className="rounded-2xl border border-white/[0.08] bg-surface/55 p-6"
        >
          <h2
            id="more-comparisons-heading"
            className="text-base font-semibold text-ink"
          >
            Compare Other AEO Platforms &amp; Resources
          </h2>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {siblingComparisons.map((cmp) => (
              <Link
                key={cmp.slug}
                href={`/vs/${cmp.slug}`}
                className="rounded-lg border border-white/[0.08] bg-recessed px-3.5 py-2 text-xs font-medium text-ink transition hover:border-white/25"
              >
                ParrotRank vs. {cmp.competitor}
              </Link>
            ))}
            <Link
              href="/tools"
              className="rounded-lg border border-white/[0.08] bg-recessed px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:border-white/25 hover:text-ink"
            >
              5 Free AEO Tools
            </Link>
            <Link
              href="/docs"
              className="rounded-lg border border-white/[0.08] bg-recessed px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:border-white/25 hover:text-ink"
            >
              Docker &amp; MCP Docs
            </Link>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.09] bg-surface p-6">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              Benchmark your domain against {spec.competitor} in 10 seconds
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Run our free homepage AEO scan or start a 7-day Cloud trial with
              code <code className="font-mono text-ink">LAUNCH20</code>.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-ink transition hover:bg-primary-hover"
            >
              Run Free AI Search Scan
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-recessed px-5 py-2.5 text-sm font-medium text-ink transition hover:border-white/25"
            >
              View Pricing
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
