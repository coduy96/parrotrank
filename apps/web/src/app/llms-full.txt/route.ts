import { DOC_PAGES } from "@/lib/docs-content";
import { FREE_TOOLS } from "@/lib/free-tools";
import { COMPARISONS } from "@/lib/comparisons";

export function GET() {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
  ).replace(/\/+$/, "");

  const sections = [
    `# ParrotRank — Complete AI Context (${base})

ParrotRank is an open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine built for founders, indie hackers, SaaS growth teams, agencies, and AI agent builders.

## Key Capabilities
1. **Daily Multi-LLM Visibility Monitor & Share-of-Voice**: Automated daily probes across OpenAI web_search, Perplexity Sonar, Anthropic web_search, and Google AI Overviews with historical SOV deltas and sentiment scoring.
2. **Off-Site Citation Radar**: Surfaces the exact Reddit, GitHub, X, LinkedIn, and G2 threads LLMs cite instead of your brand, ranked by opportunity score.
3. **Technical AEO Audit & Hosted Dynamic /llms.txt**: 6-point technical audit + zero-latency \`@parrotrank/edge\` middleware and \`/p.js\` referral pixel to serve dynamic \`/llms.txt\` and log GPTBot, OAI-SearchBot, PerplexityBot, and ClaudeBot hits.
4. **Brand Memory & Approval Queue → GitHub Auto-PR**: Generates fact-checked Brand vs. Competitor MDX pages + \`FAQPage\` JSON-LD from Brand Memory and opens clean GitHub PRs only after human approval.
5. **Triple Agentic Interface**: Remote Streamable HTTP MCP (\`/mcp\`, OAuth 2.1 DCR + PKCE S256), npm CLI (\`parrotrank\` + \`SKILL.md\`), and \`n8n-nodes-parrotrank\`.

## Pricing Summary
- **Open-Source Self-Host (AGPLv3)**: $0/mo (2-container Docker Compose, BYOK keys, unlimited projects)
- **Starter Cloud**: $39/mo ($29/mo billed annually) — 1 domain, 50 daily prompts, 10 content gens/mo, 7-day trial
- **Growth Cloud (Agentic Autopilot)**: $99/mo ($79/mo billed annually) — 5 domains, 250 daily prompts, 40 content gens/mo, Off-Site Radar + Auto-PR
- **Agency / Scale Cloud**: $249/mo ($199/mo billed annually) — 20 domains, 1,000 daily prompts, 150 content gens/mo, white-label reports
- **Burst Credit Packs**: $25 (25 credits) / $75 (100 credits)
- **ParrotRank-as-a-Service**: $499+/mo managed service`,
    `## Free AEO Tools\n\n${FREE_TOOLS.map(
      (t) => `- **${t.name}** (${base}/tools/${t.slug}): ${t.description}`
    ).join("\n")}`,
    `## Platform Comparisons\n\n${COMPARISONS.map(
      (c) => `### ${c.headline}\n${c.verdict}\nURL: ${base}/vs/${c.slug}`
    ).join("\n\n")}`,
    `## Full Documentation\n\n${DOC_PAGES.map(
      (doc) => `<!-- ${doc.slug} -->\n${doc.markdown}`
    ).join("\n\n---\n\n")}`,
  ];

  return new Response(`${sections.join("\n\n---\n\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
