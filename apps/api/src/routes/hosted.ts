import crypto from "node:crypto";
import { Hono } from "hono";
import { detectAiBot, ingestBotEventSchema } from "@parrotrank/core";
import { botEvents, eq, getDb, projects } from "@parrotrank/db";
import { getClientIp } from "../middleware/security.js";

const BOT_DEDUPE_MAX_ENTRIES = 10_000;
const BOT_DEDUPE_WINDOW_MS = 15 * 60 * 1000;

function computeWeakEtag(body: string): string {
  const hash = crypto.createHash("sha256").update(body, "utf8").digest("hex").slice(0, 16);
  return `W/"${hash}"`;
}

function matchesIfNoneMatch(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const trimmed = ifNoneMatch.trim();
  if (trimmed === "*") return true;
  const normalizedTarget = etag.replace(/^W\//, "");
  return trimmed
    .split(",")
    .map((part) => part.trim().replace(/^W\//, ""))
    .includes(normalizedTarget);
}

/**
 * Constant-time token comparison using fixed-length SHA-256 digests so neither
 * character prefix nor token length can leak via timing side-channels.
 */
export function timingSafeTokenEqual(
  provided: string | undefined | null,
  expected: string | undefined | null
): boolean {
  if (!provided || !expected) return false;
  const providedDigest = crypto.createHash("sha256").update(provided, "utf8").digest();
  const expectedDigest = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function extractHttpHostname(headerValue: string | undefined | null): string | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed || trimmed === "null") return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
}

/**
 * Verifies that an incoming request's `Origin` (or `Referer` when `Origin` is absent)
 * has a hostname matching `projectDomain` or a subdomain thereof.
 */
export function isOriginAllowedForProjectDomain(
  originHeader: string | undefined | null,
  refererHeader: string | undefined | null,
  projectDomain: string
): boolean {
  const normalizedProject = projectDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
  if (!normalizedProject) return false;

  // If Origin is present, enforce it strictly (never fall back to Referer when Origin is mismatched/null)
  const rawSource =
    originHeader !== undefined && originHeader !== null && originHeader.trim() !== ""
      ? originHeader
      : refererHeader;

  const requestHost = extractHttpHostname(rawSource);
  if (!requestHost) return false;

  const apexDomain = normalizedProject.startsWith("www.")
    ? normalizedProject.slice(4)
    : normalizedProject;

  return (
    requestHost === normalizedProject ||
    requestHost.endsWith(`.${normalizedProject}`) ||
    requestHost === apexDomain ||
    requestHost.endsWith(`.${apexDomain}`)
  );
}

/**
 * Bounded in-memory deduplicator to prevent spoofed AI bot User-Agent floods from
 * filling PostgreSQL `bot_events`.
 */
export class BotEventDeduplicator {
  private readonly entries = new Map<string, number>();

  constructor(
    private readonly maxEntries = BOT_DEDUPE_MAX_ENTRIES,
    private readonly windowMs = BOT_DEDUPE_WINDOW_MS
  ) {}

  shouldRecord(key: string, now = Date.now()): boolean {
    const previous = this.entries.get(key);
    if (previous !== undefined && now - previous < this.windowMs) {
      return false;
    }

    if (this.entries.size >= this.maxEntries) {
      for (const [k, ts] of this.entries.entries()) {
        if (now - ts >= this.windowMs) {
          this.entries.delete(k);
        }
      }
      if (this.entries.size >= this.maxEntries) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey !== undefined) {
          this.entries.delete(oldestKey);
        }
      }
    }

    this.entries.set(key, now);
    return true;
  }

  get size(): number {
    return this.entries.size;
  }
}

export interface HostedRouteDeps {
  getDbFn?: typeof getDb;
  deduplicator?: BotEventDeduplicator;
}

