import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/marketing/site-footer";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service governing ParrotRank Cloud subscriptions, OAuth 2.1 agent access, acceptable use, and the open-source AGPLv3 self-hosted license.",
  alternates: {
    canonical: "/terms",
  },
  openGraph: {
    type: "website",
    siteName: "ParrotRank",
    locale: "en_US",
    url: "/terms",
    title: "Terms of Service | ParrotRank",
    description:
      "Terms of Service for ParrotRank Cloud, API/CLI/MCP integrations, Polar.sh billing, and AGPLv3 self-hosted software.",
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
    title: "Terms of Service | ParrotRank",
    description:
      "Terms of Service for ParrotRank Cloud, OAuth 2.1 integrations, and Polar.sh subscriptions.",
    images: ["/twitter-image"],
  },
};

export default function TermsOfServicePage() {
  return (
    <div className="flex min-h-screen flex-col bg-teal-canvas text-ivory">
      <MarketingHeader />
      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8 lg:py-16"
      >
        <div className="rounded-2xl border border-teal-border bg-teal-surface/75 p-6 sm:p-10">
          <p className="font-mono text-xs uppercase tracking-wider text-lime-bright">
            Legal · Effective December 5, 2026
          </p>
          <h1 className="heading-display mt-2 text-3xl font-bold text-ivory sm:text-4xl">
            Terms of Service
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ivory-muted">
            By accessing or using ParrotRank Cloud at{" "}
            <Link href="/" className="text-lime-bright hover:underline">
              https://parrotrank.com
            </Link>
            , you agree to these Terms of Service. Self-hosted installations are
            governed by the GNU Affero General Public License v3 (AGPLv3).
          </p>

          <div className="mt-8 space-y-7 text-sm leading-relaxed text-ivory-muted">
            <section>
              <h2 className="text-lg font-semibold text-ivory">
                1. Accounts &amp; Authentication
              </h2>
              <p className="mt-2">
                You authenticate to ParrotRank Cloud using a verified Google or
                GitHub account. You are responsible for maintaining the security
                of your OAuth provider account, workspace API keys, and any OAuth
                2.1 agents authorized through your workspace.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-ivory">
                2. Acceptable Use
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  Only scan, monitor, or configure domains and repositories you
                  own or have authorization to audit.
                </li>
                <li>
                  Do not attempt to bypass rate limits, spend caps, SSRF
                  protections, or probe private/internal network addresses.
                </li>
                <li>
                  Human-in-the-loop GitHub pull requests generated via ParrotRank
                  remain your responsibility to review before merging.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-ivory">
                3. Subscriptions, Trials &amp; Billing
              </h2>
              <p className="mt-2">
                Paid Cloud plans and Burst Credit Packs are billed through
                Polar.sh as Merchant of Record. Subscriptions automatically renew
                unless canceled before the end of the trial or billing period.
                Plan quotas and daily prompt limits are listed on{" "}
                <Link
                  href="/pricing"
                  className="text-lime-bright hover:underline"
                >
                  /pricing
                </Link>
                .
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-ivory">
                4. Disclaimer &amp; Contact
              </h2>
              <p className="mt-2">
                ParrotRank is provided &quot;as is&quot; without warranties of
                uninterrupted uptime or specific search ranking outcomes. Third-party
                AI search outputs reflect upstream model responses at the time of
                measurement. Questions can be sent to{" "}
                <a
                  href="mailto:support@parrotrank.com"
                  className="text-lime-bright hover:underline"
                >
                  support@parrotrank.com
                </a>
                .
              </p>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
