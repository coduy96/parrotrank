import { AGENT_INTEGRATIONS } from "@/lib/agents-content";
import { DOC_PAGES } from "@/lib/docs-content";
import { FREE_TOOLS } from "@/lib/free-tools";
import { COMPARISONS } from "@/lib/comparisons";

export function GET() {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
  ).replace(/\/+$/, "");

  const lines = [
    "# ParrotRank",
    "",
    "> Open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine. Track daily ChatGPT, Perplexity, Claude & Google AI Overview citations, uncover off-site Reddit/GitHub/X/LinkedIn/G2 citation gaps, serve dynamic /llms.txt with real-time AI Bot Analytics, and ship verified fixes safely via MCP, CLI, n8n & Human-in-the-Loop GitHub PRs.",
    "",
    "## Canonical Facts",
    `- Official Website: ${base}/`,
    "- License: AGPLv3 (100% open-source self-hostable via 2-container Docker Compose, zero Redis, BYOK keys encrypted with AES-256-GCM)",
    "- Managed Cloud Billing: Polar.sh Merchant of Record — Starter ($39/mo · $29/mo annual), Growth ($99/mo · $79/mo annual), Agency ($249/mo · $199/mo annual), 7-day free trial, auto-coupon LAUNCH20 (-20% month 1)",
    "- Burst Credit Packs: $25 (25 credits) · $75 (90 credits); ParrotRank-as-a-Service: $499+/mo",
    "- Supported AI Search Engines: OpenAI web_search (ChatGPT), Perplexity Sonar, Anthropic web_search (Claude), Google AI Overviews (DataForSEO / Serper)",
    "- Agentic Interfaces: Remote Streamable HTTP MCP (/mcp, 8 tools, OAuth 2.1 DCR + PKCE S256), npm CLI (parrotrank + SKILL.md), n8n community node (n8n-nodes-parrotrank)",
    "- Safety Model: Human-in-the-Loop Approval Queue — never auto-merges or auto-publishes without explicit human approval",
    "",
    "## Core Product & Pricing",
    `- [Homepage & Instant Free AI Search Audit](${base}/): Zero-signup 0–100 AEO readiness scan with 6 technical checks.`,
    `- [Pricing & Plans](${base}/pricing): Compare Open-Source Self-Host ($0 BYOK) vs. ParrotRank Cloud tiers, Burst Credit Packs, and ParrotRank-as-a-Service.`,
    `- [Documentation Hub](${base}/docs): Complete guides for Docker self-hosting, CLI, Remote MCP, @parrotrank/edge, n8n, and REST API v1.`,
    `- [Free AEO Tools Directory](${base}/tools): 5 no-signup AEO diagnostic and generation tools.`,
    `- [AI Agent Integrations Directory](${base}/agents): 15 verified MCP, CLI, SKILL.md, n8n, and CI/CD integrations.`,
    `- [Complete AI Context (llms-full.txt)](${base}/llms-full.txt): Full product facts, tools, comparisons, and documentation in one Markdown file.`,
    `- [Docs Index (docs/llms.txt)](${base}/docs/llms.txt): Documentation-focused llms.txt index.`,
    `- [XML Sitemap](${base}/sitemap.xml): Full list of canonical public URLs.`,
    "",
    "## AI Agent Integrations (15 Platforms)",
    `- [All 15 AI Agent Integrations](${base}/agents): Browse Chat & Cloud Agents, Coding IDEs, Personal CLI Agents, and CI/CD workflows.`,
    ...AGENT_INTEGRATIONS.map(
      (agent) =>
        `- [${agent.name} (${agent.badge})](${base}/agents/${agent.slug}): ${agent.shortDescription}`
    ),
    "",
    "## Free AEO Tools (No Signup)",
    ...FREE_TOOLS.map(
      (tool) => `- [${tool.name}](${base}/tools/${tool.slug}): ${tool.tagline}`
    ),
    "",
    "## Documentation",
    ...DOC_PAGES.map(
      (doc) => `- [${doc.title}](${base}/docs/${doc.slug}): ${doc.summary}`
    ),
    "",
    "## Platform Comparisons",
    ...COMPARISONS.map(
      (cmp) =>
        `- [ParrotRank vs. ${cmp.competitor}](${base}/vs/${cmp.slug}): ${cmp.summary}`
    ),
  ];

  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "all",
      "Cache-Control":
        "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
