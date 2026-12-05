---
description: ParrotRank 2.0 monorepo architecture, locked product decisions, brand design tokens, and engineering guardrails.
---

# ParrotRank 2.0 — Project Context & Agent Instructions

## 1. Product Vision & Locked Decisions
- **What ParrotRank is**: Open-source (**AGPLv3**), agent-first **AI Search Visibility (AEO/GEO) & SEO Growth Engine**.
- **Dual-Mode Architecture** (`PARROTRANK_MODE=self_hosted | cloud`):
  - `self_hosted`: Open-source AGPLv3, 2-container Docker (`parrotrank` + `postgres:16-alpine`), Bring Your Own Keys (BYOK encrypted with AES-256-GCM), zero paywalls.
  - `cloud`: Managed SaaS billed via **Polar.sh** (MoR): Starter (\$39/mo · \$29/mo annual), Growth (\$99/mo · \$79/mo annual), Agency (\$249/mo · \$199/mo annual), 7-day CC trial, auto-coupon `LAUNCH20` (-20% once), Burst Credit Packs (\$25 = 25 credits, \$75 = 90 credits), ParrotRank-as-a-Service (\$499+/mo), and 50% × 3 months Cancellation Save Flow.
- **v1 Core Retention Loop (4 Modules)**:
  1. Daily Multi-LLM Visibility Monitor + Share-of-Voice history (OpenAI `web_search`, Perplexity Sonar, Anthropic `web_search`, DataForSEO/Serper Google AI Overviews).
  2. Off-Site Citation Radar (Reddit, GitHub, X, LinkedIn, G2 gap scoring).
  3. Technical AEO Audit (6 checks, 0–100 score) + Hosted Dynamic `/llms.txt` & AI Bot Analytics (`@parrotrank/edge` + `/p.js`).
  4. Brand Memory + Comparison Page Generator via **Human-in-the-Loop Approval Queue → GitHub App Auto-PR** (never auto-merges or auto-publishes without human approval).
- **Triple Agentic Interface**:
  1. Remote Streamable HTTP MCP (`/mcp`, 8 tools, OAuth 2.1 DCR + PKCE S256, RFC 9728 discovery).
  2. npm CLI `parrotrank` (`auth login` OAuth, `chmod 600` credential store, zero raw API keys in LLM prompt context) + `skills/parrotrank/SKILL.md`.
  3. `n8n-nodes-parrotrank` community node + `packages/n8n-node/templates/autopilot-aeo-workflow.json`.
- **Passwordless Browser Auth (Google & GitHub OAuth Only)**:
  - Email & password sign-up/sign-in is disabled (`emailAndPassword.enabled = false` in `apps/api/src/auth/index.ts`).
  - Browser sessions authenticate exclusively via **Google** (`prompt: "select_account"`) and **GitHub** OAuth (`GOOGLE_CLIENT_*`, `GITHUB_CLIENT_*`), with encrypted provider tokens (`encryptOAuthTokens: true`), 5-minute signed `session.cookieCache`, verified-email account linking (`requireLocalEmailVerified: true`), `onAPIError.errorURL` → `/auth`, and public boolean provider discovery at `GET /v1/public/auth-providers`.

