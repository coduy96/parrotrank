export interface ComparisonSpec {
  slug: string;
  competitor: string;
  headline: string;
  summary: string;
  verdict: string;
  rows: Array<{
    feature: string;
    parrotrank: string;
    competitor: string;
  }>;
  faqs: Array<{
    question: string;
    answer: string;
  }>;
}

export const COMPARISONS: ComparisonSpec[] = [
  {
    slug: "rankspot",
    competitor: "RankSpot",
    headline: "ParrotRank vs. RankSpot (2026): Open-Source Agentic AEO vs. Closed Monitoring",
    summary:
      "Compare ParrotRank and RankSpot across multi-LLM citation tracking, open-source AGPLv3 self-hosting, MCP/CLI/n8n agent execution, hosted /llms.txt analytics, and transparent pricing.",
    verdict:
      "Choose ParrotRank if you want daily multi-LLM tracking PLUS off-site citation radar, hosted dynamic /llms.txt with AI Bot Analytics, open-source self-hosting, and safe agent execution (MCP, CLI, n8n, GitHub PRs) starting at $39/mo (or $0 self-hosted).",
    rows: [
      {
        feature: "License & Self-Hosting",
        parrotrank: "Open-Source AGPLv3 · 2-container Docker (BYOK)",
        competitor: "Closed SaaS only",
      },
      {
        feature: "AI Search Engines",
        parrotrank: "ChatGPT, Perplexity, Claude & Google AI Overviews",
        competitor: "ChatGPT & Perplexity monitoring",
      },
      {
        feature: "Off-Site Citation Radar",
        parrotrank: "Built-in Reddit, GitHub, X, LinkedIn & G2 gap analysis",
        competitor: "Basic citation list",
      },
      {
        feature: "Hosted /llms.txt & AI Bot Analytics",
        parrotrank: "Dynamic edge middleware (@parrotrank/edge) + live bot hit logs",
        competitor: "Manual static files",
      },
      {
        feature: "Agentic Interfaces",
        parrotrank: "Remote MCP (OAuth 2.1) + npm CLI + SKILL.md + n8n node",
        competitor: "Dashboard UI only",
      },
      {
        feature: "Auto-Fix Execution",
        parrotrank: "Human-in-the-Loop Approval Queue → GitHub App Auto-PR",
        competitor: "Manual export / recommendations",
      },
      {
        feature: "Starting Price",
        parrotrank: "$0 Self-Host · $39/mo Cloud (7-day trial, -25% annual)",
        competitor: "Closed SaaS subscription",
      },
    ],
    faqs: [
      {
        question: "Can I self-host ParrotRank instead of paying for a cloud plan?",
        answer:
          "Yes. ParrotRank is open-source under AGPLv3 and runs in 2 Docker containers (ParrotRank all-in-one + PostgreSQL 16) with your own API keys (BYOK) and zero artificial paywalls.",
      },
      {
        question: "Does ParrotRank auto-publish changes without human review?",
        answer:
          "Never by default. AI agents (OpenClaw, Claude Code, ChatGPT, n8n) generate AEO comparison pages or /llms.txt patches as draft items in your Approval Queue. A human clicks Approve before ParrotRank opens a GitHub PR.",
      },
    ],
  },
  {
    slug: "peec-ai",
    competitor: "Peec AI",
    headline: "ParrotRank vs. Peec AI (2026): Agentic Execution & Open-Source Alternative",
    summary:
      "See how ParrotRank compares to Peec AI for teams that want both daily Share-of-Voice tracking and automated technical AEO fixes via MCP, CLI, and GitHub PRs.",
    verdict:
      "Peec AI focuses on enterprise brand visibility dashboards. ParrotRank pairs daily Share-of-Voice monitoring with actionable off-site citation radar, hosted /llms.txt, and native agent execution for indie founders, SaaS teams, and agencies.",
    rows: [
      {
        feature: "Open-Source / BYOK Option",
        parrotrank: "Yes (AGPLv3, 2-container Docker)",
        competitor: "No (proprietary SaaS)",
      },
      {
        feature: "Daily Multi-LLM Tracking",
        parrotrank: "OpenAI web_search, Perplexity Sonar, Anthropic, Google AIO",
        competitor: "Multi-model prompt monitoring",
      },
      {
        feature: "MCP & CLI Native Control",
        parrotrank: "Remote Streamable HTTP MCP + npm CLI + n8n node",
        competitor: "Web dashboard focus",
      },
      {
        feature: "Automated Comparison Page PRs",
        parrotrank: "Brand Memory + Approval Queue + GitHub App PR",
        competitor: "Reporting & recommendations",
      },
      {
        feature: "Transparent Starter Pricing",
        parrotrank: "$39/mo Starter · $99/mo Growth · $249/mo Agency",
        competitor: "Higher mid-market starting tiers",
      },
    ],
    faqs: [
      {
        question: "How fast can I connect ParrotRank to Claude Code or OpenClaw?",
        answer:
          "Install the CLI with npm i -g parrotrank && parrotrank auth login, or point any MCP client at /mcp with OAuth 2.1 Dynamic Client Registration — zero raw API keys ever enter the LLM prompt context.",
      },
      {
        question: "Does ParrotRank track real AI crawler traffic like GPTBot and PerplexityBot?",
        answer:
          "Yes. Install @parrotrank/edge (Next.js or Cloudflare Worker, 0ms added latency) or drop in the /p.js pixel to track AI bot hits and AI search referral conversions.",
      },
    ],
  },
  {
    slug: "profound",
    competitor: "Profound",
    headline: "ParrotRank vs. Profound (2026): Self-Serve & Open-Source AEO Engine",
    summary:
      "Compare ParrotRank and Profound for SaaS growth teams and agencies looking for transparent pricing, open-source ownership, and agent-driven AEO execution.",
    verdict:
      "Profound targets Fortune 500 enterprise budgets with custom sales contracts. ParrotRank brings the same multi-LLM visibility, AI bot telemetry, and automated AEO remediation to self-serve SaaS teams and agencies with zero sales calls.",
    rows: [
      {
        feature: "Onboarding & Pricing",
        parrotrank: "Instant Free Scan + 7-day self-serve trial ($39–$249/mo)",
        competitor: "Enterprise sales-led contract",
      },
      {
        feature: "Self-Hostable Codebase",
        parrotrank: "100% open-source AGPLv3 on GitHub",
        competitor: "Closed enterprise SaaS",
      },
      {
        feature: "AI Crawler & Bot Telemetry",
        parrotrank: "Included via @parrotrank/edge & /p.js",
        competitor: "Enterprise add-on",
      },
      {
        feature: "Agentic Remediation (MCP/CLI/n8n)",
        parrotrank: "Built-in with Human-in-the-Loop GitHub PRs",
        competitor: "Analytics & advisory focus",
      },
      {
        feature: "Burst Credit Packs",
        parrotrank: "$25 / $75 on-demand packs without upgrading tier",
        competitor: "Annual seat/prompt commitments",
      },
    ],
    faqs: [
      {
        question: "Is ParrotRank suitable for SEO & AEO agencies managing multiple clients?",
        answer:
          "Yes. The Agency plan ($249/mo, or $199/mo annual) supports up to 20 domains, 1,000 daily prompts, white-label reports, and full n8n/MCP automation across client workspaces.",
      },
    ],
  },
];

export function getComparison(slug: string): ComparisonSpec | undefined {
  return COMPARISONS.find((c) => c.slug === slug);
}
