import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { MarketingHeader } from "@/components/marketing-header";
import { COMPARISONS, getComparison } from "@/lib/comparisons";
import { escapeJsonLd } from "@/lib/url-safety";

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
  return {
    title: `${spec.headline} — ParrotRank`,
    description: spec.summary,
    alternates: {
      canonical: `/vs/${spec.slug}`,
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

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: spec.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  return (
    <div className="min-h-screen bg-teal-canvas bg-teal-radial text-ivory">
      <MarketingHeader />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(faqJsonLd) }}
      />

      <main className="mx-auto max-w-5xl px-6 py-14 space-y-10">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-border bg-teal-surface/90 px-3 py-1 text-xs font-medium text-lime-bright">
            <Sparkles className="h-3.5 w-3.5" />
            2026 AEO Platform Comparison
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
            {spec.headline}
          </h1>
          <p className="max-w-3xl text-base text-ivory-muted">{spec.summary}</p>
        </div>

        <section className="rounded-2xl border border-lime-core/40 bg-teal-surface p-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-lime-bright">
            Quick Verdict
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ivory">
            {spec.verdict}
          </p>
        </section>

        <section className="overflow-hidden rounded-2xl border border-teal-border bg-teal-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-teal-border bg-teal-deep text-xs uppercase tracking-wider text-ivory-subtle">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Capability</th>
                  <th className="px-5 py-3.5 font-semibold text-lime-bright">
                    ParrotRank
                  </th>
                  <th className="px-5 py-3.5 font-semibold">
                    {spec.competitor}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-teal-border/70">
                {spec.rows.map((row) => (
                  <tr key={row.feature}>
                    <td className="px-5 py-4 font-medium text-ivory">
                      {row.feature}
                    </td>
                    <td className="px-5 py-4 text-lime-bright">
                      <span className="inline-flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-core" />
                        <span>{row.parrotrank}</span>
                      </span>
                    </td>
                    <td className="px-5 py-4 text-ivory-muted">
                      {row.competitor}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-bold tracking-tight">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {spec.faqs.map((faq) => (
              <div
                key={faq.question}
                className="rounded-xl border border-teal-border bg-teal-surface p-5"
              >
                <h3 className="text-base font-semibold text-ivory">
                  {faq.question}
                </h3>
                <p className="mt-2 text-sm text-ivory-muted">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-border bg-teal-deep p-6">
          <div>
            <h2 className="text-lg font-bold text-ivory">
              Benchmark your domain against {spec.competitor} in 10 seconds
            </h2>
            <p className="mt-1 text-sm text-ivory-muted">
              Run our free homepage AEO scan or start a 7-day Cloud trial with
              code <code className="text-lime-bright">LAUNCH20</code>.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-lime-gradient px-5 py-2.5 text-sm font-semibold text-teal-deep shadow-lg shadow-lime-core/20 transition hover:brightness-110"
            >
              Run Free AI Search Scan
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-xl border border-teal-border bg-teal-surface px-5 py-2.5 text-sm font-medium text-ivory transition hover:border-lime-core/50 hover:text-lime-bright"
            >
              View Pricing
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
