import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  ChevronRight,
  ShieldCheck,
  Terminal,
  Workflow,
} from "lucide-react";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import {
  AGENT_CATEGORIES,
  AGENT_INTEGRATIONS,
} from "@/lib/agents-content";
import { escapeJsonLd } from "@/lib/url-safety";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "AI Agent Integrations — 15 MCP, CLI, SKILL.md & n8n Connectors",
  description:
    "Connect 15 AI agents, coding IDEs, and CI workflows to ParrotRank via Streamable HTTP MCP (OAuth 2.1 DCR + PKCE S256), the parrotrank npm CLI + SKILL.md, and n8n-nodes-parrotrank.",
  keywords: [
    "ParrotRank AI agents",
    "AEO MCP integrations",
    "Claude Code MCP SEO",
    "ChatGPT OAuth 2.1 MCP",
    "Cursor Antigravity VS Code MCP",
    "parrotrank CLI SKILL.md",
    "n8n AEO automation",
  ],
  alternates: {
    canonical: "/agents",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "ParrotRank",
    url: `${APP_URL}/agents`,
    title: "ParrotRank AI Agent Integrations (15 Platforms) | ParrotRank",
    description:
      "Connect Claude Code, ChatGPT, Cursor, Claude Desktop, Antigravity, VS Code Copilot, Cline, Gemini CLI, OpenClaw, Codex, Hermes, Manus, Perplexity Computer, n8n, and GitHub Actions.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "ParrotRank AI Agent Integrations Directory",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    creator: "@parrotrank",
    title: "ParrotRank AI Agent Integrations (15 Platforms) | ParrotRank",
    description:
      "15 verified MCP, CLI, SKILL.md, and n8n integrations for AI Search Visibility (AEO/GEO) with zero secrets in LLM prompt context.",
    images: ["/twitter-image"],
  },
};