## 2. Monorepo Map (`Turborepo + pnpm@12`)
- `apps/web` — Next.js 16.5.0 App Router (Turbopack): Dual-Mode Agentic ↔ Classic Homepage (`LandingExperience` with Postiz-style `I need agentic AEO` / `I need classic AEO` toggle, mode-swapped personas, Agentic Bento showcase + ecosystem compatibility strip, Instant Free Scan, interactive 4-Module `ProductShowcase`, `AgentWorkflowTabs`, & `CloudPricingGrid` synced to ICP cohort) (`/`), `AI Agents` header dropdown (12 featured + hub link) + `/agents` directory hub + 15 SSG Agent Integration pages (`/agents/{claude,claude-code,chatgpt,manus,perplexity,cursor,antigravity,vscode,cline,gemini,openclaw,hermes,codex,n8n,github-actions}`), Server-rendered Pricing + Polar Embed (`/pricing`), 5 SSG Free AEO Tools (`/tools/*`), SSG Docs Hub + `/docs/llms.txt` (`/docs`, `/docs/*`), 4 Comparison Pages (`/vs/*` including `otterly-ai`), dynamic 1200×630 OG/Twitter images + PWA `manifest.ts`, Root AEO Dogfooding (`/llms.txt`, `/llms-full.txt`, `/robots.txt`, `/sitemap.xml`), Dashboard with Classic/Agentic Setup Switcher (`/app`), OAuth Consent (`/oauth/consent`).
- `apps/api` — Hono 4.13 REST API v1, Better Auth 1.7.29 (Postgres + Organizations), OAuth 2.1 DCR + PKCE, Remote MCP (`/mcp`), Hosted `/h/:slug/llms.txt` + `/ingest/bot` + `/p.js`, Polar Standard Webhooks (`/webhooks/polar`), Rate Limiter + Security Headers + Boot Env Validator.
- `apps/worker` — `pg-boss` v12 PostgreSQL-native durable worker & daily visibility scheduler (zero Redis/RabbitMQ/Temporal).
- `packages/db` — Drizzle ORM 0.45 schema (25 Postgres tables, including `ai_spend_events`), migrations (`packages/db/drizzle/`), AES-256-GCM BYOK secret encryption with AAD binding.
- `packages/core` — Plan limits & browser-safe config (`@parrotrank/core/config`), runtime env validator (`env.ts`), SSRF-hardened `safePublicFetch`, 4 grounded AI/SERP adapters, Technical AEO Auditor, Comparison Page Generator, GitHub App RS256 client.
- `packages/edge` — `@parrotrank/edge` Next.js Middleware + Cloudflare Worker (0ms latency `/llms.txt` proxy + async AI bot logger) with npm `README.md`.
- `packages/cli` — `parrotrank` CLI (`auth`, `projects`, `visibility`, `citations`, `audit`, `memory`, `page`, `actions`) with npm `README.md`.
- `packages/n8n-node` — `n8n-nodes-parrotrank` action + trigger nodes + workflow template + npm `README.md`.
- `docker/` — `Dockerfile.all-in-one`, split `Dockerfile.{web,api,worker}`, `docker-compose.yml`, `docker-compose.prod.yml`, and 1-click templates (`coolify.yaml`, `railway.json`, `elestio.json`).
- `launch/` — `gtm-launch-kit.md`, `mcp-directory.json`, `clawhub.json`, `polar-production-catalog.json`, `polar-sandbox-catalog.json`.

## 3. Brand Identity & Design System (see `apps/web/BRAND.md`)
- **Aesthetic**: **Obsidian Black Mode + Parrot Logo Green Primary** (`#09090B` obsidian canvas with `#82E838` parrot-green primary CTAs `bg-primary text-primary-ink hover:bg-primary-hover`, charts, active highlights, focus rings, and subtle 1px hairline borders).
- **Typography**: `Geist` (`--font-geist-sans`) & `Geist_Mono` (`--font-geist-mono`) via `next/font/google`, Semi-bold/Bold with tight tracking (`-0.035em`) and `.text-display-gradient` (`#FFFFFF` → `#A1A1AA`) on hero/section headings.
- **Wordmark**: `Parrot` Crisp White (`#FAFAFA`), `Rank` Parrot Green (`#82E838`, `text-primary`).
- **Palette** (defined in `apps/web/src/app/globals.css` — always use these exact Tailwind tokens!):
  - `bg-canvas` (`#09090B`), `bg-recessed` (`#050507`), `bg-surface` (`#111114`), `bg-elevated` (`#18181C`), `border-border` (`#232329`), `border-border-strong` (`#32323A`)
  - `text-ink` (`#FAFAFA`), `text-ink-muted` (`#A1A1AA`), `text-ink-subtle` (`#71717A`)
  - `bg-primary` / `text-primary` (`#82E838`), `bg-primary-hover` (`#99F254`), `bg-primary-deep` (`#30C048`), `text-primary-ink` (`#09090B`)
  - Semantic status only (never decorative): `text-signal-emerald` (`#34D399`), `text-signal-amber` (`#FBBF24`), `text-signal-red` (`#F87171`).
