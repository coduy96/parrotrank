export interface ComparisonSpec {
  slug: string;
  competitor: string;
  headline: string;
  summary: string;
  quickAnswer: string;
  verdict: string;
  updatedAt: string;
  keywords: string[];
  bestForParrotRank: string[];
  bestForCompetitor: string[];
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
    headline:
      "ParrotRank vs. RankSpot (2026): Open-Source Agentic AEO vs. Closed Monitoring",
    summary:
      "Compare ParrotRank and RankSpot across multi-LLM citation tracking, open-source AGPLv3 self-hosting, MCP/CLI/n8n agent execution, hosted /llms.txt analytics, and transparent pricing.",
    quickAnswer:
      "ParrotRank is an open-source (AGPLv3) agentic AEO engine that pairs daily ChatGPT, Perplexity, Claude, and Google AI Overview monitoring with off-site citation gap scoring, hosted /llms.txt bot analytics, and human-approved GitHub PRs via MCP, CLI, and n8n. RankSpot is a closed SaaS dashboard focused on monitoring.",
    verdict:
      "Choose ParrotRank if you want daily multi-LLM tracking PLUS off-site citation radar, hosted dynamic /llms.txt with AI Bot Analytics, open-source self-hosting, and safe agent execution (MCP, CLI, n8n, GitHub PRs) starting at $39/mo (or $0 self-hosted).",
    updatedAt: "2026-04-15",
    keywords: [
      "ParrotRank vs RankSpot",
      "RankSpot alternative",
      "open-source AEO tool",
      "AI search visibility monitoring",
      "agentic SEO platform",
    ],
    bestForParrotRank: [
      "Teams that want both daily AI citation tracking and automated remediation via MCP, CLI, n8n, and GitHub PRs.",
      "Developers and founders who want the option to self-host free under AGPLv3 with BYOK API keys.",
      "Growth teams needing live AI bot crawl telemetry (GPTBot, PerplexityBot, ClaudeBot) and hosted dynamic /llms.txt.",
    ],
    bestForCompetitor: [
      "Teams looking strictly for a closed, hosted monitoring dashboard without CLI, MCP, or self-hosting workflows.",
      "Organizations already standardized on RankSpot reporting exports without GitHub PR automation.",
    ],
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
        parrotrank:
          "Built-in Reddit, GitHub, X, LinkedIn & G2 opportunity scoring",
        competitor: "Basic citation list",
      },
      {
        feature: "Hosted /llms.txt & AI Bot Analytics",
        parrotrank:
          "Dynamic edge middleware (@parrotrank/edge) + live bot hit logs",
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
        parrotrank: "$0 Self-Host · $39/mo Cloud ($29/mo annual, 7-day trial)",
        competitor: "Closed SaaS subscription",
      },
    ],
    faqs: [
      {
        question:
          "Can I self-host ParrotRank instead of paying for a cloud plan?",
        answer:
          "Yes. ParrotRank is open-source under AGPLv3 and runs in 2 Docker containers (ParrotRank all-in-one + PostgreSQL 16) with your own API keys (BYOK) and zero artificial paywalls.",
      },
      {
        question: "Does ParrotRank auto-publish changes without human review?",
        answer:
          "Never by default. AI agents (OpenClaw, Claude Code, ChatGPT, n8n) generate AEO comparison pages or /llms.txt patches as draft items in your Approval Queue. A human clicks Approve before ParrotRank opens a GitHub PR.",
      },
      {
        question:
          "Which AI search engines does ParrotRank monitor compared to RankSpot?",
        answer:
          "ParrotRank runs daily grounded probes across four engines: OpenAI web_search (ChatGPT), Perplexity Sonar, Anthropic web_search (Claude), and Google AI Overviews via DataForSEO/Serper.",
      },
    ],
  },
  {
    slug: "peec-ai",
    competitor: "Peec AI",
    headline:
      "ParrotRank vs. Peec AI (2026): Agentic Execution & Open-Source Alternative",
    summary:
      "See how ParrotRank compares to Peec AI for teams that want both daily Share-of-Voice tracking and automated technical AEO fixes via MCP, CLI, and GitHub PRs.",
    quickAnswer:
      "ParrotRank is an open-source, self-serve alternative to Peec AI built for founders, SaaS teams, and agencies. While Peec AI centers on brand visibility analytics dashboards, ParrotRank combines daily Share-of-Voice tracking with off-site citation gap radar, hosted /llms.txt edge analytics, and agent-executed GitHub PRs.",
    verdict:
      "Peec AI focuses on enterprise brand visibility dashboards. ParrotRank pairs daily Share-of-Voice monitoring with actionable off-site citation radar, hosted /llms.txt, and native agent execution for indie founders, SaaS teams, and agencies.",
    updatedAt: "2026-04-15",
    keywords: [
      "ParrotRank vs Peec AI",
      "Peec AI alternative",
      "open-source Peec AI alternative",
      "ChatGPT share of voice tracker",
      "AEO automation",
    ],
    bestForParrotRank: [
      "SaaS teams and agencies wanting transparent self-serve pricing ($39–$249/mo) or free AGPLv3 self-hosting.",
      "AI-native engineering teams operating AEO directly from Claude Code, Cursor, ChatGPT Connectors, or n8n.",
      "Teams that want to turn visibility findings directly into fact-checked comparison pages and /llms.txt updates.",
    ],
    bestForCompetitor: [
      "Marketing teams that only want web-based visibility dashboards and executive reporting.",
      "Enterprises without developer workflows or GitHub-based content pipelines.",
    ],
    rows: [
      {
        feature: "Open-Source / BYOK Option",
        parrotrank: "Yes (AGPLv3, 2-container Docker)",
        competitor: "No (proprietary SaaS)",
      },
      {
        feature: "Daily Multi-LLM Tracking",
        parrotrank:
          "OpenAI web_search, Perplexity Sonar, Anthropic, Google AIO",
        competitor: "Multi-model prompt monitoring",
      },
      {
        feature: "MCP & CLI Native Control",
        parrotrank: "Remote Streamable HTTP MCP + npm CLI + n8n node",
        competitor: "Web dashboard focus",
      },
      {
        feature: "Hosted /llms.txt & Bot Telemetry",
        parrotrank: "Included via @parrotrank/edge (0ms latency) & /p.js",
        competitor: "Not bundled as edge middleware",
      },
      {
        feature: "Automated Comparison Page PRs",
        parrotrank: "Brand Memory + Approval Queue + GitHub App PR",
        competitor: "Reporting & recommendations",
      },
      {
        feature: "Transparent Starter Pricing",
        parrotrank:
          "$39/mo Starter · $99/mo Growth · $249/mo Agency (-25% annual)",
        competitor: "Higher mid-market starting tiers",
      },
    ],
    faqs: [
      {
        question:
          "How fast can I connect ParrotRank to Claude Code or OpenClaw?",
        answer:
          "Install the CLI with `npm i -g parrotrank && parrotrank auth login`, or point any MCP client at `/mcp` with OAuth 2.1 Dynamic Client Registration — zero raw API keys ever enter the LLM prompt context.",
      },
      {
        question:
          "Does ParrotRank track real AI crawler traffic like GPTBot and PerplexityBot?",
        answer:
          "Yes. Install `@parrotrank/edge` (Next.js or Cloudflare Worker, 0ms added latency) or drop in the `/p.js` pixel to track AI bot hits and AI search referral conversions.",
      },
      {
        question: "How does ParrotRank pricing compare to Peec AI?",
        answer:
          "ParrotRank is free to self-host under AGPLv3 with your own keys, or starts at $39/mo ($29/mo billed annually) on ParrotRank Cloud with a 7-day free trial and 20% off month one via LAUNCH20.",
      },
    ],
  },
  {
    slug: "profound",
    competitor: "Profound",
    headline:
      "ParrotRank vs. Profound (2026): Self-Serve & Open-Source AEO Engine",
    summary:
      "Compare ParrotRank and Profound for SaaS growth teams and agencies looking for transparent pricing, open-source ownership, and agent-driven AEO execution.",
    quickAnswer:
      "Profound is a closed enterprise AI visibility platform priced via custom sales contracts. ParrotRank delivers daily multi-LLM tracking, AI crawler telemetry, off-site citation radar, and agent-driven GitHub PR remediation with transparent self-serve pricing ($39–$249/mo) or free AGPLv3 self-hosting.",
    verdict:
      "Profound targets Fortune 500 enterprise budgets with custom sales contracts. ParrotRank brings the same multi-LLM visibility, AI bot telemetry, and automated AEO remediation to self-serve SaaS teams and agencies with zero sales calls.",
    updatedAt: "2026-04-15",
    keywords: [
      "ParrotRank vs Profound",
      "Profound AEO alternative",
      "open-source Profound alternative",
      "AI bot analytics",
      "self-serve GEO platform",
    ],
    bestForParrotRank: [
      "Indie founders, SaaS teams, and agencies who want instant self-serve onboarding with zero sales calls.",
      "Engineering-led teams that value AGPLv3 open-source ownership, Docker self-hosting, and OAuth 2.1 MCP control.",
      "Teams needing flexible Burst Credit Packs ($25 / $75) without committing to annual enterprise minimums.",
    ],
    bestForCompetitor: [
      "Fortune 500 enterprises requiring dedicated account teams and custom procurement contracts.",
      "Large brand organizations prioritizing bespoke enterprise advisory over self-hosted developer tooling.",
    ],
    rows: [
      {
        feature: "Onboarding & Pricing",
        parrotrank:
          "Instant Free Scan + 7-day self-serve trial ($39–$249/mo)",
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
        parrotrank:
          "$25 (25 credits) / $75 (90 credits) on-demand without upgrading",
        competitor: "Annual seat/prompt commitments",
      },
    ],
    faqs: [
      {
        question:
          "Is ParrotRank suitable for SEO & AEO agencies managing multiple clients?",
        answer:
          "Yes. The Agency plan ($249/mo, or $199/mo annual) supports up to 20 domains, 1,000 daily prompts, white-label reports, and full n8n/MCP automation across client workspaces.",
      },
      {
        question: "Does ParrotRank require a sales call to try?",
        answer:
          "No. You can run an instant 0–100 Technical AEO Scan on the homepage without signing up, deploy the AGPLv3 Docker stack immediately, or start a 7-day Cloud trial self-serve.",
      },
      {
        question:
          "Can ParrotRank be embedded inside a CMS or agency platform?",
        answer:
          "Yes. ParrotRank-as-a-Service ($499+/mo) provides REST API v1 and hosted /llms.txt infrastructure for CMS builders, hosting providers, and multi-tenant agency platforms.",
      },
    ],
  },
  {
    slug: "otterly-ai",
    competitor: "Otterly.AI",
    headline:
      "ParrotRank vs. Otterly.AI (2026): Agentic AEO Execution vs. Prompt Monitoring",
    summary:
      "Compare ParrotRank and Otterly.AI across multi-LLM citation monitoring, off-site Reddit & GitHub citation radar, hosted /llms.txt bot analytics, open-source self-hosting, and agent automation.",
    quickAnswer:
      "Otterly.AI focuses on monitoring brand mentions and links across AI search prompts. ParrotRank includes daily multi-LLM tracking across ChatGPT, Perplexity, Claude, and Google AI Overviews, and adds open-source AGPLv3 self-hosting, hosted /llms.txt with AI Bot Analytics, and MCP/CLI/n8n GitHub PR execution.",
    verdict:
      "Choose ParrotRank if you want to go beyond prompt monitoring into automated AEO execution — discovering off-site citation gaps, serving dynamic /llms.txt with live AI crawler logs, and shipping human-approved comparison pages via MCP, CLI, and GitHub PRs.",
    updatedAt: "2026-04-15",
    keywords: [
      "ParrotRank vs Otterly.AI",
      "Otterly.AI alternative",
      "open-source Otterly alternative",
      "AI search optimization tool",
      "ChatGPT brand monitoring",
    ],
    bestForParrotRank: [
      "Teams that want monitoring AND execution (technical AEO patches, dynamic /llms.txt, comparison page GitHub PRs).",
      "Founders and agencies looking for an open-source AGPLv3 engine with Remote MCP, npm CLI, and n8n workflows.",
      "Sites that need real-time GPTBot, OAI-SearchBot, PerplexityBot, and ClaudeBot hit analytics.",
    ],
    bestForCompetitor: [
      "Content marketers who want a lightweight hosted prompt-monitoring UI without code or GitHub integration.",
      "Teams tracking brand mentions purely for manual reporting decks.",
    ],
    rows: [
      {
        feature: "License & Deployment",
        parrotrank: "Open-Source AGPLv3 (2-container Docker) or Managed Cloud",
        competitor: "Closed SaaS only",
      },
      {
        feature: "Daily Multi-LLM Tracking",
        parrotrank:
          "ChatGPT (OpenAI web_search), Perplexity Sonar, Claude & Google AIO",
        competitor: "ChatGPT, Perplexity & Google AIO monitoring",
      },
      {
        feature: "Off-Site Citation Gap Scoring",
        parrotrank:
          "Scored Reddit, GitHub, X, LinkedIn & G2 opportunities (0–100)",
        competitor: "Link citation tracking",
      },
      {
        feature: "Hosted /llms.txt & AI Bot Logs",
        parrotrank:
          "Included via @parrotrank/edge middleware + /p.js referral pixel",
        competitor: "Not included",
      },
      {
        feature: "Agentic Control (MCP / CLI / n8n)",
        parrotrank:
          "OAuth 2.1 Streamable HTTP MCP (8 tools) + npm CLI + n8n node",
        competitor: "Web UI only",
      },
      {
        feature: "Content & Technical Remediation",
        parrotrank:
          "Brand Memory + Comparison MDX generator + Approval Queue → GitHub PR",
        competitor: "Manual GEO audit checklists",
      },
      {
        feature: "Starting Price",
        parrotrank:
          "$0 Self-Host · $39/mo Starter ($29/mo annual, 7-day trial + LAUNCH20)",
        competitor: "Tiered monthly prompt plans",
      },
    ],
    faqs: [
      {
        question: "What is the main difference between ParrotRank and Otterly.AI?",
        answer:
          "Otterly.AI is primarily a closed SaaS monitoring tool for AI search mentions and links. ParrotRank is an open-source (AGPLv3) execution engine that combines daily multi-LLM tracking with off-site citation gap scoring, hosted dynamic /llms.txt with AI bot analytics, and safe agentic remediation via MCP, CLI, n8n, and GitHub PRs.",
      },
      {
        question: "Can I migrate my tracked buyer prompts from Otterly.AI to ParrotRank?",
        answer:
          "Yes. Add your domain in ParrotRank Cloud or self-hosted Docker, import your buyer prompts via the dashboard, REST API v1, or `parrotrank` CLI, and start daily multi-LLM Share-of-Voice tracking immediately.",
      },
      {
        question: "Does ParrotRank include Claude and Google AI Overviews?",
        answer:
          "Yes. ParrotRank monitors four engines out of the box: OpenAI web_search (ChatGPT), Perplexity Sonar, Anthropic web_search (Claude), and Google AI Overviews via DataForSEO or Serper.",
      },
    ],
  },
];

export function getComparison(slug: string): ComparisonSpec | undefined {
  return COMPARISONS.find((c) => c.slug === slug);
}
