import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { MarketingHeader } from "@/components/marketing-header";
import { PricingClient } from "@/components/marketing/pricing-client";
import { FaqAccordion, type FaqItem } from "@/components/marketing/faq-accordion";
import { SiteFooter } from "@/components/marketing/site-footer";
import { escapeJsonLd } from "@/lib/url-safety";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "Pricing — Cloud Plans & Free Self-Hosted AEO",
  description:
    "Start a 7-day free trial on ParrotRank Cloud ($39 Starter, $99 Growth, $249 Agency; 25% off annual + LAUNCH20 20% off month 1) or self-host free forever under AGPLv3.",
  alternates: {
    canonical: "/pricing",
  },
  openGraph: {
    type: "website",
    siteName: "ParrotRank",
    locale: "en_US",
    url: "/pricing",
    title: "ParrotRank Pricing — Cloud Plans & Free Self-Hosted AEO",
    description:
      "Start a 7-day free trial on ParrotRank Cloud ($39 Starter, $99 Growth, $249 Agency) with bundled LLM telemetry, or self-host free forever under AGPLv3.",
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
    title: "ParrotRank Pricing — Cloud Plans & Free Self-Hosted AEO",
    description:
      "Predictable Cloud plans with all 4 AI search engines bundled, or self-host free forever in 2 Docker containers.",
    images: ["/twitter-image"],
  },
};

const COMPARISON_ROWS: ReadonlyArray<{
  feature: string;
  selfHost: string | boolean;
  starter: string | boolean;
  growth: string | boolean;
  agency: string | boolean;
}> = [
  {
    feature: "Monthly Price (Annual)",
    selfHost: "$0 (BYOK)",
    starter: "$39 ($29/mo)",
    growth: "$99 ($79/mo)",
    agency: "$249 ($199/mo)",
  },
  {
    feature: "Tracked Domains",
    selfHost: "Unlimited",
    starter: "1 domain",
    growth: "5 domains",
    agency: "20 domains",
  },
  {
    feature: "Daily Grounded AI Prompts",
    selfHost: "Unlimited (BYOK)",
    starter: "50 / day",
    growth: "250 / day",
    agency: "1,000 / day",
  },
  {
    feature: "AEO / Comparison Page Runs",
    selfHost: "Unlimited (BYOK)",
    starter: "10 / mo",
    growth: "40 / mo",
    agency: "150 / mo",
  },
  {
    feature: "Bundled OpenAI, Perplexity, Claude & Google AIO",
    selfHost: false,
    starter: true,
    growth: true,
    agency: true,
  },
  {
    feature: "Technical AEO Audit & Hosted /llms.txt",
    selfHost: true,
    starter: true,
    growth: true,
    agency: true,
  },
  {
    feature: "Remote MCP (OAuth 2.1), npm CLI & n8n Node",
    selfHost: true,
    starter: true,
    growth: true,
    agency: true,
  },
  {
    feature: "Off-Site Citation Radar (Reddit, GitHub, X, LinkedIn, G2)",
    selfHost: true,
    starter: false,
    growth: true,
    agency: true,
  },
  {
    feature: "Autonomous Agent Workflows & Approval Queue PRs",
    selfHost: true,
    starter: false,
    growth: true,
    agency: true,
  },
  {
    feature: "White-Label Client Reports",
    selfHost: true,
    starter: false,
    growth: false,
    agency: true,
  },
];

const PRICING_FAQS: readonly FaqItem[] = [
  {
    question: "How does the 7-day free trial and LAUNCH20 20% discount work?",
    answer:
      "Every ParrotRank Cloud tier (Starter, Growth, and Agency) includes a 7-day trial so you can run live multi-LLM visibility sweeps, technical audits, and agent workflows before your first charge. The LAUNCH20 coupon is applied automatically at checkout for 20% off your first billing period.",
  },
  {
    question: "Do I need my own OpenAI, Perplexity, or Anthropic API keys on Cloud?",
    answer:
      "No. All ParrotRank Cloud plans bundle grounded OpenAI web_search, Perplexity Sonar, Anthropic web_search, and Google AI Overviews data out of the box with built-in spend protection. You only bring your own keys (BYOK) when self-hosting the AGPLv3 Docker edition.",
  },
  {
    question: "What is the difference between Self-Hosted (AGPLv3) and ParrotRank Cloud?",
    answer:
      "The open-source Self-Hosted edition includes the full web dashboard, PostgreSQL + pg-boss worker, Remote MCP server, npm CLI, and zero feature paywalls — you host the 2 Docker containers and plug in your own encrypted BYOK provider keys. ParrotRank Cloud eliminates ops and API key billing by managing hosting, updates, and all AI/SERP providers under one predictable subscription.",
  },
  {
    question: "How do Burst Credit Packs work?",
    answer:
      "Burst Credit Packs ($25 for +25 credits or $75 for +90 credits) are one-time, non-expiring add-ons for any active Cloud subscription. They are ideal for large site migrations, product launches, or agency onboarding sprints when you need extra comparison runs without changing your monthly tier.",
  },
  {
    question: "How are invoicing, taxes, and VAT handled?",
    answer:
      "ParrotRank Cloud billing is processed by Polar.sh as our Merchant of Record (MoR). Polar automatically calculates and remits global sales tax and VAT, and issues compliant business invoices you can download anytime from Workspace Settings.",
  },
  {
    question: "Can I cancel or switch plans at any time?",
    answer:
      "Yes. You can upgrade, downgrade, or cancel directly from your Workspace Settings billing portal with zero sales calls or lock-in. Annual plans lock in up to 25% savings compared to monthly billing.",
  },
];

