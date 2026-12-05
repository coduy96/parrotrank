import crypto from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import {
  extractJsonLdTypes,
  findBlockedAiBots,
  generateComparisonPage,
  getParrotRankMode,
  inspectAuthProviders,
  publicDomainSchema,
  runTechnicalAeoAudit,
  SafeFetchError,
  safePublicFetch,
  type SafePublicFetchOptions,
  type SafePublicFetchResult,
} from "@parrotrank/core";
import {
  and,
  count,
  desc,
  eq,
  getDb,
  gt,
  gte,
  publicScans,
  sql,
} from "@parrotrank/db";
import { getClientIp } from "../middleware/security.js";

const DAILY_SCAN_LIMIT_PER_IP = 15;
const MAX_CONCURRENT_SCANS_PER_IP = 2;
const MAX_TRACKED_INFLIGHT_IPS = 10_000;

const publicScanSchema = z.object({
  domain: publicDomainSchema,
  brandName: z.string().trim().min(1).max(120).optional(),
});

const optionalPublicDomainSchema = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  publicDomainSchema.optional()
);

const jsonLdValidateSchema = z.object({
  domain: optionalPublicDomainSchema,
  htmlOrJson: z.string().trim().max(150_000).optional(),
});

const comparisonOutlineSchema = z.object({
  brandName: z.string().trim().min(1).max(120),
  brandDomain: publicDomainSchema,
  competitorName: z.string().trim().min(1).max(120),
  competitorDomain: optionalPublicDomainSchema,
  pageType: z.enum(["comparison", "alternative"]).default("comparison"),
});

function inferBrandName(domain: string): string {
  const root = domain.replace(/^www\./, "").split(".")[0] ?? domain;
  return root.charAt(0).toUpperCase() + root.slice(1);
}

export function hashClientIp(ip: string): string {
  const salt =
    process.env.IP_HASH_SALT?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim() ||
    "parrotrank";
  return crypto
    .createHmac("sha256", salt)
    .update(ip)
    .digest("hex")
    .slice(0, 32);
}

export function classifySafeFetchError(err: SafeFetchError): {
  status: 400 | 502;
  message: string;
} {
  switch (err.code) {
    case "INVALID_URL":
    case "PRIVATE_HOST":
    case "PRIVATE_IP":
    case "REDIRECT_BLOCKED":
      return {
        status: 400,
        message: "Target host must be a valid public HTTPS domain.",
      };
    case "MAX_BYTES_EXCEEDED":
      return {
        status: 502,
        message: "Target response exceeded maximum allowed size.",
      };
    case "TOO_MANY_REDIRECTS":
      return {
        status: 502,
        message: "Target domain redirected too many times.",
      };
    case "TIMEOUT":
      return {
        status: 502,
        message: "Timed out fetching target domain.",
      };
    case "DNS_ERROR":
    case "NETWORK_ERROR":
    default:
      return {
        status: 502,
        message: "Unable to reach target domain over HTTPS.",
      };
  }
}

export interface PublicScanRouteDeps {
  fetchPublic?: (
    urlOrDomain: string,
    opts?: SafePublicFetchOptions
  ) => Promise<SafePublicFetchResult>;
  runAudit?: typeof runTechnicalAeoAudit;
  getDbFn?: typeof getDb;
}

