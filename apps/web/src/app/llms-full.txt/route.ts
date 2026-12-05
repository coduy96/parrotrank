import { AGENT_INTEGRATIONS } from "@/lib/agents-content";
import { DOC_PAGES } from "@/lib/docs-content";
import { FREE_TOOLS } from "@/lib/free-tools";
import { COMPARISONS } from "@/lib/comparisons";

export function GET() {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
  ).replace(/\/+$/, "");

  const sections = [
    `# ParrotRank — Complete AI Context (${base})

> ParrotRank is an open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine built for founders, indie hackers, SaaS growth teams, agencies, and AI agent builders.

## Canonical URLs
- Homepage & Free Scan: ${base}/
- Pricing & Cloud Plans: ${base}/pricing
- Free AEO Tools Hub: ${base}/tools
- AI Agent Integrations Hub: ${base}/agents
- Documentation Hub: ${base}/docs
- AI Context Index: ${base}/llms.txt
- Docs AI Context Index: ${base}/docs/llms.txt
- Docs Complete Markdown: ${base}/docs/llms-full.txt
- Sitemap: ${base}/sitemap.xml
- Crawler Rules: ${base}/robots.txt

## Key Capabilities
1. **Daily Multi-LLM Visibility Monitor & Share-of-Voice**: Automated daily grounded probes across OpenAI web_search (ChatGPT), Perplexity Sonar, Anthropic web_search (Claude), and Google AI Overviews (DataForSEO/Serper) with historical SOV deltas and sentiment scoring.
2. **Off-Site Citation Radar**: Surfaces the exact Reddit, GitHub, X, LinkedIn, and G2 threads LLMs cite instead of your brand, ranked by opportunity score (0–100).
3. **Technical AEO Audit & Hosted Dynamic /llms.txt**: 6-point technical audit (0–100 score) + zero-latency \`@parrotrank/edge\` middleware (Next.js & Cloudflare Workers) and \`/p.js\` referral pixel to serve dynamic \`/llms.txt\` and log GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, and ClaudeBot hits.
4. **Brand Memory & Approval Queue → GitHub Auto-PR**: Generates fact-checked Brand vs. Competitor MDX pages + \`FAQPage\` JSON-LD from Brand Memory and opens clean GitHub PRs only after explicit human approval (never auto-merges or auto-publishes).
5. **Triple Agentic Interface**: Remote Streamable HTTP MCP (\`/mcp\`, 8 tools, OAuth 2.1 DCR + PKCE S256, RFC 9728 discovery), npm CLI (\`parrotrank\` + \`skills/parrotrank/SKILL.md\`, \`chmod 600\` token store with zero raw API keys in LLM prompt context), and \`n8n-nodes-parrotrank\`.

## Pricing Summary (Polar.sh Merchant of Record)
- **Open-Source Self-Host (AGPLv3)**: $0/mo (2-container Docker Compose: ParrotRank + PostgreSQL 16, zero Redis, AES-256-GCM BYOK keys, zero paywalls)
- **Starter Cloud**: $39/mo ($29/mo billed annually) — 1 domain, 50 daily prompts, 10 content gens/mo, 7-day trial
- **Growth Cloud (Agentic Autopilot)**: $99/mo ($79/mo billed annually) — 5 domains, 250 daily prompts, 40 content gens/mo, Off-Site Radar + Auto-PR, 7-day trial
- **Agency / Scale Cloud**: $249/mo ($199/mo billed annually) — 20 domains, 1,000 daily prompts, 150 content gens/mo, white-label reports, 7-day trial
- **Launch Promotion**: Auto-coupon \`LAUNCH20\` applies 20% off the first month on Cloud plans
- **Burst Credit Packs**: $25 (25 credits) / $75 (90 credits), non-expiring on-demand packs
- **ParrotRank-as-a-Service**: $499+/mo embedded AEO monitoring & hosted \`/llms.txt\` infrastructure`,
    `## AI Agent Integrations (${AGENT_INTEGRATIONS.length} Platforms)\n\nDirectory: ${base}/agents\n\n${AGENT_INTEGRATIONS.map(
      (agent) =>
        `### ${agent.headline}\n- URL: ${base}/agents/${agent.slug}\n- Category: ${agent.category}\n- Badge: ${agent.badge} (${agent.connectionMethod.toUpperCase()})\n- Quick Answer: ${agent.quickAnswer}\n- Docs: ${base}${agent.docsHref}\n- Safety: ${agent.safetyNote}\n\n\`\`\`\n${agent.setupSnippet}\n\`\`\``
    ).join("\n\n")}`,
    `## Free AEO Tools (No Signup Required)\n\n${FREE_TOOLS.map(
      (t) =>
        `### ${t.name}\n- URL: ${base}/tools/${t.slug}\n- Summary: ${t.quickAnswer}\n- Details: ${t.description}`
    ).join("\n\n")}`,
    `## Platform Comparisons\n\n${COMPARISONS.map(
      (c) =>
        `### ${c.headline}\n- URL: ${base}/vs/${c.slug}\n- Quick Answer: ${c.quickAnswer}\n- Verdict: ${c.verdict}\n${c.rows
          .map(
            (r) =>
              `  - **${r.feature}**: ParrotRank = ${r.parrotrank} | ${c.competitor} = ${r.competitor}`
          )
          .join("\n")}`
    ).join("\n\n")}`,
    `## Full Documentation\n\n${DOC_PAGES.map(
      (doc) =>
        `<!-- ${doc.slug} | ${base}/docs/${doc.slug} -->\n${doc.markdown}`
    ).join("\n\n---\n\n")}`,
  ];

  return new Response(`${sections.join("\n\n---\n\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "all",
      "Cache-Control":
        "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
