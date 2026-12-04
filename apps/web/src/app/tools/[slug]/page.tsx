import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight } from "lucide-react";
import { FREE_TOOLS, getFreeTool } from "@/lib/free-tools";
import { getDocBySlug } from "@/lib/docs-content";
import { MarketingHeader } from "@/components/marketing-header";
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
    <div className="min-h-screen bg-teal-canvas bg-teal-radial text-ivory">
      <MarketingHeader />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(structuredData) }}
      />

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-ivory-muted"
          >
            <Link href="/" className="hover:text-ivory">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ivory-subtle" />
            <Link href="/tools" className="hover:text-ivory">
              Free AEO Tools
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ivory-subtle" />
            <span className="font-medium text-lime-bright">{tool.name}</span>
          </nav>

          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ivory-muted hover:text-ivory"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Free AEO Tools
          </Link>
        </div>

        <header className="space-y-3">
          <span className="inline-block rounded-full border border-lime-core/35 bg-lime-core/10 px-2.5 py-0.5 font-mono text-[11px] text-lime-bright">
            {tool.badge}
          </span>
          <h1 className="text-3xl font-bold tracking-[-0.03em] text-ivory sm:text-4xl">
            {tool.name}
          </h1>
          <p className="text-sm text-ivory-muted sm:text-base">{tool.tagline}</p>

          {/* Answer-first AEO summary */}
          <section
            aria-label="About this tool"
            className="rounded-xl border border-teal-border bg-teal-surface/70 p-4"
          >
            <p className="text-sm leading-relaxed text-ivory">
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
          <div className="rounded-2xl border border-teal-border bg-teal-surface/65 p-6">
            <h2
              id="how-it-works-heading"
              className="text-lg font-bold tracking-tight text-ivory"
            >
              How It Works
            </h2>
            <ol className="mt-4 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-ivory-muted marker:font-mono marker:text-lime-bright">
              {tool.howItWorks.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl border border-teal-border bg-teal-surface/65 p-6">
            <h2 className="text-lg font-bold tracking-tight text-ivory">
              What This Tool Evaluates
            </h2>
            <ul className="mt-4 space-y-3">
              {tool.keyChecks.map((check) => (
                <li key={check.label} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-core" />
                  <div>
                    <h3 className="text-sm font-semibold text-ivory">
                      {check.label}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-ivory-muted">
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
            className="text-2xl font-bold tracking-tight text-ivory"
          >
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {tool.faqs.map((faq) => (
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

        <section
          aria-labelledby="related-resources-heading"
          className="rounded-2xl border border-teal-border bg-teal-surface/55 p-6"
        >
          <h2
            id="related-resources-heading"
            className="text-base font-bold text-ivory"
          >
            Continue Your AEO Audit
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {relatedTools.map((rel) => (
              <Link
                key={rel.slug}
                href={`/tools/${rel.slug}`}
                className="group rounded-xl border border-teal-border bg-teal-deep/80 p-4 transition hover:border-lime-core/50"
              >
                <div className="font-mono text-[11px] text-lime-bright">
                  {rel.badge}
                </div>
                <h3 className="mt-1.5 text-sm font-semibold text-ivory group-hover:text-lime-bright">
                  {rel.name}
                </h3>
                <p className="mt-1 text-xs text-ivory-muted">{rel.tagline}</p>
              </Link>
            ))}
            {relatedDoc ? (
              <Link
                href={`/docs/${relatedDoc.slug}`}
                className="group rounded-xl border border-teal-border bg-teal-deep/80 p-4 transition hover:border-lime-core/50"
              >
                <div className="font-mono text-[11px] text-lime-bright">
                  Documentation
                </div>
                <h3 className="mt-1.5 text-sm font-semibold text-ivory group-hover:text-lime-bright">
                  {relatedDoc.title}
                </h3>
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-lime-bright">
                  Read guide <ArrowRight className="h-3 w-3" />
                </p>
              </Link>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}
