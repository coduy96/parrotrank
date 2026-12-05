# @parrotrank/edge

Zero-latency Edge middleware for **ParrotRank** — proxy your hosted dynamic `/llms.txt` & `/llms-full.txt` and asynchronously track AI crawler traffic (`GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Claude-Web`, `Google-Extended`, `Applebot-Extended`) in Next.js or Cloudflare Workers.

- Website: https://parrotrank.com
- Documentation: https://parrotrank.com/docs/edge
- Source Code: https://github.com/coduy96/parrotrank

## Install

```bash
npm install @parrotrank/edge
```

## Next.js Middleware (`middleware.ts` / `proxy.ts`)

```ts
import { createParrotRankNextMiddleware } from "@parrotrank/edge";

export const middleware = createParrotRankNextMiddleware({
  projectSlug: "your-project-slug",
  ingestToken: process.env.PARROTRANK_EDGE_TOKEN!,
  // Optional for self-hosted deployments (defaults to https://parrotrank.com):
  // apiBaseUrl: "https://your-self-hosted-parrotrank.example.com",
});
```

## Cloudflare Worker

```ts
import { withParrotRankCloudflareWorker } from "@parrotrank/edge";

export default withParrotRankCloudflareWorker(
  {
    projectSlug: "your-project-slug",
    ingestToken: "pr_edge_...",
  },
  (request) => fetch(request)
);
```

## Features

- **Fail-open `/llms.txt` & `/llms-full.txt` proxy** with `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` and 5s upstream timeout.
- **0ms added latency for AI bot logging** using `ctx.waitUntil(...)` non-blocking beacons to `/ingest/bot`.
- **Sanitized User-Agent parsing** with zero external runtime dependencies.
