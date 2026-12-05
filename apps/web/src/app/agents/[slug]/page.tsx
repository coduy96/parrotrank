import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
} from "lucide-react";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { CopyButton } from "@/components/app/copy-button";
import {
  AGENT_INTEGRATIONS,
  getAgentIntegration,
  type AgentConnectionMethod,
} from "@/lib/agents-content";
import { escapeJsonLd } from "@/lib/url-safety";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

function getMethodMeta(method: AgentConnectionMethod) {
  switch (method) {
    case "mcp":
      return {
        label: "Streamable HTTP MCP · OAuth 2.1",
        Icon: Bot,
      };
    case "cli":
      return {
        label: "npm CLI + SKILL.md",
        Icon: Terminal,
      };
    case "n8n":
      return {
        label: "n8n Community Node",
        Icon: Workflow,
      };
  }
}

export function generateStaticParams() {
  return AGENT_INTEGRATIONS.map((agent) => ({ slug: agent.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const spec = getAgentIntegration(slug);
  if (!spec) return {};

  const canonicalPath = `/agents/${spec.slug}`;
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

export default async function AgentIntegrationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const spec = getAgentIntegration(slug);
  if (!spec) notFound();

  const canonicalUrl = `${APP_URL}/agents/${spec.slug}`;
  const siblingAgents = AGENT_INTEGRATIONS.filter((a) => a.slug !== spec.slug);
  const { label: methodLabel, Icon: MethodIcon } = getMethodMeta(
    spec.connectionMethod
  );

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle",
        "@id": `${canonicalUrl}#article`,
        headline: spec.headline,
        description: spec.summary,
        keywords: spec.keywords.join(", "),
        datePublished: "2026-12-05T00:00:00.000Z",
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
            name: spec.name,
            applicationCategory: "DeveloperApplication",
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
            name: "AI Agents",
            item: `${APP_URL}/agents`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: `${spec.name} Integration`,
            item: canonicalUrl,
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
        className="mx-auto w-full min-w-0 max-w-5xl flex-1 space-y-10 px-4 py-12 sm:px-6 lg:px-8"
      >
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted"
        >
          <Link href="/" className="hover:text-ink">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
          <Link href="/agents" className="hover:text-ink">
            Agents
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
          <span className="font-medium text-ink">{spec.name}</span>
        </nav>

        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/[0.08] px-3 py-1 text-xs font-medium text-primary">
              <MethodIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {spec.badge}
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-surface px-3 py-1 font-mono text-[11px] text-ink-muted">
              {methodLabel}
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
            {spec.summary}
          </p>
        </header>

        {/* Quick Answer AEO Box */}
        <section
          aria-labelledby="quick-answer-heading"
          className="rounded-2xl border border-white/[0.12] bg-surface p-6"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <h2
              id="quick-answer-heading"
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle"
            >
              Quick Answer
            </h2>
          </div>
          <p className="mt-2.5 break-words text-sm leading-relaxed text-ink">
            {spec.quickAnswer}
          </p>
        </section>

        {/* Copyable Setup Snippet & Steps */}
        <section aria-labelledby="setup-heading" className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2
              id="setup-heading"
              className="text-2xl font-semibold tracking-tight text-ink"
            >
              {spec.setupTitle}
            </h2>
            <Link
              href="/app?mode=agentic"
              className="inline-flex items-center gap-1 font-mono text-xs text-primary transition hover:text-primary-hover"
            >
              Open Agentic Setup in /app
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.1] bg-recessed shadow-[0_20px_60px_-24px_rgba(0,0,0,0.85)]">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-surface/80 px-4 py-2.5">
              <span className="min-w-0 truncate font-mono text-[11px] text-ink-muted">
                {spec.setupFilename}
              </span>
              <CopyButton
                text={spec.setupSnippet}
                label="Copy snippet"
                copiedLabel="Copied"
                ariaLabel={`Copy ${spec.name} setup snippet`}
                size="xs"
              />
            </div>
            <pre className="max-w-full overflow-x-auto p-5 font-mono text-xs leading-relaxed text-ink">
              <code>{spec.setupSnippet}</code>
            </pre>
          </div>

          <ol className="grid gap-4 md:grid-cols-3">
            {spec.setupSteps.map((step, index) => (
              <li
                key={step.title}
                className="flex min-w-0 flex-col justify-between rounded-2xl border border-white/[0.08] bg-surface/75 p-5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono text-[11px] text-primary">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-primary/35 bg-primary/10 text-[11px] font-semibold">
                      {index + 1}
                    </span>
                    <span className="uppercase tracking-wider">
                      Step {index + 1}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-ink">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 break-words text-xs leading-relaxed text-ink-muted">
                    {step.description}
                  </p>
                </div>
                {step.command ? (
                  <div className="mt-4 flex min-w-0 items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-recessed px-3 py-2">
                    <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink">
                      {step.command}
                    </code>
                    <CopyButton
                      text={step.command}
                      label="Copy"
                      copiedLabel="Copied"
                      ariaLabel={`Copy step ${index + 1} command for ${spec.name}`}
                      size="xs"
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        </section>

        {/* 3 Realistic Example Prompts */}
        <section aria-labelledby="prompts-heading" className="space-y-4">
          <div>
            <h2
              id="prompts-heading"
              className="text-2xl font-semibold tracking-tight text-ink"
            >
              Ready-to-Use {spec.name} Prompts
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Copy any workflow prompt below to query real ParrotRank visibility
              telemetry, off-site citation gaps, or technical AEO audits.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {spec.examplePrompts.map((item) => (
              <article
                key={item.title}
                className="flex min-w-0 flex-col justify-between rounded-2xl border border-white/[0.08] bg-surface/70 p-5"
              >
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 text-sm font-semibold text-ink">
                      {item.title}
                    </h3>
                    <CopyButton
                      text={item.prompt}
                      label="Copy"
                      copiedLabel="Copied"
                      ariaLabel={`Copy prompt: ${item.title}`}
                      size="xs"
                    />
                  </div>
                  <blockquote className="mt-3 break-words rounded-xl border border-white/[0.07] bg-recessed p-3.5 text-xs leading-relaxed text-ink-muted">
                    &ldquo;{item.prompt}&rdquo;
                  </blockquote>
                </div>
                <div className="mt-4 break-words border-t border-white/[0.06] pt-3 font-mono text-[11px] text-ink-subtle">
                  {item.toolsUsed}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Human-in-the-Loop Safety Guardrail Card */}
        <section
          aria-labelledby="safety-heading"
          className="rounded-2xl border border-primary/35 bg-surface p-6"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <ShieldCheck
              className="h-5 w-5 text-signal-emerald"
              aria-hidden="true"
            />
            <h2
              id="safety-heading"
              className="text-lg font-semibold tracking-tight text-ink"
            >
              Human-in-the-Loop Safety Guardrails
            </h2>
          </div>
          <p className="mt-2.5 break-words text-sm leading-relaxed text-ink-muted">
            {spec.safetyNote}
          </p>
          <ul className="mt-4 grid gap-2.5 text-xs text-ink sm:grid-cols-3">
            <li className="flex min-w-0 items-start gap-2 rounded-xl border border-white/[0.07] bg-recessed p-3">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-signal-emerald"
                aria-hidden="true"
              />
              <span>
                Zero raw API keys in LLM prompt context (OAuth 2.1 PKCE or{" "}
                <code className="font-mono">chmod 600</code> store)
              </span>
            </li>
            <li className="flex min-w-0 items-start gap-2 rounded-xl border border-white/[0.07] bg-recessed p-3">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-signal-emerald"
                aria-hidden="true"
              />
              <span>
                Generated comparison pages pause in the Approval Queue as{" "}
                <code className="font-mono">pending_approval</code>
              </span>
            </li>
            <li className="flex min-w-0 items-start gap-2 rounded-xl border border-white/[0.07] bg-recessed p-3">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-signal-emerald"
                aria-hidden="true"
              />
              <span>
                GitHub PR execution requires an explicit human browser approval
                in <code className="font-mono">/app</code>
              </span>
            </li>
          </ul>
        </section>

        {/* Sibling Agent Links */}
        <section
          aria-labelledby="more-agents-heading"
          className="rounded-2xl border border-white/[0.08] bg-surface/55 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="more-agents-heading"
              className="text-base font-semibold text-ink"
            >
              Other AI Agent Integrations &amp; Docs
            </h2>
            <Link
              href="/agents"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
            >
              Browse all {AGENT_INTEGRATIONS.length} AI Agents
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {siblingAgents.map((agent) => (
              <Link
                key={agent.slug}
                href={`/agents/${agent.slug}`}
                className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-recessed px-3.5 py-2 text-xs font-medium text-ink transition hover:border-primary/40 hover:text-primary"
              >
                <span>{agent.name}</span>
                <span className="font-mono text-[10px] text-ink-subtle">
                  {agent.badge}
                </span>
              </Link>
            ))}
            <Link
              href="/docs/mcp"
              className="rounded-lg border border-white/[0.08] bg-recessed px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:border-white/25 hover:text-ink"
            >
              Remote MCP Docs
            </Link>
            <Link
              href="/docs/cli"
              className="rounded-lg border border-white/[0.08] bg-recessed px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:border-white/25 hover:text-ink"
            >
              CLI &amp; SKILL.md Docs
            </Link>
            <Link
              href="/docs/n8n"
              className="rounded-lg border border-white/[0.08] bg-recessed px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:border-white/25 hover:text-ink"
            >
              n8n Node Docs
            </Link>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.09] bg-surface p-6">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              Automate AEO growth with {spec.name} and ParrotRank
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Self-host free under AGPLv3 or start a 7-day Cloud trial with
              code <code className="font-mono text-ink">LAUNCH20</code> (20% off
              month 1).
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-ink transition hover:bg-primary-hover"
            >
              View Cloud &amp; Self-Host Plans
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={spec.docsHref}
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-recessed px-5 py-2.5 text-sm font-medium text-ink transition hover:border-white/25"
            >
              {spec.docsLabel}
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
