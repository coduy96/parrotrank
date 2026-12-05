# ParrotRank 2.0 — 4-Wave Go-to-Market Launch Kit (Postiz Playbook)

This launch kit operationalizes the 4-wave distribution engine designed for sustainable MRR growth, low-CAC developer adoption, and high-retention Cloud conversion.

---

## Wave 1: Open-Source & Self-Hosted Community Launch

### Target Channels
- `r/selfhosted` (Reddit) & `selfhosted@lemmy.world`
- Hacker News (`Show HN`)
- Self-host marketplaces: submit [`docker/templates/coolify.yaml`](../docker/templates/coolify.yaml), [`docker/templates/elestio.json`](../docker/templates/elestio.json), and [`docker/templates/railway.json`](../docker/templates/railway.json)

### Draft Post (`r/selfhosted` / Lemmy)
**Title:** `I built ParrotRank — an open-source (AGPLv3), 2-container AI Search Visibility (AEO) & /llms.txt analytics engine with MCP + CLI`

**Body:**
> Hey r/selfhosted,
>
> Over the last few months we noticed more of our signups were coming from ChatGPT and Perplexity recommendations rather than classic Google blue links — but every AI search visibility tool was closed-source SaaS starting at \$100–\$500/mo with no way to self-host or let coding agents act on the findings.
>
> So I built **ParrotRank** (AGPLv3):
> - **2 Docker containers total** (`parrotrank` all-in-one + `postgres:16-alpine` — background queues run natively on Postgres via `pg-boss`, zero Redis/RabbitMQ/Temporal).
> - **Bring Your Own Keys (BYOK)** encrypted at rest with AES-256-GCM (OpenAI `web_search`, Perplexity Sonar, Anthropic `web_search`, DataForSEO/Serper).
> - **Daily Multi-LLM Citation & Share-of-Voice Tracking** + **Off-Site Citation Radar** (surfaces exact Reddit/GitHub/X threads LLMs cite instead of your domain).
> - **Hosted Dynamic `/llms.txt` & Live AI Bot Analytics** (`GPTBot`, `OAI-SearchBot`, `PerplexityBot`, `ClaudeBot`) via zero-latency `@parrotrank/edge` middleware.
> - **Agent-First Execution**: Remote Streamable HTTP MCP (`/mcp`, OAuth 2.1 DCR + PKCE), npm CLI (`parrotrank`), and an n8n community node — all routed through a **Human-in-the-Loop Approval Queue → GitHub Auto-PR**.
>
> **Try it locally in 60 seconds:**
> ```bash
> git clone https://github.com/coduy96/parrotrank && cd parrotrank
> cp .env.example .env
> # Set BETTER_AUTH_SECRET, ENCRYPTION_KEY, and at least 1 OAuth provider (Google/GitHub)
> docker compose --env-file .env -f docker/docker-compose.yml up -d
> ```
>
> Would love feedback on the Docker footprint, Coolify template, and which AI crawler metrics you'd want tracked next!

### Draft Post (`Hacker News` — Show HN)
**Title:** `Show HN: ParrotRank – Open-source (AGPLv3), agent-first AI search visibility & /llms.txt engine`

**Body:**
> Hi HN,
>
> We built ParrotRank (`https://parrotrank.com`, AGPLv3) because AI search tools like ChatGPT, Perplexity, Claude, and Google AI Overviews increasingly decide which SaaS products get discovered — yet most AEO/GEO tools are closed-source dashboards starting at \$100–\$500/mo with no way to self-host or wire coding agents into the remediation loop.
>
> Architecture & design choices:
> - **2-container self-host (`parrotrank` + `postgres:16-alpine`)**: Background daily sweeps and comparison drafts run natively on PostgreSQL via `pg-boss` (zero Redis, RabbitMQ, or Temporal).
> - **Grounded 4-engine checks**: OpenAI `web_search`, Perplexity Sonar, Anthropic `web_search`, and Google AI Overviews (DataForSEO / Serper / Firecrawl).
> - **Off-Site Citation Radar**: Surfaces exact Reddit, GitHub, X, LinkedIn, and G2 threads LLMs cite instead of your domain, scored by opportunity.
> - **Hosted dynamic `/llms.txt` + `@parrotrank/edge`**: 0ms-TTFB Next.js middleware / Cloudflare Worker that proxies `/llms.txt` and logs `GPTBot`, `OAI-SearchBot`, `PerplexityBot`, and `ClaudeBot` crawls asynchronously.
> - **Triple agent interface with a strict human gate**: Remote Streamable HTTP MCP (`https://parrotrank.com/mcp` with OAuth 2.1 DCR + PKCE S256), `parrotrank` CLI (`chmod 600` OAuth token store so raw keys never enter prompt context), and `n8n-nodes-parrotrank`. Any generated comparison MDX PR stops in an Approval Queue in `/app` and cannot be approved/merged by an agent.
>
> Live no-signup technical AEO checker: `https://parrotrank.com`
> Source & Docker Compose: `https://github.com/coduy96/parrotrank`
>
> Happy to answer questions on Postgres-only `pg-boss` queueing, SSRF-hardened auditing, or OAuth 2.1 DCR for Remote MCP!

---

## Wave 2: AI Agent Ecosystem & n8n Distribution

### Directory Submissions
1. **ClawHub (OpenClaw)**: Submit [`launch/clawhub.json`](./clawhub.json) + [`skills/parrotrank/SKILL.md`](../skills/parrotrank/SKILL.md).
2. **MCP Official Registry / Claude Connectors / ChatGPT Apps**: Submit [`launch/mcp-directory.json`](./mcp-directory.json) pointing to `https://parrotrank.com/mcp`.
3. **npm Registry**:
   - `pnpm --filter parrotrank publish --access public`
   - `pnpm --filter @parrotrank/edge publish --access public`
   - `pnpm --filter n8n-nodes-parrotrank publish --access public`

