"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Building2,
  CheckCircle2,
  Code2,
  Cpu,
  FileCode2,
  GitBranch,
  GitPullRequest,
  Globe,
  LayoutDashboard,
  MessageSquare,
  Radar,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { ParrotRankMode } from "@parrotrank/core/config";
import { InstantFreeScan } from "@/components/instant-free-scan";
import { ProductShowcase } from "@/components/marketing/product-showcase";
import { AgentWorkflowTabs } from "@/components/marketing/agent-workflow-tabs";
import { CloudPricingGrid } from "@/components/marketing/cloud-pricing-grid";
import { FaqAccordion, type FaqItem } from "@/components/marketing/faq-accordion";
import { trackDataFastGoal } from "@/components/datafast-script";

export type LandingMode = "agentic" | "classic";

export interface LandingExperienceProps {
  mode: ParrotRankMode;
  faqs: readonly FaqItem[];
}

interface PersonaCard {
  badge: string;
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
  icon: LucideIcon;
}

interface AgentBentoCard {
  title: string;
  tag: string;
  description: ReactNode;
  href: string;
  icon: LucideIcon;
  previewHeader: string;
  previewStatus: string;
  previewLines: readonly { label: string; tone?: "muted" | "ink" | "primary" }[];
}

const ROTATING_AGENTS = [
  "AI agents",
  "Claude Code",
  "Antigravity",
  "OpenClaw",
  "ChatGPT",
  "Cursor",
  "Codex",
  "n8n",
] as const;

const ENGINE_STRIP = [
  {
    engine: "ChatGPT Search",
    provider: "OpenAI web_search",
    metric: "Daily SoV + URL rank",
  },
  {
    engine: "Perplexity Sonar",
    provider: "Live citation extraction",
    metric: "Source-level telemetry",
  },
  {
    engine: "Claude Web Search",
    provider: "Anthropic search tool",
    metric: "Brand & sentiment",
  },
  {
    engine: "Google AI Overviews",
    provider: "SERP AIO extraction",
    metric: "Zero-click placement",
  },
] as const;

const PERSONA_CARDS: Record<LandingMode, readonly PersonaCard[]> = {
  agentic: [
    {
      badge: "MCP + CLI",
      title: "AI-First Founders & Marketers",
      description:
        "Connect Claude Code, ChatGPT Connectors, and OpenClaw via OAuth 2.1 Remote MCP & CLI to query Share-of-Voice and Reddit/GitHub gaps without switching tabs.",
      href: "/agents/claude-code",
      ctaLabel: "Connect via MCP",
      icon: Sparkles,
    },
    {
      badge: "AGPLv3 · BYOK",
      title: "Developers & OSS Teams",
      description:
        "Self-host in 2 Docker containers with PostgreSQL pg-boss (zero Redis), AES-256-GCM BYOK secret encryption, and @parrotrank/edge 0ms /llms.txt middleware.",
      href: "/docs/quickstart",
      ctaLabel: "Docker Quickstart",
      icon: Code2,
    },
    {
      badge: "n8n + Auto-PR",
      title: "Automation Teams",
      description:
        "Wire n8n-nodes-parrotrank for Slack/Telegram citation gap alerts and queue auto-drafted Brand Memory comparison MDX PRs for human review.",
      href: "/agents/n8n",
      ctaLabel: "Explore n8n Node",
      icon: Workflow,
    },
  ],
  classic: [
    {
      badge: "Zero Setup",
      title: "SaaS Founders",
      description:
        "Monitor daily AI Share-of-Voice across ChatGPT, Perplexity, Claude, and Google AI Overviews with zero API keys, CLI commands, or prompt scripts to manage.",
      href: "/pricing",
      ctaLabel: "Start 7-Day Free Trial",
      icon: TrendingUp,
    },
    {
      badge: "1-Click Approval",
      title: "Growth & Content Teams",
      description:
        "Spot the exact Reddit, GitHub, and G2 threads AI engines cite instead of your brand, host dynamic /llms.txt, and approve comparison page fixes in 1 click.",
      href: "/app?mode=classic",
      ctaLabel: "Open Dashboard",
      icon: CheckCircle2,
    },
    {
      badge: "Up to 20 Domains",
      title: "SEO & AEO Agencies",
      description:
        "Manage up to 20 client domains in one workspace with daily multi-LLM prompt sweeps, Off-Site Citation Radar, and white-label client reporting.",
      href: "/pricing",
      ctaLabel: "Compare Agency Plan",
      icon: Building2,
    },
  ],
};