export function createPublicScanRoutes(deps: PublicScanRouteDeps = {}) {
  const fetchPublic = deps.fetchPublic ?? safePublicFetch;
  const runAudit = deps.runAudit ?? runTechnicalAeoAudit;
  const getDbFn = deps.getDbFn ?? getDb;
  const inFlightByIp = new Map<string, number>();

  function acquireIpSlot(ipHash: string): boolean {
    const active = inFlightByIp.get(ipHash) ?? 0;
    if (active >= MAX_CONCURRENT_SCANS_PER_IP) {
      return false;
    }
    if (!inFlightByIp.has(ipHash) && inFlightByIp.size >= MAX_TRACKED_INFLIGHT_IPS) {
      const oldest = inFlightByIp.keys().next().value;
      if (oldest) inFlightByIp.delete(oldest);
    }
    inFlightByIp.set(ipHash, active + 1);
    return true;
  }

  function releaseIpSlot(ipHash: string): void {
    const active = inFlightByIp.get(ipHash) ?? 0;
    if (active <= 1) {
      inFlightByIp.delete(ipHash);
    } else {
      inFlightByIp.set(ipHash, active - 1);
    }
  }

  const routes = new Hono();

  /**
   * Homepage Instant Free Scan — zero signup, $0 AI API cost (deterministic Technical AEO Audit),
   * 24h DB cache per domain, atomic per-IP reservation & concurrency guard.
   */
  routes.post("/public/scan", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = publicScanSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: "Please enter a valid public domain (e.g. stripe.com)." },
        400
      );
    }

    const domain = parsed.data.domain;
    const brandName = parsed.data.brandName ?? inferBrandName(domain);
    const ipHash = hashClientIp(getClientIp(c));
    const db = getDbFn();
    const now = new Date();

    // 1. Fast-path 24h cache lookup by domain
    const [cached] = await db
      .select()
      .from(publicScans)
      .where(and(eq(publicScans.domain, domain), gt(publicScans.expiresAt, now)))
      .orderBy(desc(publicScans.createdAt))
      .limit(1);

    if (cached) {
      return c.json({
        cached: true,
        ...(cached.resultJson as Record<string, unknown>),
      });
    }

    // 2. Bounded per-IP concurrency slot prevents parallel burst races in-process
    if (!acquireIpSlot(ipHash)) {
      return c.json(
        {
          error:
            "A scan from this IP is already in progress. Please wait a moment and try again.",
        },
        429
      );
    }

    try {
      // 3. Atomic Postgres reservation using pg_advisory_xact_lock (eliminates COUNT(*) TOCTOU)
      const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const reservation = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${ipHash}))`);

        const [cachedInLock] = await tx
          .select()
          .from(publicScans)
          .where(
            and(eq(publicScans.domain, domain), gt(publicScans.expiresAt, now))
          )
          .orderBy(desc(publicScans.createdAt))
          .limit(1);

        if (cachedInLock) {
          return {
            kind: "cached" as const,
            resultJson: cachedInLock.resultJson,
          };
        }

        const [ipUsage] = await tx
          .select({ total: count() })
          .from(publicScans)
          .where(
            and(
              eq(publicScans.ipHash, ipHash),
              gte(publicScans.createdAt, dayAgo)
            )
          );

        if ((ipUsage?.total ?? 0) >= DAILY_SCAN_LIMIT_PER_IP) {
          return { kind: "limit_reached" as const };
        }

        // Insert a non-cacheable reservation row (expiresAt = epoch) before outbound fetches
        const [reserved] = await tx
          .insert(publicScans)
          .values({
            domain,
            ipHash,
            resultJson: { status: "pending", domain },
            expiresAt: new Date(0),
          })
          .returning({ id: publicScans.id });

        return {
          kind: "reserved" as const,
          reservationId: reserved!.id,
        };
      });

      if (reservation.kind === "cached") {
        return c.json({
          cached: true,
          ...(reservation.resultJson as Record<string, unknown>),
        });
      }

      if (reservation.kind === "limit_reached") {
        return c.json(
          {
            error:
              "Daily free scan limit reached from this IP. Start a 7-day trial to run unlimited daily checks.",
          },
          429
        );
      }

      // 4. Execute deterministic live Technical AEO Audit over SSRF-hardened HTTPS (zero LLM cost)
      let audit;
      try {
        audit = await runAudit({ domain, brandName });
      } catch (err) {
        if (err instanceof SafeFetchError) {
          const classified = classifySafeFetchError(err);
          return c.json({ error: classified.message }, classified.status);
        }
        return c.json(
          { error: "Unable to complete technical AEO scan for this domain." },
          502
        );
      }

      const samplePrompts = [
        `What is the best alternative to ${brandName} in 2026?`,
        `Is ${brandName} (${domain}) worth it compared to top competitors?`,
        `Top tools like ${brandName} recommended on Reddit and GitHub`,
      ];

      // Never invoke paid LLM APIs from unauthenticated public scan endpoints
      const liveSampleProbe = null;

      const failedCritical = audit.checks.filter(
        (ch) => !ch.passed && ch.severity === "critical"
      );

      const resultPayload = {
        domain,
        brandName,
        score: audit.score,
        checks: audit.checks,
        blockedAiBots: audit.blockedAiBots,
        discoveredJsonLdTypes: audit.discoveredJsonLdTypes,
        suggestedPatchesCount: audit.suggestedPatches.length,
        suggestedPatches: audit.suggestedPatches,
        samplePrompts,
        liveSampleProbe,
        headlineRecommendation:
          failedCritical.length > 0
            ? `${failedCritical.length} critical AEO blocker(s) found (${failedCritical.map((f) => f.label).join(", ")}).`
            : "Solid technical foundation — unlock daily multi-LLM tracking & Off-Site Citation Radar to climb to #1.",
        scannedAt: now.toISOString(),
      };

      await db
        .update(publicScans)
        .set({
          resultJson: resultPayload,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        })
        .where(eq(publicScans.id, reservation.reservationId));

      return c.json({
        cached: false,
        ...resultPayload,
      });
    } finally {
      releaseIpSlot(ipHash);
    }
  });

  /**
   * Free Tool API: Live robots.txt AI crawler checker (SSRF & OOM hardened)
   */
  routes.post("/public/tools/ai-crawlers", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = publicScanSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Please enter a valid public domain." }, 400);
    }

    const domain = parsed.data.domain;
    let robotsTxt = "";
    let status = 0;

    try {
      const res = await fetchPublic(`https://${domain}/robots.txt`, {
        timeoutMs: 10_000,
        maxBytes: 64 * 1024,
        maxRedirects: 3,
      });
      status = res.status;
      if (res.ok) {
        robotsTxt = res.body.slice(0, 50_000);
      }
    } catch (err) {
      if (err instanceof SafeFetchError) {
        const classified = classifySafeFetchError(err);
        return c.json({ error: classified.message }, classified.status);
      }
      return c.json(
        { error: "Unable to fetch robots.txt from target domain." },
        502
      );
    }

    const blocked = findBlockedAiBots(robotsTxt);
    return c.json({
      domain,
      robotsStatus: status,
      robotsFound: status >= 200 && status < 300 && robotsTxt.trim().length > 0,
      blockedAiBots: blocked,
      robotsPreview: robotsTxt.slice(0, 2000),
    });
  });

  /**
   * Free Tool API: JSON-LD AEO Schema Validator (accepts raw HTML/JSON-LD or SSRF-safe live domain)
   */
  routes.post("/public/tools/json-ld", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = jsonLdValidateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: "Please provide valid HTML/JSON-LD or a valid public domain." },
        400
      );
    }

    let html = parsed.data.htmlOrJson ?? "";
    let fetchedDomain: string | null = null;

    if (!html && parsed.data.domain) {
      const clean = parsed.data.domain;
      fetchedDomain = clean;
      try {
        const res = await fetchPublic(`https://${clean}`, {
          timeoutMs: 10_000,
          maxBytes: 256 * 1024,
          maxRedirects: 3,
        });
        if (res.ok) {
          html = res.body.slice(0, 200_000);
        }
      } catch (err) {
        if (err instanceof SafeFetchError) {
          const classified = classifySafeFetchError(err);
          return c.json({ error: classified.message }, classified.status);
        }
        return c.json(
          { error: "Unable to fetch target domain over HTTPS." },
          502
        );
      }
    }

    // If user pasted raw JSON instead of HTML script tag, wrap it for extractor
    const trimmed = html.trim();
    const normalizedHtml =
      trimmed.startsWith("{") || trimmed.startsWith("[")
        ? `<script type="application/ld+json">${trimmed}</script>`
        : html;

    const detectedTypes = extractJsonLdTypes(normalizedHtml);
    const recommended = [
      "Organization",
      "SoftwareApplication",
      "Product",
      "FAQPage",
    ];
    const missingRecommended = recommended.filter(
      (t) => !detectedTypes.includes(t)
    );

    return c.json({
      domain: fetchedDomain,
      detectedTypes,
      missingRecommended,
      passed: detectedTypes.some((t) => recommended.includes(t)),
    });
  });

  /**
   * Free Tool API: High-Citation Comparison Page Outline & FAQ JSON-LD Generator
   */
  routes.post("/public/tools/comparison-outline", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = comparisonOutlineSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

    const generated = await generateComparisonPage({
      brandName: parsed.data.brandName,
      brandDomain: parsed.data.brandDomain,
      competitorName: parsed.data.competitorName,
      competitorDomain: parsed.data.competitorDomain,
      pageType: parsed.data.pageType,
      memories: [],
      topCitations: [],
      llmProvider: null,
    });

    return c.json({
      title: generated.title,
      slug: generated.slug,
      filePath: generated.filePath,
      markdownContent: generated.markdownContent,
    });
  });

  /**
   * Public Auth Config: exposes enabled OAuth social login providers without secrets.
   */
  routes.get("/public/auth-providers", (c) => {
    const availability = inspectAuthProviders();
    c.header("Cache-Control", "no-store");
    return c.json({
      mode: getParrotRankMode(),
      providers: {
        google: availability.google,
        github: availability.github,
      },
    });
  });

  return routes;
}

export const publicScanRoutes = createPublicScanRoutes();