### Cold Outreach Template — n8n / AI Automation YouTubers & Skool Founders
**Subject:** `Free AEO autopilot n8n template for your [Channel/Community] (+ 30% recurring affiliate)`

> Hey [First Name],
>
> Loved your recent walkthrough on [Specific Workflow Video].
>
> I just open-sourced **ParrotRank** (AGPLv3) with an official **n8n community node (`n8n-nodes-parrotrank`)** and a ready-to-import weekly AI Search Autopilot template: every Monday it scans how ChatGPT & Perplexity cite a client's brand, pulls the top Reddit/GitHub citation gaps, drafts a comparison page, and drops a GitHub PR into an approval queue.
>
> Happy to set you up with a free Agency Cloud account (20 client domains) + a **30% lifetime recurring affiliate link** via Polar if you want to test the template with your audience. Want me to send over the JSON workflow file?
>
> — [Your Name]

### X Launch Post & Thread Blueprint (Outcome-First)
- **Single Launch Post (Copy-Paste Ready):**
  > Today I'm open-sourcing **ParrotRank** (AGPLv3) — an agent-first AI Search Visibility (AEO) & `/llms.txt` growth engine.
  >
  > Track daily citations across ChatGPT, Perplexity, Claude & Google AI Overviews, uncover the exact Reddit/GitHub threads LLMs cite instead of you, and let Claude Code / OpenClaw / n8n queue comparison PRs safely behind a Human Approval Gate.
  >
  > - Live free audit (no signup): https://parrotrank.com
  > - Connect Remote MCP: `https://parrotrank.com/mcp`
  > - Self-host in 2 Docker containers: https://github.com/coduy96/parrotrank
  > - Cloud trial (20% off w/ `LAUNCH20`): https://parrotrank.com/pricing

- **X Long-Form Article #1 Blueprint:**
  - **Hook:** "I gave Claude Code + OpenClaw full control over our AI Search visibility — without giving it a single raw API key or auto-merge permission. Here's the exact 4-step loop."
  - **Structure:**
    1. Show a real `20/100 → 100/100` Instant Free Scan screenshot.
    2. Explain the Off-Site Citation Radar (`parrotrank citations gaps --project <slug> --min-score 70 --json` — why Reddit/GitHub threads beat generic blog posts).
    3. Show `parrotrank auth login` (OAuth 2.1 + `chmod 600`) + Approval Queue → GitHub PR diff.
    4. End with link to the 5 Free AEO Tools (`/tools`) and `LAUNCH20` (-20%) on `/pricing`.

---

## Wave 3: Organic SaaS Storytelling & Free Tool SEO Funnel

### `r/SaaS` / `r/Entrepreneur` Multi-Tool Workflow Post
- **Angle:** Share the full **4-tool stack** you use to measure & grow AI search traffic (never pitch 1 tool in isolation):
  1. Instant Technical AEO audit + `/llms.txt` (`parrotrank.com/tools`)
  2. DataFast for revenue attribution from `chatgpt.com` & `perplexity.ai` referrals
  3. Brand vs. Competitor comparison pages (`/vs/*`) with `FAQPage` JSON-LD
  4. Daily automated visibility sweeps & Reddit citation radar

### Programmatic SEO & AEO Assets Already Shipped
- **Homepage Instant Free Scan (`/`)**: Zero-signup 24h-cached audit funneling into 7-day trial + `LAUNCH20`.
- **5 SSG Free Tools (`/tools/*`)**: `/llms-txt-generator`, `/ai-crawler-checker`, `/json-ld-aeo-validator`, `/chatgpt-citation-checker`, `/comparison-page-outline`.
- **Comparison Pages (`/vs/*`)**: `/vs/rankspot`, `/vs/peec-ai`, `/vs/profound`, `/vs/otterly-ai` (indexed in `/sitemap.xml` + `/llms.txt`).

---

## Wave 4: Cloud Billing, Attribution & Retention Operations

### Polar.sh Production Checklist
1. Create 3 recurring subscription products (Monthly & Yearly -25%):
   - Starter (\$39/mo · \$29/mo annual, 7-day trial)
   - Growth (\$99/mo · \$79/mo annual, 7-day trial)
   - Agency (\$249/mo · \$199/mo annual, 7-day trial)
2. Create 2 one-time Burst Credit products:
   - `burst-25` (\$25 → +25 credits)
   - `burst-75` (\$75 → +90 credits)
3. Create 2 Discount codes in Polar:
   - `LAUNCH20` — 20% off first billing cycle (auto-applied on `/pricing`)
   - `SAVE50X3` — 50% off × 3 months (triggered by `/v1/billing/save-offer` inside `/app/settings`)
4. Register Webhook endpoint: `https://parrotrank.com/webhooks/polar` subscribing to `customer.state_changed` and `order.paid`, and copy `POLAR_WEBHOOK_SECRET` into `.env`.
5. Set `NEXT_PUBLIC_DATAFAST_WEBSITE_ID` in `apps/web` to attribute signups & Polar checkouts back to traffic source (Reddit, X, Free Tools, ChatGPT referrals).
6. Review `/v1/billing/cohort-metrics` weekly to compare retention across ICP segments (`indie_founder`, `saas_growth`, `seo_agency`, `ai_agent_builder`).