const AGENT_BENTO_CARDS: readonly AgentBentoCard[] = [
  {
    title: "Via Claude Code",
    tag: "Remote MCP",
    description:
      "Add ParrotRank's Streamable HTTP MCP server with OAuth 2.1 PKCE so Claude Code reads SoV telemetry, audits, and citation gaps natively.",
    href: "/agents/claude-code",
    icon: Terminal,
    previewHeader: "terminal · claude mcp",
    previewStatus: "8 MCP tools",
    previewLines: [
      {
        label: "$ claude mcp add --transport http parrotrank https://parrotrank.com/mcp",
        tone: "ink",
      },
      {
        label: "✓ OAuth 2.1 DCR + PKCE verified · zero raw API keys",
        tone: "primary",
      },
      {
        label: "→ get_visibility_report: 64% SoV · 14 Reddit/GitHub gaps",
        tone: "muted",
      },
    ],
  },
  {
    title: "Via ChatGPT Connectors",
    tag: "OAuth 2.1 DCR",
    description:
      "Authorize ChatGPT securely in your browser via RFC 7591 Dynamic Client Registration to research competitors and queue MDX drafts.",
    href: "/agents/chatgpt",
    icon: MessageSquare,
    previewHeader: "chatgpt · connector",
    previewStatus: "PKCE S256",
    previewLines: [
      {
        label: 'Prompt: "Find Reddit gaps & draft Acme vs Otterly.ai"',
        tone: "ink",
      },
      {
        label: "✓ get_offsite_citation_gaps(minScore: 70) → 9 URLs",
        tone: "primary",
      },
      {
        label: "→ generate_comparison_page → paused in Approval Queue",
        tone: "muted",
      },
    ],
  },
  {
    title: "Via Cursor",
    tag: "MCP + Local Diff",
    description: (
      <>
        Pair Remote MCP with{" "}
        <code className="font-mono text-ink">parrotrank audit apply-local</code>{" "}
        inside Cursor to inspect{" "}
        <code className="font-mono text-ink">/llms.txt</code> and JSON-LD
        remediation diffs right in your repo.
      </>
    ),
    href: "/agents/cursor",
    icon: FileCode2,
    previewHeader: "cursor · workspace",
    previewStatus: "Dry-run diff",
    previewLines: [
      {
        label: "$ parrotrank audit apply-local --project acme --dry-run --json",
        tone: "ink",
      },
      {
        label: "+ public/llms.txt · + JSON-LD SoftwareApplication schema",
        tone: "primary",
      },
      {
        label: "→ Safe path guard verified · ready for git review",
        tone: "muted",
      },
    ],
  },
  {
    title: "Via OpenClaw",
    tag: "SKILL.md + CLI",
    description: (
      <>
        Install{" "}
        <code className="font-mono text-ink">skills/parrotrank/SKILL.md</code>{" "}
        so OpenClaw runs read-first citation discovery with local{" "}
        <code className="font-mono text-ink">chmod 600</code> credentials
        outside LLM context.
      </>
    ),
    href: "/agents/openclaw",
    icon: Cpu,
    previewHeader: "openclaw · SKILL.md",
    previewStatus: "chmod 600",
    previewLines: [
      {
        label: "$ parrotrank citations gaps --source reddit --min-score 65 --json",
        tone: "ink",
      },
      {
        label: "✓ ~/.config/parrotrank/credentials.json (0600)",
        tone: "primary",
      },
      {
        label: "→ Ranked r/SaaS & GitHub awesome-list opportunities",
        tone: "muted",
      },
    ],
  },
  {
    title: "Via Codex CLI",
    tag: "Zero-Secret CLI",
    description: (
      <>
        Run structured <code className="font-mono text-ink">--json</code>{" "}
        sweeps, sync Brand Memory guardrails, and queue human-approved
        comparison pages directly from Codex terminal sessions.
      </>
    ),
    href: "/agents/codex",
    icon: Code2,
    previewHeader: "codex · --json",
    previewStatus: "Human gate",
    previewLines: [
      {
        label: '$ parrotrank page generate --project acme --competitor "RankSpot" --json',
        tone: "ink",
      },
      {
        label: "✓ Grounded against 6 Brand Memory proof points",
        tone: "primary",
      },
      {
        label: "→ status: pending_approval (human PR review in /app)",
        tone: "muted",
      },
    ],
  },
  {
    title: "Via Hosted /llms.txt & @parrotrank/edge",
    tag: "0ms Edge Proxy",
    description:
      "Proxy your hosted dynamic /llms.txt and asynchronously log GPTBot, PerplexityBot, and ClaudeBot crawls in Next.js or Cloudflare Workers.",
    href: "/docs/edge",
    icon: Globe,
    previewHeader: "edge · bot telemetry",
    previewStatus: "0ms TTFB",
    previewLines: [
      {
        label: "GPTBot          /llms.txt        200 · edge hit",
        tone: "primary",
      },
      {
        label: "PerplexityBot   /pricing         200 · crawl logged",
        tone: "ink",
      },
      {
        label: "ClaudeBot       /llms-full.txt   200 · async ingest",
        tone: "muted",
      },
    ],
  },
];

