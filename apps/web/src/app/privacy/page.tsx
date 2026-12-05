import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/marketing/site-footer";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How ParrotRank handles Google and GitHub OAuth sign-in data, workspace telemetry, AES-256-GCM encrypted BYOK credentials, and Polar.sh billing records.",
  alternates: {
    canonical: "/privacy",
  },
  openGraph: {
    type: "website",
    siteName: "ParrotRank",
    locale: "en_US",
    url: "/privacy",
    title: "Privacy Policy | ParrotRank",
    description:
      "ParrotRank privacy practices for Google and GitHub OAuth sign-in, encrypted secrets, AI visibility telemetry, and Polar.sh billing.",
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
    title: "Privacy Policy | ParrotRank",
    description:
      "ParrotRank privacy practices for OAuth sign-in, encrypted workspace credentials, and AI search telemetry.",
    images: ["/twitter-image"],
  },
};

export default function PrivacyPolicyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <MarketingHeader />
      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8 lg:py-16"
      >
        <div className="rounded-2xl border border-white/[0.08] bg-surface/75 p-6 sm:p-10">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-subtle">
            Legal · Effective December 5, 2026
          </p>
          <h1 className="heading-display mt-2 text-3xl font-semibold text-ink sm:text-4xl">
            Privacy Policy
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            ParrotRank (&quot;we&quot;, &quot;our&quot;, or &quot;ParrotRank&quot;)
            operates the ParrotRank Cloud application at{" "}
            <Link href="/" className="text-ink underline underline-offset-4 hover:text-white">
              https://parrotrank.com
            </Link>{" "}
            and publishes open-source self-hosted software under AGPLv3. This
            Privacy Policy explains what information we collect and how we use
            and protect it.
          </p>

          <div className="mt-8 space-y-7 text-sm leading-relaxed text-ink-muted">
            <section>
              <h2 className="text-lg font-semibold text-ink">
                1. Information We Collect
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  <strong className="text-ink">
                    OAuth Account Profile (Google &amp; GitHub):
                  </strong>{" "}
                  When you sign in with Google or GitHub, we receive your name,
                  verified email address, and profile avatar URL solely to create
                  and authenticate your ParrotRank account and personal
                  workspace. We request only basic identity scopes (
                  <code className="font-mono text-ink">
                    openid email profile
                  </code>{" "}
                  for Google;{" "}
                  <code className="font-mono text-ink">
                    read:user user:email
                  </code>{" "}
                  for GitHub).
                </li>
                <li>
                  <strong className="text-ink">
                    Workspace &amp; Project Data:
                  </strong>{" "}
                  Domains, brand names, tracked prompts, AI visibility results,
                  technical AEO audit snapshots, Brand Memory entries, and hosted{" "}
                  <code className="font-mono text-ink">/llms.txt</code>{" "}
                  documents you store in your workspace.
                </li>
                <li>
                  <strong className="text-ink">
                    Encrypted Credentials:
                  </strong>{" "}
                  OAuth provider tokens are encrypted at rest, and optional BYOK
                  AI provider API keys are encrypted with AES-256-GCM bound to
                  your workspace ID.
                </li>
                <li>
                  <strong className="text-ink">
                    Billing Metadata (Polar.sh):
                  </strong>{" "}
                  Cloud subscriptions and checkout tax/invoicing are processed by
                  Polar.sh as Merchant of Record. ParrotRank stores only
                  non-sensitive subscription tier, status, and customer/order
                  identifiers.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-ink">
                2. How We Use Information
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  Authenticate your session and isolate workspace data across
                  web, CLI, n8n, and OAuth 2.1 MCP clients.
                </li>
                <li>
                  Execute scheduled AI search visibility probes, citation gap
                  scans, technical AEO audits, and human-approved GitHub PR
                  drafts on your configured domains.
                </li>
                <li>
                  Prevent abuse, enforce rate limits and daily spend caps, and
                  maintain service reliability.
                </li>
              </ul>
              <p className="mt-3">
                We do not sell your personal information or use your Google or
                GitHub user data for advertising, profiling, or third-party AI
                model training.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-ink">
                3. Data Retention &amp; Security
              </h2>
              <p className="mt-2">
                Session cookies are HTTPS-only, signed, and short-lived. Public
                free scan logs, bot telemetry events, and expired OAuth tokens
                are pruned automatically on a recurring retention schedule. You
                can revoke CLI/MCP OAuth tokens or delete workspace API keys and
                BYOK secrets at any time from{" "}
                <Link
                  href="/app/settings"
                  className="text-ink underline underline-offset-4 hover:text-white"
                >
                  Workspace Settings
                </Link>
                .
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-ink">
                4. Data Deletion &amp; Contact
              </h2>
              <p className="mt-2">
                To request export or deletion of your ParrotRank Cloud account
                and workspace data, email{" "}
                <a
                  href="mailto:support@parrotrank.com"
                  className="text-ink underline underline-offset-4 hover:text-white"
                >
                  support@parrotrank.com
                </a>
                . For self-hosted Docker deployments, all data remains exclusively
                in your own PostgreSQL database.
              </p>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