const PRICING_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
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
          name: "Pricing",
          item: `${APP_URL}/pricing`,
        },
      ],
    },
    {
      "@type": "FAQPage",
      mainEntity: PRICING_FAQS.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    },
  ],
};

function renderMatrixCell(val: string | boolean, highlight = false) {
  if (typeof val === "boolean") {
    return val ? (
      <span className="inline-flex items-center justify-center">
        <Check
          className={`h-4 w-4 ${highlight ? "text-lime-bright" : "text-lime-core"}`}
          aria-label="Included"
        />
      </span>
    ) : (
      <span className="inline-flex items-center justify-center">
        <Minus className="h-4 w-4 text-ivory-subtle/70" aria-label="Not included" />
      </span>
    );
  }
  return (
    <span
      className={`tabular-nums-metric text-xs font-medium ${
        highlight ? "text-ivory" : "text-ivory-muted"
      }`}
    >
      {val}
    </span>
  );
}

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-teal-canvas bg-teal-radial text-ivory">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(PRICING_JSON_LD) }}
      />

      <MarketingHeader />

      <main
        id="main-content"
        className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
      >
        <PricingClient />

        {/* Scannable Feature Comparison Matrix */}
        <section
          aria-labelledby="compare-plans-heading"
          className="mt-20 border-t border-teal-border/70 pt-14"
        >
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-lime-bright">
              Feature Breakdown
            </p>
            <h2
              id="compare-plans-heading"
              className="heading-display mt-2 text-2xl font-bold text-ivory sm:text-3xl"
            >
              Compare Self-Hosted vs. Cloud Plans
            </h2>
            <p className="mt-2 text-sm text-ivory-muted">
              Every plan runs the same open-source core engine — pick self-host
              for BYOK sovereignty or Cloud for turnkey bundled telemetry.
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-teal-border bg-teal-surface/65">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-teal-border bg-teal-deep/85">
                  <th
                    scope="col"
                    className="px-4 py-4 font-semibold text-ivory sm:px-6"
                  >
                    Capability
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-4 text-center font-semibold text-ivory-muted"
                  >
                    Self-Host
                    <span className="mt-0.5 block font-mono text-[10px] font-normal text-ivory-subtle">
                      AGPLv3
                    </span>
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-4 text-center font-semibold text-ivory"
                  >
                    Starter
                    <span className="mt-0.5 block font-mono text-[10px] font-normal text-ivory-subtle">
                      $39/mo
                    </span>
                  </th>
                  <th
                    scope="col"
                    className="bg-lime-core/10 px-4 py-4 text-center font-bold text-lime-bright"
                  >
                    Growth
                    <span className="mt-0.5 block font-mono text-[10px] font-medium text-lime-bright/85">
                      $99/mo · Popular
                    </span>
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-4 text-center font-semibold text-ivory"
                  >
                    Agency
                    <span className="mt-0.5 block font-mono text-[10px] font-normal text-ivory-subtle">
                      $249/mo
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-teal-border/70">
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.feature}
                    className="transition-colors hover:bg-teal-elevated/40"
                  >
                    <th
                      scope="row"
                      className="px-4 py-3.5 font-medium text-ivory sm:px-6"
                    >
                      {row.feature}
                    </th>
                    <td className="px-4 py-3.5 text-center">
                      {renderMatrixCell(row.selfHost)}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      {renderMatrixCell(row.starter)}
                    </td>
                    <td className="bg-lime-core/5 px-4 py-3.5 text-center">
                      {renderMatrixCell(row.growth, true)}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      {renderMatrixCell(row.agency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Pricing FAQ Section */}
        <section
          aria-labelledby="pricing-faq-heading"
          className="mt-20 border-t border-teal-border/70 pt-14"
        >
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-lime-bright">
              Pricing &amp; Billing FAQ
            </p>
            <h2
              id="pricing-faq-heading"
              className="heading-display mt-2 text-2xl font-bold text-ivory sm:text-3xl"
            >
              Common questions about plans, trials &amp; self-hosting
            </h2>
          </div>

          <FaqAccordion items={PRICING_FAQS} defaultOpenIndex={0} />
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