const AUTOMATE_PIPELINE_STEPS = [
  {
    step: "01",
    label: "n8n Citation Trigger",
    detail: "Gap score ≥ 70 or sweep drop",
  },
  {
    step: "02",
    label: "REST API v1 / CLI",
    detail: "Brand Memory + 4-engine probe",
  },
  {
    step: "03",
    label: "Approval Queue",
    detail: "Human diff review in /app",
  },
  {
    step: "04",
    label: "GitHub App Auto-PR",
    detail: "Signed RS256 pull request",
  },
] as const;

const EXTENDED_ECOSYSTEM_AGENTS = [
  { label: "Antigravity", href: "/agents/antigravity" },
  { label: "Claude Desktop", href: "/agents/claude" },
  { label: "Gemini CLI", href: "/agents/gemini" },
  { label: "VS Code Copilot", href: "/agents/vscode" },
  { label: "Cline", href: "/agents/cline" },
  { label: "Hermes Agent", href: "/agents/hermes" },
  { label: "Manus", href: "/agents/manus" },
  { label: "Perplexity Computer", href: "/agents/perplexity" },
  { label: "GitHub Actions", href: "/agents/github-actions" },
] as const;

const VALUE_PILLARS = [
  {
    step: "01",
    title: "Stop losing buyers inside invisible AI answers",
    desc: "Ranking #2 on Google no longer guarantees traffic when buyers ask ChatGPT or Perplexity for recommendations and get three competitors instead of you.",
  },
  {
    step: "02",
    title: "All 4 grounded engines in one predictable plan",
    desc: "Skip fragmented OpenAI, Anthropic, Perplexity, and SERP billing. ParrotRank Cloud bundles live multi-engine telemetry starting at $29/mo annual.",
  },
  {
    step: "03",
    title: "Turn citation gaps into merged GitHub PRs",
    desc: "Passive monitoring tools charge $300–$1,000+/mo just to show dashboards. ParrotRank generates verified MDX pages & /llms.txt patches ready for 1-click approval.",
  },
] as const;

