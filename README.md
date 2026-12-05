<p align="center">
  <a href="https://parrotrank.com">
    <img src="./.github/assets/readme-hero.png" alt="ParrotRank — Open-Source Agent-First AI Search Visibility (AEO/GEO) & SEO Growth Engine" width="100%" />
  </a>
</p>

<h3 align="center">Open-Source, Agent-First AI Search Visibility (AEO/GEO) &amp; SEO Growth Engine</h3>

<p align="center">
  Track how <strong>ChatGPT</strong>, <strong>Perplexity</strong>, <strong>Claude</strong>, and <strong>Google AI Overviews</strong> cite your brand daily, uncover off-site citation gaps (Reddit, GitHub, X, LinkedIn, G2), serve dynamic <code>/llms.txt</code> with real-time AI bot logs, and ship verified fixes through a <strong>Human-in-the-Loop Approval Queue &rarr; GitHub Auto-PR</strong>.
</p>

<p align="center">
  <a href="https://github.com/coduy96/parrotrank/stargazers">
    <img src="https://img.shields.io/github/stars/coduy96/parrotrank?style=flat-square&color=82E838&labelColor=111114" alt="GitHub Stars" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/license-AGPLv3-82E838?style=flat-square&labelColor=111114" alt="AGPLv3 License" />
  </a>
  <a href="https://github.com/coduy96/parrotrank/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/coduy96/parrotrank/ci.yml?branch=main&style=flat-square&label=CI&labelColor=111114" alt="CI Status" />
  </a>
  <a href="https://github.com/coduy96/parrotrank/pkgs/container/parrotrank">
    <img src="https://img.shields.io/badge/ghcr.io-parrotrank-30C048?style=flat-square&logo=docker&logoColor=white&labelColor=111114" alt="GHCR Docker Image" />
  </a>
  <a href="https://parrotrank.com">
    <img src="https://img.shields.io/badge/live-parrotrank.com-82E838?style=flat-square&labelColor=111114" alt="Live at parrotrank.com" />
  </a>
  <a href="./CONTRIBUTING.md">
    <img src="https://img.shields.io/badge/PRs-welcome-34D399?style=flat-square&labelColor=111114" alt="PRs Welcome" />
  </a>
</p>

<p align="center">
  <a href="https://parrotrank.com"><strong>Live Platform</strong></a> &middot;
  <a href="https://parrotrank.com/tools">Free AEO Tools</a> &middot;
  <a href="https://parrotrank.com/agents">15 AI Agent Guides</a> &middot;
  <a href="https://parrotrank.com/docs">Docs</a> &middot;
  <a href="#quick-start-self-hosted--2-containers-agplv3-byok">Self-Host (60s)</a> &middot;
  <a href="https://parrotrank.com/pricing">Cloud Pricing</a>
</p>

---

## Live Product Showcase

<p align="center">
  <a href="https://parrotrank.com">
    <img src="./.github/assets/preview-hero.png" alt="ParrotRank Hero — Dual-mode Agentic/Classic AEO & Instant Free AEO Audit" width="100%" />
  </a>
</p>

<table>
  <tr>
    <td width="50%">
      <a href="https://parrotrank.com">
        <img src="./.github/assets/preview-dashboard-sov.png" alt="Daily Multi-LLM Share-of-Voice & Engine Coverage" width="100%" />
      </a>
      <p align="center"><sub><strong>01 · Daily Multi-LLM Share-of-Voice</strong> — Grounded probes across ChatGPT, Perplexity, Claude &amp; Google AIO</sub></p>
    </td>
    <td width="50%">
      <a href="https://parrotrank.com">
        <img src="./.github/assets/preview-citation-radar.png" alt="Off-Site Citation Radar for Reddit, GitHub, and G2" width="100%" />
      </a>
      <p align="center"><sub><strong>02 · Off-Site Citation Radar</strong> — Exact Reddit, GitHub &amp; G2 threads LLMs cite instead of your domain</sub></p>
    </td>
  </tr>
</table>

---

## Why ParrotRank?

Most AI visibility tools stop at passive dashboards. **ParrotRank closes the 4-module retention &amp; execution loop** and exposes every capability cleanly to AI agents without leaking raw API keys:

| Module | What it does | Grounding &amp; Safety |
|---|---|---|
| **01 · Daily Multi-LLM Visibility &amp; SoV** | Tracks mention rank, direct URL citations, sentiment &amp; historical Share-of-Voice deltas | Grounded OpenAI `web_search`, Perplexity Sonar, Anthropic `web_search` &amp; Google AI Overviews |
| **02 · Off-Site Citation Radar** | Uncovers third-party Reddit, GitHub, X, LinkedIn &amp; G2 URLs AI models cite ahead of you | Ranked 0–100 by opportunity score across active buyer prompts |
| **03 · Technical AEO Audit + `/llms.txt` &amp; Bot Logs** | 6-point technical audit (0–100) + hosted dynamic `/llms.txt` &amp; real-time AI crawler analytics | Zero-latency `@parrotrank/edge` middleware (Next.js / Cloudflare) + `/p.js` pixel (`GPTBot`, `ClaudeBot`, `PerplexityBot`) |
| **04 · Brand Memory &rarr; Human-Approved GitHub PR** | Generates fact-checked Brand vs. Competitor MDX pages + `FAQPage` JSON-LD | **Human-in-the-Loop Approval Queue** — AI drafts &amp; stages; humans approve before GitHub App opens a PR |