export function createHostedRoutes(deps: HostedRouteDeps = {}) {
  const getDbFn = deps.getDbFn ?? getDb;
  const botDeduplicator = deps.deduplicator ?? new BotEventDeduplicator();
  const routes = new Hono();

  routes.get("/h/:slug/llms.txt", async (c) => {
    const slug = c.req.param("slug");
    const db = getDbFn();
    const [project] = await db
      .select({
        id: projects.id,
        brandName: projects.brandName,
        domain: projects.domain,
        llmsTxtContent: projects.llmsTxtContent,
      })
      .from(projects)
      .where(eq(projects.slug, slug))
      .limit(1);

    if (!project) {
      c.header("X-Content-Type-Options", "nosniff");
      return c.text("# Not Found\n", 404);
    }

    const ua = c.req.header("user-agent") ?? "";
    const detectedBot = detectAiBot(ua);
    if (detectedBot) {
      const clientIp = getClientIp(c);
      const dedupeKey = `${project.id}:${clientIp}:${detectedBot}`;
      if (botDeduplicator.shouldRecord(dedupeKey)) {
        db.insert(botEvents)
          .values({
            projectId: project.id,
            eventType: "bot_crawl",
            botOrSource: detectedBot,
            path: "/llms.txt",
            statusCode: 200,
            userAgentHash: crypto
              .createHash("sha256")
              .update(ua)
              .digest("hex")
              .slice(0, 16),
          })
          .catch(() => {});
      }
    }

    const body =
      project.llmsTxtContent ??
      `# ${project.brandName}\n\n> AI summary for https://${project.domain}\n`;
    const etag = computeWeakEtag(body);

    c.header("X-Content-Type-Options", "nosniff");
    c.header(
      "Cache-Control",
      "public, s-maxage=3600, stale-while-revalidate=86400"
    );
    c.header("ETag", etag);
    if (matchesIfNoneMatch(c.req.header("if-none-match"), etag)) {
      return c.body(null, 304);
    }
    c.header("Content-Type", "text/plain; charset=utf-8");
    return c.body(body);
  });

  routes.get("/h/:slug/llms-full.txt", async (c) => {
    const slug = c.req.param("slug");
    const db = getDbFn();
    const [project] = await db
      .select({
        brandName: projects.brandName,
        domain: projects.domain,
        llmsFullTxtContent: projects.llmsFullTxtContent,
        llmsTxtContent: projects.llmsTxtContent,
      })
      .from(projects)
      .where(eq(projects.slug, slug))
      .limit(1);

    if (!project) {
      c.header("X-Content-Type-Options", "nosniff");
      return c.text("# Not Found\n", 404);
    }

    const body =
      project.llmsFullTxtContent ??
      project.llmsTxtContent ??
      `# ${project.brandName}\n\n> Full AI documentation for https://${project.domain}\n`;
    const etag = computeWeakEtag(body);

    c.header("X-Content-Type-Options", "nosniff");
    c.header(
      "Cache-Control",
      "public, s-maxage=3600, stale-while-revalidate=86400"
    );
    c.header("ETag", etag);
    if (matchesIfNoneMatch(c.req.header("if-none-match"), etag)) {
      return c.body(null, 304);
    }
    c.header("Content-Type", "text/plain; charset=utf-8");
    return c.body(body);
  });

  routes.post("/ingest/bot", async (c) => {
    const token = c.req.header("x-parrotrank-token");
    const body = await c.req.json().catch(() => null);
    const parsed = ingestBotEventSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }

    const db = getDbFn();
    const [project] = await db
      .select({
        id: projects.id,
        domain: projects.domain,
        edgeIngestToken: projects.edgeIngestToken,
      })
      .from(projects)
      .where(eq(projects.slug, parsed.data.projectSlug))
      .limit(1);

    if (!project) return c.json({ error: "Unknown project" }, 404);

    const hasValidToken = timingSafeTokenEqual(token, project.edgeIngestToken);

    // Bot crawl beacons strictly require valid timing-safe ingest token
    if (parsed.data.eventType === "bot_crawl") {
      if (!hasValidToken) {
        return c.json({ error: "Invalid ingest token" }, 401);
      }
    } else if (!hasValidToken) {
      // Unauthenticated browser ai_referral beacons must originate from project.domain (or subdomain)
      const allowedOrigin = isOriginAllowedForProjectDomain(
        c.req.header("origin"),
        c.req.header("referer"),
        project.domain
      );
      if (!allowedOrigin) {
        return c.json(
          {
            error:
              "Origin or Referer hostname must match the registered project domain.",
          },
          403
        );
      }
    }

    const uaHash = parsed.data.userAgent
      ? crypto
          .createHash("sha256")
          .update(parsed.data.userAgent)
          .digest("hex")
          .slice(0, 16)
      : null;

    await db.insert(botEvents).values({
      projectId: project.id,
      eventType: parsed.data.eventType,
      botOrSource: parsed.data.botOrSource,
      path: parsed.data.path,
      statusCode: parsed.data.statusCode,
      userAgentHash: uaHash,
    });

    return c.json({ ok: true }, 202);
  });

  routes.get("/p.js", (c) => {
    const apiUrl = (
      process.env.BETTER_AUTH_URL ?? "http://localhost:4000"
    ).replace(/\/+$/, "");
    const ingestEndpointJson = JSON.stringify(`${apiUrl}/ingest/bot`);
    const script = `(function(){try{var s=document.currentScript;if(!s)return;var slug=s.getAttribute("data-project");if(!slug)return;var ref=(document.referrer||"").toLowerCase();var utm=new URLSearchParams(location.search).get("utm_source")||"";var sources=["chatgpt.com","perplexity.ai","claude.ai","gemini.google.com","copilot.microsoft.com"];var hit=sources.find(function(d){return ref.indexOf(d)!==-1||utm.toLowerCase().indexOf(d.split(".")[0])!==-1;});if(!hit)return;navigator.sendBeacon(${ingestEndpointJson},new Blob([JSON.stringify({projectSlug:slug,eventType:"ai_referral",botOrSource:hit,path:location.pathname})],{type:"application/json"}));}catch(e){}})();`;
    const etag = computeWeakEtag(script);
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
    c.header("ETag", etag);
    if (matchesIfNoneMatch(c.req.header("if-none-match"), etag)) {
      return c.body(null, 304);
    }
    c.header("Content-Type", "application/javascript; charset=utf-8");
    return c.body(script);
  });

  return routes;
}

export const hostedRoutes = createHostedRoutes();