function AgentPreviewBox({ card }: { card: AgentBentoCard }) {
  return (
    <div className="mt-4 w-full min-w-0 overflow-hidden rounded-xl border border-white/[0.07] bg-recessed">
      <div className="flex min-w-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-canvas/70 px-3 py-1.5 font-mono text-[10px] text-ink-subtle">
        <span className="min-w-0 truncate">{card.previewHeader}</span>
        <span className="shrink-0 text-primary">{card.previewStatus}</span>
      </div>
      <div className="min-w-0 space-y-1.5 p-3 font-mono text-[11px] leading-relaxed">
        {card.previewLines.map((line) => {
          const colorClass =
            line.tone === "primary"
              ? "text-primary"
              : line.tone === "ink"
                ? "text-ink"
                : "text-ink-muted";
          return (
            <div key={line.label} className={`truncate ${colorClass}`}>
              {line.label}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Dual-mode Agentic / Classic homepage experience preserving SSR/hydration parity
 * while syncing `?mode=agentic|classic` query state cleanly without scrolling.
 */
export function LandingExperience({ mode, faqs }: LandingExperienceProps) {
  const [landingMode, setLandingMode] = useState<LandingMode>("agentic");
  const [agentIndex, setAgentIndex] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("mode");
    if (param === "classic" || param === "agentic") {
      setLandingMode(param);
    }

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const onMotionChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    mq.addEventListener("change", onMotionChange);
    return () => {
      mq.removeEventListener("change", onMotionChange);
    };
  }, []);

  useEffect(() => {
    if (landingMode !== "agentic" || prefersReducedMotion) {
      return;
    }
    const timer = window.setInterval(() => {
      setAgentIndex((prev) => (prev + 1) % ROTATING_AGENTS.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [landingMode, prefersReducedMotion]);

  function handleModeSwitch(nextMode: LandingMode) {
    setLandingMode(nextMode);
    trackDataFastGoal("landing_mode_switch", { mode: nextMode });

    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("mode", nextMode);
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`
      );
    }
  }

  const isAgentic = landingMode === "agentic";
  const activeAgent = prefersReducedMotion
    ? ROTATING_AGENTS[0]
    : (ROTATING_AGENTS[agentIndex] ?? ROTATING_AGENTS[0]);
  const primaryTrialLabel =
    mode === "cloud" ? "Start 7-Day Free Trial" : "View Cloud & Self-Host Plans";
  const personas = PERSONA_CARDS[landingMode];

  return (
    <>
      {/* Hero Section with subtle architectural obsidian grid + monochrome spotlight */}
      <section
        aria-labelledby="hero-heading"
        className="relative overflow-hidden border-b border-white/[0.06] bg-obsidian-spotlight"
      >
        <div
          aria-hidden="true"
          className="bg-obsidian-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]"
        />

        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-14 text-center sm:px-6 sm:pb-20 sm:pt-20 lg:px-8">
          <div className="mx-auto max-w-3xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-surface/90 px-3.5 py-1 text-[11px] font-medium text-ink-muted">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                  isAgentic ? "bg-primary" : "bg-[#60A5FA]"
                }`}
                aria-hidden="true"
              />
              <span>Open-Source AGPLv3 · 4 Grounded AI Search Engines</span>
            </div>

            {isAgentic ? (
              <h1
                id="hero-heading"
                className="heading-display text-4xl font-semibold leading-[1.06] sm:text-6xl lg:text-[64px]"
              >
                <span className="text-display-gradient">
                  Own how AI search recommends you with{" "}
                </span>
                <span
                  key={prefersReducedMotion ? "static-agents" : activeAgent}
                  className={`mt-1 block min-h-[1.12em] text-primary ${
                    prefersReducedMotion ? "" : "animate-parrot-slot-in"
                  }`}
                >
                  {activeAgent}
                </span>
              </h1>
            ) : (
              <h1
                id="hero-heading"
                className="heading-display text-display-gradient text-4xl font-semibold leading-[1.04] sm:text-6xl lg:text-[64px]"
              >
                The all-in-one AI search visibility &amp; AEO platform
              </h1>
            )}

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-ink-muted sm:text-[17px]">
              {isAgentic ? (
                <>
                  Connect Claude Code, OpenClaw, ChatGPT, or n8n via Remote MCP
                  &amp; CLI to track 4 grounded AI engines, uncover Reddit &amp;
                  GitHub citation gaps, and ship human-approved GitHub PRs.
                </>
              ) : (
                <>
                  Track how ChatGPT, Perplexity, Claude &amp; Google AI
                  Overviews recommend your brand daily, spot Reddit &amp; G2
                  citation gaps, host{" "}
                  <code className="font-mono text-sm text-ink">/llms.txt</code>,
                  and approve page fixes in 1 click.
                </>
              )}
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
              >
                <span>{primaryTrialLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {isAgentic ? (
                <Link
                  href="/docs/quickstart"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-surface/80 px-5 py-2.5 text-sm font-medium text-ink transition hover:border-white/25 hover:bg-elevated"
                >
                  <GitBranch
                    className="h-4 w-4 text-ink-muted"
                    aria-hidden="true"
                  />
                  <span>Self-Host with Docker</span>
                </Link>
              ) : (
                <Link
                  href="/app?mode=classic"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-surface/80 px-5 py-2.5 text-sm font-medium text-ink transition hover:border-white/25 hover:bg-elevated"
                >
                  <LayoutDashboard
                    className="h-4 w-4 text-ink-muted"
                    aria-hidden="true"
                  />
                  <span>Open Web Dashboard</span>
                </Link>
              )}
            </div>

            {/* Postiz-inspired Accessible Dual-Mode Switch Row */}
            <div className="mt-7 flex flex-col items-center gap-2">
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/[0.1] bg-surface/85 px-3.5 py-2 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.85)] backdrop-blur-sm sm:gap-3.5 sm:px-4">
                <button
                  type="button"
                  onClick={() => handleModeSwitch("agentic")}
                  aria-pressed={isAgentic}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1 text-xs transition sm:text-sm ${
                    isAgentic
                      ? "font-semibold text-ink"
                      : "font-medium text-ink-muted hover:text-ink"
                  }`}
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full transition-colors ${
                      isAgentic ? "bg-primary" : "bg-white/20"
                    }`}
                    aria-hidden="true"
                  />
                  <span>I need agentic AEO</span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={!isAgentic}
                  aria-label={
                    isAgentic
                      ? "Switch to classic AEO view"
                      : "Switch to agentic AEO view"
                  }
                  onClick={() =>
                    handleModeSwitch(isAgentic ? "classic" : "agentic")
                  }
                  className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 ${
                    isAgentic ? "bg-primary" : "bg-[#60A5FA]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-5 w-5 rounded-full bg-[#09090B] shadow-sm transition-transform duration-200 ${
                      isAgentic ? "translate-x-0" : "translate-x-6"
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => handleModeSwitch("classic")}
                  aria-pressed={!isAgentic}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1 text-xs transition sm:text-sm ${
                    !isAgentic
                      ? "font-semibold text-ink"
                      : "font-medium text-ink-muted hover:text-ink"
                  }`}
                >
                  <span>I need classic AEO</span>
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full transition-colors ${
                      !isAgentic ? "bg-[#60A5FA]" : "bg-white/20"
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
              <p className="font-mono text-[11px] text-ink-subtle">
                {isAgentic
                  ? "Mode: Agentic · MCP, CLI, OpenClaw, Edge & n8n workflows"
                  : "Mode: Classic · Visual dashboard, Citation Radar & 1-click PR approvals"}
              </p>
            </div>
          </div>

          {/* Live No-Signup Audit Workbench (visible in both modes) */}
          <InstantFreeScan />

          {/* Grounded Engine Strip (visible in both modes) */}
          <div
            aria-label="Grounded AI search engines tracked"
            className="mx-auto mt-10 grid max-w-5xl grid-cols-2 divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.08] bg-recessed/80 text-left sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
          >
            {ENGINE_STRIP.map((item) => (
              <div key={item.engine} className="min-w-0 px-4 py-3.5 sm:px-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">
                    {item.engine}
                  </span>
                  <span className="font-mono text-[10px] text-ink-subtle">
                    {item.metric}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-ink-subtle">
                  {item.provider}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        {/* Who is ParrotRank for? (Swaps persona cards by mode) */}
        <section aria-labelledby="persona-heading" className="pt-20 sm:pt-24">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
                Who is ParrotRank for?
              </p>
              <h2
                id="persona-heading"
                className="heading-display text-display-gradient mt-2.5 text-3xl font-semibold sm:text-4xl"
              >
                {isAgentic
                  ? "Built for AI-native founders, developers & automation teams."
                  : "Built for SaaS founders, growth teams & AEO agencies."}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => handleModeSwitch(isAgentic ? "classic" : "agentic")}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start font-mono text-[11px] text-ink-muted transition hover:text-ink sm:self-auto"
            >
              <span>
                {isAgentic
                  ? "Prefer no-terminal dashboard? Switch to Classic →"
                  : "Want MCP, CLI & n8n? Switch to Agentic →"}
              </span>
            </button>
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {personas.map((persona) => (
              <article
                key={persona.title}
                className="surface-card flex min-w-0 flex-col justify-between rounded-2xl p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-recessed text-primary">
                      <persona.icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="rounded-full border border-white/[0.08] bg-recessed px-2.5 py-0.5 font-mono text-[10px] text-ink-muted">
                      {persona.badge}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold tracking-tight text-ink">
                    {persona.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    {persona.description}
                  </p>
                </div>

                <Link
                  href={persona.href}
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-primary transition hover:text-primary-hover"
                >
                  <span>{persona.ctaLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </section>

        {isAgentic ? (
          <>
            {/* Agentic Bento Showcase (Agentic Mode Only) */}
            <section
              aria-labelledby="agentic-bento-heading"
              className="mt-24 border-t border-white/[0.06] pt-20 sm:mt-28 sm:pt-24"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
                    Agent Integrations · MCP, CLI &amp; Edge
                  </p>
                  <h2
                    id="agentic-bento-heading"
                    className="heading-display text-display-gradient mt-2.5 text-3xl font-semibold sm:text-4xl"
                  >
                    Power Your AEO with AI Agents &amp; Automation
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                    Operate ParrotRank inside Claude Code, ChatGPT Connectors,
                    Cursor, OpenClaw, Codex CLI, or your edge layer. Every
                    proposed page or{" "}
                    <code className="font-mono text-ink">/llms.txt</code>{" "}
                    change pauses in your Approval Queue before opening a PR.
                  </p>
                </div>
                <Link
                  href="/docs/mcp"
                  className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-primary transition hover:text-primary-hover"
                >
                  <span>Inspect 8 MCP Tools &amp; OAuth 2.1 Spec</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {AGENT_BENTO_CARDS.map((card) => (
                  <Link
                    key={card.title}
                    href={card.href}
                    className="group flex min-w-0 flex-col justify-between rounded-2xl border border-white/[0.08] bg-surface/75 p-5 transition hover:border-primary/40 hover:bg-elevated/80"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-recessed text-ink-muted transition group-hover:border-primary/30 group-hover:text-primary">
                          <card.icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="rounded-md border border-white/[0.08] bg-recessed px-2 py-0.5 font-mono text-[10px] text-ink-subtle">
                          {card.tag}
                        </span>
                      </div>

                      <h3 className="mt-4 flex items-center justify-between gap-2 text-base font-semibold tracking-tight text-ink">
                        <span>{card.title}</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 text-ink-subtle transition group-hover:translate-x-0.5 group-hover:text-primary"
                          aria-hidden="true"
                        />
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                        {card.description}
                      </p>
                    </div>

                    <AgentPreviewBox card={card} />
                  </Link>
                ))}
              </div>

              {/* Full-Width Bottom Bento Card: Automate everything */}
              <Link
                href="/agents/n8n"
                className="group mt-4 block min-w-0 rounded-2xl border border-white/[0.09] bg-surface/80 p-6 transition hover:border-primary/45 hover:bg-elevated/85 sm:p-7"
              >
                <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
                  <div className="min-w-0 lg:col-span-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
                        <Workflow className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-primary">
                        n8n · REST API v1 · Auto-PR · Docker
                      </span>
                    </div>

                    <h3 className="mt-4 flex items-center gap-2 text-xl font-semibold tracking-tight text-ink">
                      <span>Automate everything</span>
                      <ArrowRight
                        className="h-4 w-4 text-ink-subtle transition group-hover:translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      Combine{" "}
                      <code className="font-mono text-xs text-ink">
                        n8n-nodes-parrotrank
                      </code>
                      , REST API v1, GitHub App RS256 pull requests, and
                      2-container Docker self-hosting (PostgreSQL +{" "}
                      <code className="font-mono text-xs text-ink">
                        pg-boss
                      </code>
                      , zero Redis) with strict human approval gates.
                    </p>
                  </div>

                  <div className="grid min-w-0 gap-2.5 sm:grid-cols-2 lg:col-span-7 lg:grid-cols-4">
                    {AUTOMATE_PIPELINE_STEPS.map((node) => (
                      <div
                        key={node.step}
                        className="min-w-0 rounded-xl border border-white/[0.08] bg-recessed p-3.5"
                      >
                        <div className="flex items-center justify-between font-mono text-[10px]">
                          <span className="text-primary">{node.step}</span>
                          <GitPullRequest
                            className="h-3 w-3 text-ink-subtle"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="mt-2 text-xs font-semibold text-ink">
                          {node.label}
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-ink-muted">
                          {node.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Link>

              {/* Extended Ecosystem Compatibility Strip */}
              <div className="mt-4 min-w-0 rounded-2xl border border-white/[0.08] bg-recessed/75 px-5 py-4 sm:px-6">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="min-w-0 text-xs leading-relaxed text-ink-muted">
                    Works across the wider ecosystem via open Remote MCP (
                    <code className="break-all font-mono text-[11px] text-ink">
                      https://parrotrank.com/mcp
                    </code>
                    ) &amp;{" "}
                    <code className="font-mono text-[11px] text-ink">
                      SKILL.md
                    </code>
                    :
                  </p>
                  <Link
                    href="/agents"
                    className="inline-flex shrink-0 items-center gap-1.5 self-start text-xs font-medium text-primary transition hover:text-primary-hover sm:self-auto"
                  >
                    <span>Browse all 15 integrations</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
                  {EXTENDED_ECOSYSTEM_AGENTS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="rounded-lg border border-white/[0.08] bg-surface/80 px-2.5 py-1 text-xs font-medium text-ink-muted transition hover:border-primary/40 hover:text-ink"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            </section>

            {/* Resend-Style Developer & Agent Workflow Switcher (Agentic Mode Only) */}
            <section
              aria-labelledby="agents-heading"
              className="mt-24 border-t border-white/[0.06] pt-20 sm:mt-28 sm:pt-24"
            >
              <AgentWorkflowTabs />
            </section>

            {/* Interactive 4-Module Product Walkthrough */}
            <ProductShowcase />
          </>
        ) : (
          /* Classic Mode: ProductShowcase front & center right after Persona cards */
          <ProductShowcase />
        )}

        {/* Why Founders & Growth Teams Pay for ParrotRank */}
        <section
          aria-labelledby="roi-heading"
          className="mt-24 border-t border-white/[0.06] pt-20 sm:mt-28 sm:pt-24"
        >
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
              Why ParrotRank
            </p>
            <h2
              id="roi-heading"
              className="heading-display text-display-gradient mt-2.5 text-3xl font-semibold sm:text-4xl"
            >
              Built to earn citations, not collect vanity screenshots.
            </h2>
          </div>

          <div className="mt-8 grid divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08] bg-surface/60 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            {VALUE_PILLARS.map((item) => (
              <article key={item.step} className="p-6 sm:p-7">
                <div className="font-mono text-[11px] text-ink-subtle">
                  {item.step}
                </div>
                <h3 className="mt-3 text-base font-semibold tracking-tight text-ink">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {item.desc}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Interactive Pricing & Conversion Section */}
        <section
          aria-labelledby="pricing-heading"
          className="mt-24 border-t border-white/[0.06] pt-20 sm:mt-28 sm:pt-24"
        >
          <div className="mx-auto max-w-2xl text-center">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
              Pricing
            </p>
            <h2
              id="pricing-heading"
              className="heading-display text-display-gradient mt-2.5 text-3xl font-semibold sm:text-4xl"
            >
              Start your 7-day free trial. Cancel in one click.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              Every Cloud plan includes all 4 AI search engines with zero API
              key setup and automatic 20% off month 1 (
              <code className="font-mono text-ink">LAUNCH20</code>).
            </p>
          </div>

          <div className="mt-8">
            <CloudPricingGrid
              showRoleSelector={false}
              defaultIcpSegment={isAgentic ? "ai_agent_builder" : "saas_founder"}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-recessed px-5 py-4 text-xs">
            <div className="flex items-center gap-2.5 text-ink-muted">
              <GitBranch
                className="h-4 w-4 shrink-0 text-ink-subtle"
                aria-hidden="true"
              />
              <span>
                <strong className="font-medium text-ink">
                  Prefer Self-Hosting?
                </strong>{" "}
                Run ParrotRank free forever under AGPLv3 with 2 Docker
                containers &amp; BYOK keys.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Link
                href="/docs/quickstart"
                className="font-medium text-ink-muted transition hover:text-ink"
              >
                Docker Guide →
              </Link>
              <Link
                href="/pricing"
                className="font-medium text-primary transition hover:text-primary-hover"
              >
                Full feature matrix &amp; Burst Packs →
              </Link>
            </div>
          </div>
        </section>

        {/* Homepage FAQ */}
        <section
          aria-labelledby="home-faq-heading"
          className="mt-24 border-t border-white/[0.06] pt-20 sm:mt-28 sm:pt-24"
        >
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
              FAQ
            </p>
            <h2
              id="home-faq-heading"
              className="heading-display text-display-gradient mt-2 text-3xl font-semibold sm:text-4xl"
            >
              Everything you need to know
            </h2>
          </div>

          <FaqAccordion items={faqs} defaultOpenIndex={0} />
        </section>

        {/* Final Monochrome Conversion Block (mode-tailored) */}
        <section
          aria-labelledby="final-cta-heading"
          className="mt-24 rounded-2xl border border-white/[0.09] bg-surface/70 px-6 py-12 text-center sm:mt-28 sm:px-10 sm:py-16"
        >
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
            {isAgentic ? (
              <>
                <Bot className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Ready to wire your AI agents?</span>
              </>
            ) : (
              <>
                <Radar className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                <span>Ready to measure your AI Share-of-Voice?</span>
              </>
            )}
          </p>
          <h2
            id="final-cta-heading"
            className="heading-display text-display-gradient mx-auto mt-3 max-w-2xl text-3xl font-semibold sm:text-4xl"
          >
            {isAgentic
              ? "Let Claude Code, OpenClaw & n8n ship citation fixes safely."
              : "Make ChatGPT, Perplexity & Claude cite your product first."}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-ink-muted">
            {isAgentic ? (
              <>
                Start a 7-day Cloud trial with{" "}
                <code className="font-mono text-ink">LAUNCH20</code> (-20% off
                month 1), connect Remote MCP in 1 command, or self-host free
                under AGPLv3.
              </>
            ) : (
              <>
                Start a 7-day free trial with code{" "}
                <code className="font-mono text-ink">LAUNCH20</code> (-20% off
                month 1), or open the web dashboard to track your domain daily.
              </>
            )}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-ink transition hover:bg-primary-hover"
            >
              <span>{primaryTrialLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={isAgentic ? "/app?mode=agentic" : "/app?mode=classic"}
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-recessed px-5 py-2.5 text-sm font-medium text-ink transition hover:border-white/25"
            >
              <ShieldCheck
                className="h-4 w-4 text-signal-emerald"
                aria-hidden="true"
              />
              <span>
                {isAgentic ? "Open Agent Setup in /app" : "Open Web Dashboard"}
              </span>
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-transparent px-4 py-2.5 text-sm font-medium text-ink-muted transition hover:border-white/20 hover:text-ink"
            >
              Explore 5 Free AEO Tools
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