export default function AgentsDirectoryPage() {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${APP_URL}/agents#webpage`,
        url: `${APP_URL}/agents`,
        name: "ParrotRank AI Agent Integrations",
        description:
          "Directory of 15 AI agent, coding IDE, terminal agent, and CI/CD integrations for ParrotRank via Remote MCP, npm CLI + SKILL.md, and n8n.",
        isPartOf: { "@id": `${APP_URL}/#website` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: AGENT_INTEGRATIONS.map((agent, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: agent.name,
            description: agent.summary,
            url: `${APP_URL}/agents/${agent.slug}`,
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
            name: "AI Agents",
            item: `${APP_URL}/agents`,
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
        className="mx-auto w-full min-w-0 max-w-6xl flex-1 space-y-12 px-4 py-12 sm:px-6 lg:px-8"
      >
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted"
        >
          <Link href="/" className="hover:text-ink">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
          <span className="font-medium text-ink">AI Agents</span>
        </nav>

        <header className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/[0.08] px-3 py-1 text-xs font-medium text-primary">
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            {AGENT_INTEGRATIONS.length} Verified Integrations · MCP · CLI · n8n
          </div>
          <h1 className="heading-display text-display-gradient text-3xl font-semibold sm:text-5xl">
            AI Agent Integrations
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
            Operate AI Search Visibility (AEO/GEO), off-site citation gap radar,
            and technical audits from 15 chat agents, coding IDEs, terminal
            runners, and CI pipelines. Zero raw API keys ever enter prompt
            context, and every generated GitHub PR pauses in your Approval
            Queue.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/app?mode=agentic"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              Open Agentic Setup in /app
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/docs/mcp"
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-surface px-4 py-2.5 text-xs font-medium text-ink transition hover:border-white/25"
            >
              Read Remote MCP Spec
            </Link>
          </div>
        </header>

        {/* Quick Protocol Summary */}
        <section
          aria-labelledby="protocol-summary-heading"
          className="space-y-4"
        >
          <h2
            id="protocol-summary-heading"
            className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle"
          >
            Quick Protocol Summary
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-surface/75 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                  <Bot className="h-4 w-4 text-primary" aria-hidden="true" />
                  Remote Streamable HTTP MCP
                </span>
                <span className="rounded border border-white/[0.08] bg-recessed px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                  8 tools
                </span>
              </div>
              <p className="mt-2 break-words text-xs leading-relaxed text-ink-muted">
                OAuth 2.1 Dynamic Client Registration (RFC 7591, RFC 9728, RFC
                8414) + PKCE S256 at{" "}
                <code className="font-mono text-ink">/mcp</code>. Zero static
                tokens needed.
              </p>
              <Link
                href="/docs/mcp"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
              >
                MCP Reference <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-surface/75 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                  <Terminal
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  Official CLI &amp; SKILL.md
                </span>
                <span className="rounded border border-white/[0.08] bg-recessed px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                  chmod 600
                </span>
              </div>
              <p className="mt-2 break-words text-xs leading-relaxed text-ink-muted">
                Install{" "}
                <code className="font-mono text-ink">parrotrank</code> and sign
                in with OAuth PKCE so tokens stay on disk while agents pass{" "}
                <code className="font-mono text-ink">--json</code>.
              </p>
              <Link
                href="/docs/cli"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
              >
                CLI &amp; SKILL.md Guide <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-surface/75 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                  <Workflow
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  n8n Node &amp; CI Workflows
                </span>
                <span className="rounded border border-white/[0.08] bg-recessed px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                  Automations
                </span>
              </div>
              <p className="mt-2 break-words text-xs leading-relaxed text-ink-muted">
                Install{" "}
                <code className="font-mono text-ink">n8n-nodes-parrotrank</code>{" "}
                or run <code className="font-mono text-ink">npx parrotrank</code>{" "}
                in GitHub Actions with encrypted workspace API keys.
              </p>
              <Link
                href="/docs/n8n"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
              >
                n8n &amp; Workflow Guide <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </section>

        {/* 4 Category Grids (15 Integrations) */}
        <div className="space-y-12">
          {AGENT_CATEGORIES.map((category) => {
            const items = AGENT_INTEGRATIONS.filter(
              (agent) => agent.category === category.id
            );
            return (
              <section
                key={category.id}
                aria-labelledby={`category-${category.id}`}
                className="space-y-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.07] pb-3">
                  <div className="min-w-0">
                    <h2
                      id={`category-${category.id}`}
                      className="text-xl font-semibold tracking-tight text-ink sm:text-2xl"
                    >
                      {category.title}
                    </h2>
                    <p className="mt-1 max-w-3xl text-xs leading-relaxed text-ink-muted sm:text-sm">
                      {category.description}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-ink-subtle">
                    {items.length}{" "}
                    {items.length === 1 ? "integration" : "integrations"}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((agent) => (
                    <Link
                      key={agent.slug}
                      href={`/agents/${agent.slug}`}
                      className="surface-card group flex min-w-0 flex-col justify-between rounded-2xl p-5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md border border-white/[0.08] bg-recessed px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                            {agent.connectionMethod}
                          </span>
                          <span className="truncate font-mono text-[11px] text-primary">
                            {agent.badge}
                          </span>
                        </div>
                        <h3 className="mt-3 text-base font-semibold tracking-tight text-ink transition-colors group-hover:text-primary">
                          {agent.name}
                        </h3>
                        <p className="mt-1.5 break-words text-xs leading-relaxed text-ink-muted">
                          {agent.shortDescription}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs font-medium text-ink-muted transition-colors group-hover:text-ink">
                        <span>Setup guide &amp; prompts</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 text-primary transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {/* Human-in-the-Loop Safety & Pricing CTA */}
        <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-primary/35 bg-surface p-6">
          <div className="min-w-0 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-signal-emerald">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Human-in-the-Loop Approval Queue
            </div>
            <h2 className="mt-2 text-lg font-semibold text-ink">
              Every agent integration respects strict PR and secret isolation
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              MCP, OAuth, and API key tokens are blocked from approving GitHub
              PRs (HTTP 403). Self-host free under AGPLv3 or start a 7-day Cloud
              trial with <code className="font-mono text-ink">LAUNCH20</code>.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-ink transition hover:bg-primary-hover"
            >
              View Plans &amp; 7-Day Trial
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/docs"
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-recessed px-5 py-2.5 text-sm font-medium text-ink transition hover:border-white/25"
            >
              Explore Docs
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
