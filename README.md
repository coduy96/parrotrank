<p align="center">
  <img src="./apps/web/public/brand/logo-full.png" alt="ParrotRank" width="320" />
</p>

<h3 align="center">Open-Source, Agent-First AI Search Visibility (AEO/GEO) &amp; SEO Growth Engine</h3>

<p align="center">
  Track how <strong>ChatGPT</strong>, <strong>Perplexity</strong>, <strong>Claude</strong>, and <strong>Google AI Overviews</strong> cite your brand every day, uncover off-site citation gaps (Reddit, GitHub, X, LinkedIn, G2), serve dynamic <code>/llms.txt</code> with real-time AI Bot Analytics, and let AI agents ship verified fixes via a Human-in-the-Loop Approval Queue &rarr; GitHub PR.
</p>

---

## Why ParrotRank?

Most AI visibility tools stop at passive dashboards. **ParrotRank closes the 4-step retention &amp; execution loop:**

1. **Daily Multi-LLM Visibility Monitor &amp; Share-of-Voice** — Grounded daily probes via OpenAI `web_search`, Perplexity Sonar, Anthropic `web_search`, and Google AI Overviews with historical SOV deltas &amp; sentiment tracking.
2. **Off-Site Citation Radar** — Pinpoints the exact Reddit, GitHub, X, LinkedIn, and G2 threads LLMs cite instead of your domain, ranked by opportunity score.
3. **Technical AEO Audit + Hosted Dynamic `/llms.txt` &amp; AI Bot Analytics** — 6-point technical audit + zero-latency `@parrotrank/edge` middleware (Next.js / Cloudflare Worker) and `/p.js` referral pixel tracking `GPTBot`, `OAI-SearchBot`, `PerplexityBot`, and `ClaudeBot`.
4. **Brand Memory + Human-in-the-Loop Approval Queue &rarr; GitHub Auto-PR** — Generates fact-checked Brand vs. Competitor MDX pages + `FAQPage` JSON-LD and opens GitHub PRs only after human approval.

---

## Quick Start (Self-Hosted — 2 Containers, AGPLv3, BYOK)

Zero Redis, zero RabbitMQ, zero Temporal — background queues run natively on PostgreSQL via `pg-boss`.

```bash
cp .env.example .env
# Set BETTER_AUTH_SECRET and ENCRYPTION_KEY (openssl rand -hex 32)
# Set Google and/or GitHub OAuth client ID + secret for sign-in
# Optional: add OPENAI_API_KEY / PERPLEXITY_API_KEY / ANTHROPIC_API_KEY or enter BYOK keys in the UI
docker compose -f docker/docker-compose.yml up -d
```

- **Web Dashboard &amp; Free AEO Tools:** `http://localhost:3000`
- **REST API, OAuth 2.1 &amp; Remote MCP:** `http://localhost:4000`
- **Health Check:** `http://localhost:4000/health`

### 1-Click Self-Host Templates &amp; Production Scale

| Target | File | Topology |
|---|---|---|
| **Coolify** | [`docker/templates/coolify.yaml`](./docker/templates/coolify.yaml) | 2 containers, auto-generated hex secrets |
| **Railway** | [`docker/templates/railway.json`](./docker/templates/railway.json) | All-in-one Dockerfile + `/health` check |
| **Elestio** | [`docker/templates/elestio.json`](./docker/templates/elestio.json) | Docker Compose + automated backups |
| **Cloud / Scale** | [`docker/docker-compose.prod.yml`](./docker/docker-compose.prod.yml) | Split `web`, `api`, `worker`, `postgres` (`--scale worker=N`) |

---

## Triple Agentic Interface (OpenClaw, Claude, ChatGPT &amp; n8n)

### 1. Remote Streamable HTTP MCP (OAuth 2.1 DCR + PKCE S256)
Point Claude, ChatGPT, Cursor, or any MCP client to `http://localhost:4000/mcp` (or `https://api.parrotrank.com/mcp`). Includes RFC 9728 discovery + 8 scoped tools (`list_projects`, `get_visibility_summary`, `get_offsite_citation_gaps`, `run_technical_audit`, `trigger_visibility_sweep`, `get_brand_memory`, `draft_comparison_page`, `list_approval_queue`).

### 2. CLI + `SKILL.md` (Zero API keys in LLM prompt context)
```bash
npm i -g parrotrank
parrotrank auth login
parrotrank projects list
parrotrank audit run --project <project-id>
parrotrank gaps list --project <project-id>
```
Agent skill definition lives in [`skills/parrotrank/SKILL.md`](./skills/parrotrank/SKILL.md).

### 3. n8n Community Node
Install `n8n-nodes-parrotrank` from [`packages/n8n-node`](./packages/n8n-node) and import the ready-to-run weekly AEO Autopilot template from [`packages/n8n-node/templates/autopilot-aeo-workflow.json`](./packages/n8n-node/templates/autopilot-aeo-workflow.json).

---

## Local Development

```bash
pnpm install
cp .env.example .env
# Start PostgreSQL 16+ and run migrations:
pnpm db:migrate
# Build, typecheck, and run unit tests:
pnpm build && pnpm typecheck && pnpm test
# Run all services in watch mode:
pnpm dev
```

## Monorepo Architecture

| Package | Description |
|---|---|
| `apps/web` | Next.js 16 App Router dashboard, Homepage Instant Free Scan, 5 SSG Free AEO Tools, Docs + `/llms.txt`, Pricing (Polar.sh embed) |
| `apps/api` | Hono REST API v1, Better Auth (Organizations), OAuth 2.1 DCR + PKCE, Remote MCP (`/mcp`), Hosted `/llms.txt` &amp; Bot Ingest, Polar Webhooks |
| `apps/worker` | `pg-boss` PostgreSQL-native durable worker &amp; daily visibility scheduler |
| `packages/db` | Drizzle ORM schema (24 Postgres tables), migrations &amp; AES-256-GCM BYOK vault |
| `packages/core` | Grounded AI/SERP adapters, Technical AEO Auditor, Comparison Page Generator, GitHub App RS256 client, Runtime Env Validator |
| `packages/edge` | `@parrotrank/edge` Next.js Middleware &amp; Cloudflare Worker (0ms latency `/llms.txt` + AI bot logger) |
| `packages/cli` | `parrotrank` npm CLI with browser OAuth login &amp; `chmod 600` token store |
| `packages/n8n-node` | `n8n-nodes-parrotrank` community node + workflow template |

## Go-to-Market &amp; Distribution

See [`launch/gtm-launch-kit.md`](./launch/gtm-launch-kit.md), [`launch/mcp-directory.json`](./launch/mcp-directory.json), and [`launch/clawhub.json`](./launch/clawhub.json).

## License

Self-hosted open-source edition is licensed under [AGPLv3](./LICENSE). Managed Cloud subscriptions are billed via Polar.sh.