---

## Architecture

```mermaid
flowchart LR
    Agents["AI Agents & Workflows<br/>Claude · ChatGPT · Cursor · OpenClaw · n8n"] -->|OAuth 2.1 PKCE / CLI| API["apps/api<br/>Hono REST v1 · Remote MCP (/mcp) · Better Auth"]
    Web["apps/web<br/>Next.js 16 Dashboard · Free AEO Tools"] -->|Same-Origin| API
    API -->|Enqueue| Queue["PostgreSQL 16 + pg-boss<br/>(25 tables · AES-256-GCM BYOK · Zero Redis)"]
    Queue --> Worker["apps/worker<br/>Daily Sweeps · Citation Radar · Technical Auditor"]
    Worker -->|Grounded Search| Engines["ChatGPT · Perplexity · Claude · Google AIO"]
    Worker -->|Draft MDX + JSON-LD| Approval["Human-in-the-Loop Approval Queue"]
    Approval -->|Human Approve| GitHub["GitHub App Auto-PR (RS256)"]
    Edge["@parrotrank/edge (Next.js / Cloudflare)"] -->|0ms /llms.txt + Bot Logs| API
```

---

## Quick Start (Self-Hosted — 2 Containers, AGPLv3, BYOK)

Zero Redis, zero RabbitMQ, zero Temporal — background queues run natively on PostgreSQL via `pg-boss`.

```bash
git clone https://github.com/coduy96/parrotrank.git
cd parrotrank
cp .env.example .env
# 1. Set BETTER_AUTH_SECRET and ENCRYPTION_KEY (openssl rand -hex 32)
# 2. Set Google and/or GitHub OAuth client ID + secret for passwordless sign-in
# 3. Optional: add OPENAI_API_KEY / PERPLEXITY_API_KEY / ANTHROPIC_API_KEY (or configure BYOK in UI)
docker compose --env-file .env -f docker/docker-compose.yml up -d
```

- **Web Dashboard &amp; Free AEO Tools:** `http://localhost:3000`
- **REST API, OAuth 2.1 &amp; Remote MCP:** `http://localhost:4000`
- **Health Check:** `http://localhost:4000/health`

Prebuilt multi-service images are also published publicly on GHCR:
`ghcr.io/coduy96/parrotrank:latest` · `ghcr.io/coduy96/parrotrank-web:latest` · `ghcr.io/coduy96/parrotrank-api:latest` · `ghcr.io/coduy96/parrotrank-worker:latest`

### 1-Click Self-Host Templates &amp; Production Scale

| Target | File | Topology |
|---|---|---|
| **Coolify** | [`docker/templates/coolify.yaml`](./docker/templates/coolify.yaml) | 2 containers, auto-generated hex secrets |
| **Railway** | [`docker/templates/railway.json`](./docker/templates/railway.json) | All-in-one Dockerfile + `/health` check |
| **Elestio** | [`docker/templates/elestio.json`](./docker/templates/elestio.json) | Docker Compose + automated backups |
| **Cloud / Scale** | [`docker/docker-compose.prod.yml`](./docker/docker-compose.prod.yml) | Split `web`, `api`, `worker`, `postgres` (`--scale worker=N`) |

---

## Triple Agentic Interface (Claude, ChatGPT, OpenClaw &amp; n8n)

### 1. Remote Streamable HTTP MCP (OAuth 2.1 DCR + PKCE S256)

Point Claude, ChatGPT, Cursor, Antigravity, or any MCP client to **`https://parrotrank.com/mcp`** (or `http://localhost:4000/mcp` self-hosted). Includes RFC 9728 discovery + 8 scoped tools (`read`, `write`, `mcp`).

```bash
claude mcp add --transport http parrotrank https://parrotrank.com/mcp
```

<details>
<summary><strong>View all 8 MCP tools &amp; required scopes</strong></summary>

| Tool | Scope | Purpose |
|---|---|---|
| `list_projects` | `mcp read` | List accessible projects with domain, slug, and hosted `/llms.txt` URL |
| `get_visibility_report` | `mcp read` | Get Share-of-Voice metrics, citation rate, per-engine breakdown &amp; competitor mentions |
| `get_offsite_citation_gaps` | `mcp read` | Query Reddit, GitHub, X, LinkedIn, G2 &amp; YouTube threads citing competitors |
| `manage_brand_memory` | `mcp read` / `write` | Read or store persistent voice, positioning, proof points, and do-not-say rules |
| `review_action_queue` | `mcp read` / `write` | List pending drafts or reject an item (approval for PRs requires human review in `/app`) |
| `run_visibility_check` | `mcp write` | Enqueue a live multi-LLM visibility sweep (15-min cooldown &amp; spend guard) |
| `run_technical_aeo_audit` | `mcp write` | Run live 6-point technical AEO audit with unified diff patches |
| `generate_comparison_page` | `mcp write` | Queue an MDX comparison/alternative draft into the Human-in-the-Loop Approval Queue |

