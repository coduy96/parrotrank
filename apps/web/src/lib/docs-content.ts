export interface DocPage {
  slug: string;
  title: string;
  summary: string;
  category: string;
  markdown: string;
}

export const DOC_PAGES: DocPage[] = [
  {
    slug: "quickstart",
    title: "Quickstart (Cloud & Self-Hosted Docker)",
    summary:
      "Deploy ParrotRank in 60 seconds with 2-container Docker Compose (AGPLv3 BYOK) or connect to ParrotRank Cloud.",
    category: "Getting Started",
    markdown: `# Quickstart

ParrotRank is an open-source, agent-first AI Search Visibility & SEO Growth Engine.

## Option A — Self-Host with Docker Compose (2 Containers, <512MB RAM)

\`\`\`bash
git clone https://github.com/parrotrank/parrotrank.git
cd parrotrank
cp .env.example .env
# Set BETTER_AUTH_SECRET, ENCRYPTION_KEY, and at least 1 AI API key (or add BYOK keys in UI)
docker compose -f docker/docker-compose.yml up -d
\`\`\`

- Web Dashboard: \`http://localhost:3000\`
- API & Remote MCP: \`http://localhost:4000\`
- Zero Redis or external queue containers — \`pg-boss\` runs natively inside PostgreSQL 16.

## Option B — ParrotRank Cloud (All Providers Bundled)

Start a 7-day free trial at \`/pricing\` with automatic 20% off first month (\`LAUNCH20\`). OpenAI, Perplexity, Anthropic, and Google AI Overviews providers are pre-configured with zero API key setup.`,
  },
  {
    slug: "cli",
    title: "Official CLI & Agent Skill (OpenClaw, Claude Code, Cursor)",
    summary:
      "Operate ParrotRank from terminal agents with OAuth PKCE login — API tokens never enter LLM context.",
    category: "Agent Interfaces",
    markdown: `# Official CLI & SKILL.md

Never paste raw \`curl\` commands with API keys into agent prompts. Use the official \`parrotrank\` CLI so credentials stay safely stored in \`~/.config/parrotrank/credentials.json\` (\`chmod 600\`).

## Install & Authenticate

\`\`\`bash
npm install -g parrotrank
parrotrank auth login
parrotrank auth status --json
\`\`\`

## Essential Agent Commands

\`\`\`bash
# List projects & check 30-day Share-of-Voice
parrotrank projects list --json
parrotrank visibility summary --project <slug> --days 30 --json

# Discover off-site Reddit, GitHub, X & LinkedIn citation gaps
parrotrank citations gaps --project <slug> --source reddit --min-score 65 --json

# Run Technical AEO audit & apply local codebase patches
parrotrank audit run --project <slug> --json
parrotrank audit apply-local --project <slug> --target . --dry-run --json

# Save Brand Memory & queue a Comparison MDX page in Approval Queue
parrotrank memory set --project <slug> --category proof_points --key stars "5K GitHub stars"
parrotrank page generate --project <slug> --competitor "RankSpot" --type comparison --json
parrotrank actions list --project <slug> --status pending_approval --json
\`\`\`

Install the skill file from \`skills/parrotrank/SKILL.md\` via ClawHub or \`npx skills add\`.`,
  },
  {
    slug: "mcp",
    title: "Remote Streamable HTTP MCP & OAuth 2.1 DCR",
    summary:
      "Connect ChatGPT Connectors, Claude Marketplace, Cursor, and Claude Code via OAuth 2.1 Dynamic Client Registration.",
    category: "Agent Interfaces",
    markdown: `# Remote MCP Server (/mcp)

ParrotRank ships a Streamable HTTP MCP server (\`2025-03-26\`) with full OAuth 2.1 Dynamic Client Registration (RFC 7591, RFC 9728, RFC 8414, PKCE S256).

## Discovery Endpoints

- Protected Resource Metadata: \`GET /.well-known/oauth-protected-resource\`
- Authorization Server Metadata: \`GET /.well-known/oauth-authorization-server\`
- Dynamic Client Registration: \`POST /oauth/register\`
- MCP Endpoint: \`POST /mcp\`

## Connect from Claude Code

\`\`\`bash
claude mcp add --transport http parrotrank https://api.parrotrank.com/mcp
\`\`\`

## Available 8 MCP Tools

1. \`list_projects\` — List accessible domains and hosted \`/llms.txt\` URLs.
2. \`get_visibility_report\` — 30-day Share-of-Voice, citation rate, and competitor mentions.
3. \`run_visibility_check\` — Queue an immediate multi-LLM sweep.
4. \`get_offsite_citation_gaps\` — Extract Reddit, GitHub, X, LinkedIn, and G2 citation opportunities.
5. \`run_technical_aeo_audit\` — Audit \`/llms.txt\`, AI bots in \`robots.txt\`, JSON-LD, SSR metadata, and comparison coverage.
6. \`manage_brand_memory\` — Read or save persistent Brand Memory rules.
7. \`generate_comparison_page\` — Draft high-citation comparison MDX paused in Approval Queue.
8. \`review_action_queue\` — List, approve (requires \`confirm: true\`), or reject queued actions.`,
  },
  {
    slug: "edge",
    title: "Hosted /llms.txt & @parrotrank/edge Bot Analytics",
    summary:
      "Serve dynamic /llms.txt and track GPTBot, PerplexityBot, and ClaudeBot crawls with 0ms latency impact.",
    category: "Infrastructure Lock-In",
    markdown: `# Hosted /llms.txt & @parrotrank/edge

Keep your \`/llms.txt\` synchronized automatically and observe live AI bot crawls without slowing down user requests.

## Next.js Middleware

\`\`\`ts
import { createParrotRankNextMiddleware } from "@parrotrank/edge";

export const middleware = createParrotRankNextMiddleware({
  projectSlug: "your-project-slug",
  ingestToken: process.env.PARROTRANK_EDGE_TOKEN!,
});
\`\`\`

## Cloudflare Worker

\`\`\`ts
import { withParrotRankCloudflareWorker } from "@parrotrank/edge";

export default withParrotRankCloudflareWorker(
  {
    projectSlug: "your-project-slug",
    ingestToken: "pr_edge_...",
  },
  (request) => fetch(request)
);
\`\`\`

## Webflow / WordPress / Framer (No-Code)

\`\`\`html
<script defer src="https://api.parrotrank.com/p.js" data-project="your-project-slug"></script>
\`\`\``,
  },
  {
    slug: "n8n",
    title: "n8n Community Node (n8n-nodes-parrotrank)",
    summary:
      "Trigger Slack/Telegram alerts on high-score Reddit/GitHub citation gaps and automate weekly AEO content drafts.",
    category: "Automations",
    markdown: `# n8n Integration

Install \`n8n-nodes-parrotrank\` in your self-hosted or cloud n8n instance.

## Credentials

- **Base URL:** \`https://api.parrotrank.com\` (or your self-hosted Docker API URL)
- **API Key:** Workspace key \`pr_live_...\` from Settings -> BYOK & Agent Keys

## Included Nodes

- **ParrotRank Trigger:** Polls for newly discovered High-Score Off-Site Citation Gaps or Pending Approval Actions (built-in ID deduplication).
- **ParrotRank Action:** Get Visibility Summary, Queue Visibility Sweep, Get Off-Site Citation Gaps, Queue Technical Audit, Generate Comparison Draft, and List Approval Queue.

Import the ready-to-run workflow JSON from \`packages/n8n-node/templates/autopilot-aeo-workflow.json\`.`,
  },
  {
    slug: "api",
    title: "REST API v1 & Polar.sh Billing Webhooks",
    summary:
      "Core HTTP endpoints for Workspaces, Projects, Visibility Analytics, Citation Radar, Actions Queue, and Polar MoR webhooks.",
    category: "Reference",
    markdown: `# REST API v1 Reference

Authenticate every \`/v1/*\` call via Better Auth session cookie, Workspace API Key (\`Authorization: Bearer pr_live_...\`), or OAuth 2.1 Access Token (\`Authorization: Bearer pr_oat_...\`).

## Core Endpoints

- \`GET /health\` — Database connectivity and runtime mode (\`self_hosted\` or \`cloud\`).
- \`GET /v1/workspaces\` — List workspaces & active billing limits.
- \`PUT /v1/workspaces/:id/secrets\` — Encrypt & save BYOK provider key (AES-256-GCM).
- \`GET /v1/projects/:id/visibility?days=30\` — Share-of-Voice summary, daily trend, engine breakdown, competitor share.
- \`GET /v1/projects/:id/citations\` — Off-site Citation Radar filtered by \`sourceType\`, \`minScore\`, \`status\`.
- \`POST /v1/projects/:id/jobs/sweep\` — Enqueue durable multi-LLM visibility sweep.
- \`POST /v1/projects/:id/jobs/audit\` — Enqueue live HTTPS Technical AEO audit.
- \`POST /v1/projects/:id/jobs/comparison\` — Queue comparison/alternative MDX generation (pauses in Approval Queue).
- \`POST /v1/projects/:id/actions/:actionId/approve\` — Approve and open GitHub PR via GitHub App.
- \`POST /webhooks/polar\` — Standard Webhooks HMAC-SHA256 verified handler for \`customer.state_changed\` and \`order.paid\`.`,
  },
];

export function getDocBySlug(slug: string): DocPage | undefined {
  return DOC_PAGES.find((d) => d.slug === slug);
}
