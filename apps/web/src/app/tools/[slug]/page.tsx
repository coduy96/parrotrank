import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight } from "lucide-react";
import { FREE_TOOLS, getFreeTool } from "@/lib/free-tools";
import { getDocBySlug } from "@/lib/docs-content";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { FreeToolWorkbench } from "@/components/tools/free-tool-workbench";
import { escapeJsonLd } from "@/lib/url-safety";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

export function generateStaticParams() {
  return FREE_TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getFreeTool(slug);
  if (!tool) return { title: "Free AEO Tools" };

  const canonicalPath = `/tools/${tool.slug}`;
  return {
    title: `${tool.name} (Free AEO Tool)`,
    description: tool.description,
    keywords: tool.keywords,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName: "ParrotRank",
      url: `${APP_URL}${canonicalPath}`,
      title: `${tool.name} (Free No-Signup Tool) | ParrotRank`,
      description: tool.description,
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: `${tool.name} — Free AEO Tool by ParrotRank`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      creator: "@parrotrank",
      title: `${tool.name} (Free Tool) | ParrotRank`,
      description: tool.tagline,
      images: ["/twitter-image"],
    },
  };
}

export default async function FreeToolPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getFreeTool(slug);
  if (!tool) notFound();

  const canonicalUrl = `${APP_URL}/tools/${tool.slug}`;
  const relatedDoc = getDocBySlug(tool.relatedDocSlug);
  const relatedTools = tool.relatedToolSlugs
    .map((s) => getFreeTool(s))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "@id": `${canonicalUrl}#app`,
        name: tool.name,
        description: tool.description,
        url: canonicalUrl,
        applicationCategory: "DeveloperApplication",
        applicationSubCategory: "Answer Engine Optimization (AEO)",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        featureList: tool.keyChecks.map((c) => `${c.label}: ${c.detail}`),
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
        },
        publisher: { "@id": `${APP_URL}/#organization` },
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
          {
            "@type": "ListItem",
            position: 3,
            name: tool.name,
            item: canonicalUrl,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: tool.faqs.map((faq) => ({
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted"
          >
            <Link href="/" className="hover:text-ink">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
            <Link href="/tools" className="hover:text-ink">
              Free AEO Tools
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
            <span className="font-medium text-ink">{tool.name}</span>
          </nav>

          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Free AEO Tools
          </Link>
        </div>

        <header className="space-y-3">
          <span className="inline-block rounded-full border border-white/[0.1] bg-surface px-2.5 py-0.5 font-mono text-[11px] text-ink-muted">
            {tool.badge}
          </span>
          <h1 className="heading-display text-display-gradient text-3xl font-semibold sm:text-4xl">
            {tool.name}
          </h1>
          <p className="text-sm text-ink-muted sm:text-base">{tool.tagline}</p>

          <section
            aria-label="About this tool"
            className="rounded-xl border border-white/[0.08] bg-surface/70 p-4"
          >
            <p className="text-sm leading-relaxed text-ink">
              {tool.quickAnswer}
            </p>
          </section>
        </header>

        <section aria-label={`${tool.name} interactive workbench`}>
          <FreeToolWorkbench tool={tool} />
        </section>

        <section
          aria-labelledby="how-it-works-heading"
          className="grid gap-6 md:grid-cols-2"
        >
          <div className="rounded-2xl border border-white/[0.08] bg-surface/65 p-6">
            <h2
              id="how-it-works-heading"
              className="text-lg font-semibold tracking-tight text-ink"
            >
              How It Works
            </h2>
            <ol className="mt-4 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-ink-muted marker:font-mono marker:text-ink">
              {tool.howItWorks.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-surface/65 p-6">
            <h2 className="text-lg font-semibold tracking-tight text-ink">
              What This Tool Evaluates
            </h2>
            <ul className="mt-4 space-y-3">
              {tool.keyChecks.map((check) => (
                <li key={check.label} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-signal-emerald" />
                  <div>
                    <h3 className="text-sm font-medium text-ink">
                      {check.label}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                      {check.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="tool-faq-heading" className="space-y-4">
          <h2
            id="tool-faq-heading"
            className="text-2xl font-semibold tracking-tight text-ink"
          >
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {tool.faqs.map((faq) => (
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
          aria-labelledby="related-resources-heading"
          className="rounded-2xl border border-white/[0.08] bg-surface/55 p-6"
        >
          <h2
            id="related-resources-heading"
            className="text-base font-semibold text-ink"
          >
            Continue Your AEO Audit
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {relatedTools.map((rel) => (
              <Link
                key={rel.slug}
                href={`/tools/${rel.slug}`}
                className="group rounded-xl border border-white/[0.08] bg-recessed p-4 transition hover:border-white/25"
              >
                <div className="font-mono text-[11px] text-ink-subtle">
                  {rel.badge}
                </div>
                <h3 className="mt-1.5 text-sm font-medium text-ink group-hover:text-white">
                  {rel.name}
                </h3>
                <p className="mt-1 text-xs text-ink-muted">{rel.tagline}</p>
              </Link>
            ))}
            {relatedDoc ? (
              <Link
                href={`/docs/${relatedDoc.slug}`}
                className="group rounded-xl border border-white/[0.08] bg-recessed p-4 transition hover:border-white/25"
              >
                <div className="font-mono text-[11px] text-ink-subtle">
                  Documentation
                </div>
                <h3 className="mt-1.5 text-sm font-medium text-ink group-hover:text-white">
                  {relatedDoc.title}
                </h3>
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-ink-muted group-hover:text-ink">
                  Read guide <ArrowRight className="h-3 w-3" />
                </p>
              </Link>
            ) : null}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