- **Logo & Favicon Assets**: `apps/web/public/brand/logo-mark.png`, `logo-full.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`; App Router icons `apps/web/src/app/favicon.ico` (16/32/48px full-bleed transparent parrot), `icon.png` (192×192 full-bleed transparent parrot), `apple-icon.png` (180×180). Do NOT hardcode `metadata.icons` in `layout.tsx` so Next.js auto-serves all three file-based icons cleanly.

## 4. Engineering Gotchas & Build Rules
- **Build & Test Order**: Always run `pnpm turbo run build --ui=stream` **before** `pnpm turbo run typecheck test --ui=stream` (running `next build` and `next typegen && tsc --noEmit` concurrently races on `.next/types/validator.ts`). Current test suite: **151 unit tests across 8 packages**.
- **Technical Audit Firecrawl Fallback & Google AIO Hardening**: `runTechnicalAeoAudit` validates `isPublicHostname` upfront and only calls `scrapeHomepageWithFirecrawl` (`POST https://api.firecrawl.dev/v1/scrape`) when optional `firecrawlApiKey` is supplied AND the homepage fails or lacks SSR `<title>`/`<meta name="description">` and JSON-LD (`apps/api/src/routes/public-scan.ts` omits `firecrawlApiKey`; worker `executeAuditTechnicalJob` resolves `"firecrawl"` via `resolveProviderKeyWithMeta` and records `FIRECRAWL_SCRAPE_COST_MICROCENTS` (`400`) into `ai_spend_events` when `usedFirecrawl && source === "platform"`). For `google_aio`, `getAdaptersForEngine("google_aio")` checks `[googleAioDataForSeoAdapter, googleSerperAdapter, googleFirecrawlSearchAdapter]`: DataForSEO validates top-level and `tasks[0].status_code === 20000` on HTTP 200 responses (`firstTask.cost` or `400` microcents), `parseSerperPayload` extracts `answerBox.answer`/`list` and `knowledgeGraph`, and `googleFirecrawlSearchAdapter` calls `POST https://api.firecrawl.dev/v2/search` (`limit: 10`, `800` microcents / 2 base credits) so `FIRECRAWL_API_KEY` unlocks both technical audit fallback and `google_aio` visibility checks without DataForSEO/Serper keys.
- **AI Provider Model Defaults & Writer Fallback**: Probe defaults are `gpt-4o-mini` (`OPENAI_PROBE_MODEL`), `sonar` (`PERPLEXITY_PROBE_MODEL`), and `claude-haiku-5-5` (`ANTHROPIC_PROBE_MODEL`, with `thinking: { type: "disabled" }` for Claude 5.x so `web_search` doesn't exhaust `max_tokens`); comparison writer defaults are `claude-sonnet-5-5` (`ANTHROPIC_WRITER_MODEL`) and `gpt-4.1-mini` (`OPENAI_WRITER_MODEL`, dynamically using `max_completion_tokens` for `gpt-5*` / `o*` models). In `apps/worker/src/jobs.ts` and `packages/core/src/generators/comparison.ts`, comparison generation tries Anthropic first and automatically falls back to OpenAI (`fallbackLlmProvider`) before falling back to the deterministic template, logging sanitized warnings on HTTP errors and attributing spend to `providerUsed`.
- **Next.js Metadata Inheritance Gotchas**: Never set `alternates.canonical: "/"` in root `layout.tsx` (child routes without their own canonical inherit `/` as canonical); set explicit per-route canonicals on every page. Also note Next.js shallow-replaces `openGraph` and `twitter` metadata on child routes — whenever a page defines `openGraph` or `twitter`, always include `siteName`, `locale`, `images: [{ url: "/opengraph-image", width: 1200, height: 630, ... }]`, and `twitter.images: ["/twitter-image"]`.
- **Browser-Safe Core Subpath (`@parrotrank/core/config`)**: `"use client"` Next.js components MUST import `PLAN_LIMITS` / `getParrotRankMode` from `@parrotrank/core/config` rather than `@parrotrank/core` — the main barrel re-exports Node-only `safePublicFetch` (`node:dns/promises`, `node:net`, `node:https`), which breaks Turbopack client builds.
- **Next.js Standalone Mode & Container Hardening**: Guarded by `BUILD_STANDALONE=1` in `apps/web/next.config.ts` and whitelisted in `turbo.json` `globalEnv`. Dockerfiles must copy `apps/web/public` and `apps/web/.next/static` into the standalone directory. Root `.dockerignore` excludes `.env*` and `backups/` (while keeping `packages/db/drizzle/*.sql` and `meta/*.json`), and `Dockerfile.all-in-one` runs as non-root `USER node` (`uid=1000`).
- **Cloud Paywall & Spend Circuit Breakers**: New cloud workspaces default to `free` tier (`plan_tier='free'`, `status='free'`) until a verified Polar subscription/trial activates; public `/v1/public/scan` makes zero paid AI calls (`liveSampleProbe: null`). AI provider spend is metered into `ai_spend_events` and enforced against `CLOUD_DAILY_SPEND_CAP_USD` (global & per-workspace 24h circuit breakers).
- **Polar Checkout & Webhooks**:
  - `@polar-sh/checkout` requires `PolarEmbedCheckout.create(url, { theme: "dark" })` (options object, not string).
  - Polar discount IDs are UUIDs (supported in `apps/api/src/billing/polar.ts`).
  - Standard Webhooks HMAC-SHA256 verification lives in `apps/api/src/billing/polar.ts` (`@polar-sh/sdk@1.4.0` does not export `./webhooks`), signing `polar_whs_` secrets as full UTF-8 bytes (`whsec_` base64-decoded) to match `@polar-sh/sdk@1.4.0` byte-for-byte.
- **Same-Origin Reverse Proxy (Caddy) & Client IP Hygiene**:
  - When routing API paths to `:4000` and Web to `:3000`, NEVER proxy `/oauth/*` wholesale — `/oauth/consent` is a Next.js page on `:3000`. Route only `/oauth/client-info`, `/oauth/register`, `/oauth/authorize`, `/oauth/approve`, `/oauth/token`, `/oauth/revoke` to `:4000`.
  - API `getClientIp()` only trusts `CF-Connecting-IP` when `TRUST_CLOUDFLARE=1` is set. When exposed directly (no Cloudflare), Caddy `reverse_proxy` blocks MUST strip spoofable `CF-Connecting-IP` (`header_up -CF-Connecting-IP`) and forward `header_up X-Real-IP {remote_host}`. When behind Cloudflare Proxy with the origin firewall locked to Cloudflare IPs, set `TRUST_CLOUDFLARE=1` and omit `header_up -CF-Connecting-IP` so `CF-Connecting-IP` reaches the API.
- **Tailwind CSS v4**: Avoid passing `hidden` into components whose root class already includes `inline-flex` (specificity/order collision).
- **Icons**: `lucide-react@1.87.0` does not export `Github`; use `GitBranch` or `GitHubIcon` from `apps/web/src/components/auth/social-icons.tsx`.
- **Canonical Production Endpoints & CSP**: Production runs single-origin on `https://parrotrank.com` (including `/mcp`, `/p.js`, `/oauth/*`, and `/webhooks/polar`; `api.parrotrank.com` is unused) and open-source repo is `https://github.com/coduy96/parrotrank`. `apps/web/next.config.ts` CSP includes `static.cloudflareinsights.com` and `cloudflareinsights.com` for Cloudflare Web Analytics alongside DataFast (`datafa.st`) and Polar checkout.

## 5. Auto-Sync Persistent Context (Always Automatic)
- **Never wait for the user to ask**: At the end of any turn that introduces meaningful changes to architecture, locked product decisions, build/engineering gotchas, live infrastructure/deployments, DNS, billing, CI/CD, or milestones, **automatically update**:
  - `AGENTS.md` for public codebase architecture, decisions, and engineering gotchas (safe to commit to Git).
  - `.agents/rules/ops-local.md` (gitignored, local-only) for live production topology, non-secret resource IDs, operational commands, and remaining next milestones.
- **Security**: Never write raw API keys, access tokens, webhook secrets, or passwords into either file.
