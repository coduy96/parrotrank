export const DEFAULT_API_BASE_URL = "https://parrotrank.com";

export const AI_BOT_SIGNATURES = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "ClaudeBot",
  "Claude-Web",
  "Google-Extended",
  "Applebot-Extended",
] as const;

export interface ParrotRankEdgeConfig {
  projectSlug: string;
  ingestToken: string;
  apiBaseUrl?: string;
  proxyLlmsTxt?: boolean;
  trackAiBots?: boolean;
  fetchImpl?: typeof fetch;
}

export interface WaitUntilContext {
  waitUntil?: (promise: Promise<unknown>) => void;
}

/**
 * Strips CR/LF and control characters from User-Agent headers and caps length at 256 chars.
 */
export function sanitizeUserAgent(raw: string): string {
  return raw
    .replace(/[\r\n\u0000-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, 256);
}

function createTimeoutSignal(ms: number): AbortSignal | undefined {
  if (
    typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
  ) {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

export function detectAiCrawler(userAgent: string): string | null {
  const lower = userAgent.toLowerCase();
  for (const bot of AI_BOT_SIGNATURES) {
    if (lower.includes(bot.toLowerCase())) {
      return bot;
    }
  }
  return null;
}

function sendBotBeacon(
  config: ParrotRankEdgeConfig,
  pathname: string,
  botName: string,
  userAgent: string,
  statusCode = 200
): Promise<void> {
  const apiBase = (config.apiBaseUrl ?? DEFAULT_API_BASE_URL).replace(
    /\/+$/,
    ""
  );
  const fetcher = config.fetchImpl ?? fetch;
  return fetcher(`${apiBase}/ingest/bot`, {
    method: "POST",
    signal: createTimeoutSignal(5_000),
    headers: {
      "Content-Type": "application/json",
      "X-ParrotRank-Token": config.ingestToken,
    },
    body: JSON.stringify({
      projectSlug: config.projectSlug,
      eventType: "bot_crawl",
      botOrSource: botName,
      path: pathname,
      statusCode,
      userAgent: sanitizeUserAgent(userAgent),
    }),
  })
    .then(() => undefined)
    .catch(() => undefined);
}

/**
 * Core Fetch API handler shared by Next.js Middleware / proxy.ts and Cloudflare Workers.
 * Returns a Response when intercepting /llms.txt or /llms-full.txt, or null to continue normally.
 */
export async function handleParrotRankEdgeRequest(
  request: Request,
  config: ParrotRankEdgeConfig,
  ctx?: WaitUntilContext
): Promise<Response | null> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const userAgent = sanitizeUserAgent(request.headers.get("user-agent") ?? "");
  const proxyLlms = config.proxyLlmsTxt ?? true;
  const trackBots = config.trackAiBots ?? true;
  const apiBase = (config.apiBaseUrl ?? DEFAULT_API_BASE_URL).replace(
    /\/+$/,
    ""
  );
  const fetcher = config.fetchImpl ?? fetch;

  if (proxyLlms && (pathname === "/llms.txt" || pathname === "/llms-full.txt")) {
    try {
      const upstream = await fetcher(
        `${apiBase}/h/${encodeURIComponent(config.projectSlug)}${pathname}`,
        {
          signal: createTimeoutSignal(5_000),
          headers: {
            "User-Agent": userAgent,
          },
        }
      );
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
          "X-Powered-By": "ParrotRank-Edge",
        },
      });
    } catch {
      // Fail open to origin/next handler on upstream timeout or network error
      return null;
    }
  }

  if (trackBots) {
    const bot = detectAiCrawler(userAgent);
    if (bot) {
      const beacon = sendBotBeacon(config, pathname, bot, userAgent, 200);
      if (ctx?.waitUntil) {
        ctx.waitUntil(beacon);
      } else {
        void beacon;
      }
    }
  }

  return null;
}

/**
 * Drop-in Next.js Middleware / proxy.ts wrapper.
 * Example:
 *   export const middleware = createParrotRankNextMiddleware({ projectSlug, ingestToken });
 */
export function createParrotRankNextMiddleware(
  config: ParrotRankEdgeConfig,
  nextHandler?: (request: Request, event?: WaitUntilContext) => Promise<Response> | Response
) {
  return async function parrotRankMiddleware(
    request: Request,
    event?: WaitUntilContext
  ): Promise<Response | undefined> {
    const intercepted = await handleParrotRankEdgeRequest(request, config, event);
    if (intercepted) return intercepted;
    if (nextHandler) return nextHandler(request, event);
    return undefined;
  };
}

/**
 * Drop-in Cloudflare Worker wrapper.
 */
export function withParrotRankCloudflareWorker<Env = unknown>(
  config: ParrotRankEdgeConfig,
  originFetch: (
    request: Request,
    env: Env,
    ctx: WaitUntilContext
  ) => Promise<Response> | Response
) {
  return {
    async fetch(
      request: Request,
      env: Env,
      ctx: WaitUntilContext
    ): Promise<Response> {
      const intercepted = await handleParrotRankEdgeRequest(request, config, ctx);
      if (intercepted) return intercepted;
      return originFetch(request, env, ctx);
    },
  };
}