</details>

### 2. npm CLI + `SKILL.md` (Zero raw API keys in LLM prompt context)

```bash
npm install -g parrotrank
parrotrank auth login
parrotrank projects list --json
parrotrank visibility summary --project <slug-or-id> --days 30 --json
parrotrank citations gaps --project <slug-or-id> --min-score 65 --json
parrotrank audit run --project <slug-or-id> --json
```

Tokens stay in `~/.config/parrotrank/credentials.json` (`chmod 600`). Agent skill instructions live in [`skills/parrotrank/SKILL.md`](./skills/parrotrank/SKILL.md).

### 3. n8n Community Node

Install `n8n-nodes-parrotrank` from [`packages/n8n-node`](./packages/n8n-node) and import the ready-to-run weekly AEO Autopilot template from [`packages/n8n-node/templates/autopilot-aeo-workflow.json`](./packages/n8n-node/templates/autopilot-aeo-workflow.json).

---

## 5 Free No-Signup AEO Tools

Try the live web tools at [`parrotrank.com/tools`](https://parrotrank.com/tools):

- [`/tools/llms-txt-generator`](https://parrotrank.com/tools/llms-txt-generator) — Generate a structured `/llms.txt` from any live domain
- [`/tools/ai-crawler-checker`](https://parrotrank.com/tools/ai-crawler-checker) — Inspect `robots.txt` for `GPTBot`, `OAI-SearchBot`, `PerplexityBot` &amp; `ClaudeBot`
- [`/tools/json-ld-aeo-validator`](https://parrotrank.com/tools/json-ld-aeo-validator) — Validate SSR JSON-LD entity &amp; `FAQPage` readiness
- [`/tools/chatgpt-citation-checker`](https://parrotrank.com/tools/chatgpt-citation-checker) — Instant 0–100 6-point AEO readiness score
- [`/tools/comparison-page-outline`](https://parrotrank.com/tools/comparison-page-outline) — Generate answer-first Brand vs. Competitor MDX outlines

---

## Monorepo Architecture

| Package | Description |
|---|---|
| [`apps/web`](./apps/web) | Next.js 16.5 App Router dashboard, Dual-Mode Landing + Instant Scan, 5 Free AEO Tools, 15 AI Agent Integration Guides, Docs + `/llms.txt`, Polar.sh Checkout |
| [`apps/api`](./apps/api) | Hono REST API v1, Better Auth (Google/GitHub OAuth + Organizations), OAuth 2.1 DCR + PKCE, Remote MCP (`/mcp`), Hosted `/llms.txt` &amp; Bot Ingest, Polar Webhooks |
| [`apps/worker`](./apps/worker) | `pg-boss` PostgreSQL-native durable worker &amp; daily visibility scheduler |
| [`packages/db`](./packages/db) | Drizzle ORM schema (25 Postgres tables), migrations &amp; AES-256-GCM BYOK vault |
| [`packages/core`](./packages/core) | Grounded AI/SERP adapters, Technical AEO Auditor, Comparison Page Generator, GitHub App RS256 client, SSRF-hardened `safePublicFetch` |
| [`packages/edge`](./packages/edge) | `@parrotrank/edge` Next.js Middleware &amp; Cloudflare Worker (0ms latency `/llms.txt` + AI bot logger) |
| [`packages/cli`](./packages/cli) | `parrotrank` npm CLI with browser OAuth login &amp; `chmod 600` token store |
| [`packages/n8n-node`](./packages/n8n-node) | `n8n-nodes-parrotrank` community node + workflow template |

## Local Development

```bash
pnpm install
cp .env.example .env
# Start PostgreSQL 16+ and run migrations:
pnpm db:migrate
# Build, typecheck, and run unit tests (always build before typecheck/test):
pnpm turbo run build --ui=stream
pnpm turbo run typecheck test --ui=stream
# Run all services in watch mode:
pnpm dev
```

## Contributing, Security &amp; Licensing

- Contributions are welcome — see [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md).
- To report a security issue, follow [`SECURITY.md`](./SECURITY.md) or email `support@parrotrank.com`.
- Self-hosted open-source edition is licensed under [**AGPLv3**](./LICENSE). Managed Cloud subscriptions &amp; commercial/enterprise options are detailed in [`COMMERCIAL.md`](./COMMERCIAL.md) and [`parrotrank.com/pricing`](https://parrotrank.com/pricing).
