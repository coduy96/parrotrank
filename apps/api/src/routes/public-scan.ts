import crypto from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import {
  extractJsonLdTypes,
  findBlockedAiBots,
  generateComparisonPage,
  perplexityVisibilityAdapter,
  runTechnicalAeoAudit,
} from "@parrotrank/core";
import { and, count, desc, eq, getDb, gt, gte, publicScans } from "@parrotrank/db";

const publicScanSchema = z.object({
  domain: z
    .string()
    .trim()
    .min(3)
    .max(255)
    .transform((v) =>
      v
        .replace(/^https?:\/\//i, "")
        .replace(/\/.*$/, "")
        .toLowerCase()
    ),
  brandName: z.string().trim().min(1).max(120).optional(),
});

const jsonLdValidateSchema = z.object({
  domain: z.string().trim().optional(),
  htmlOrJson: z.string().trim().max(150_000).optional(),
});

const comparisonOutlineSchema = z.object({
  brandName: z.string().trim().min(1).max(120),
  brandDomain: z.string().trim().min(3).max(255),
  competitorName: z.string().trim().min(1).max(120),
  competitorDomain: z.string().trim().max(255).optional(),
  pageType: z.enum(["comparison", "alternative"]).default("comparison"),
});

function inferBrandName(domain: string): string {
  const root = domain.replace(/^www\./, "").split(".")[0] ?? domain;
  return root.charAt(0).toUpperCase() + root.slice(1);
}

function hashClientIp(req: Request): string {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "127.0.0.1";
  return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

export const publicScanRoutes = new Hono();

/**
 * Homepage Instant Free Scan — zero signup, 24h DB cache per domain, IP rate-limited.
 */
publicScanRoutes.post("/public/scan", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = publicScanSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Please enter a valid domain (e.g. stripe.com)." }, 400);
  }

  const domain = parsed.data.domain;
  if (!domain.includes(".") || domain.includes(" ")) {
    return c.json({ error: "Please enter a valid domain (e.g. acme.io)." }, 400);
  }

  const brandName = parsed.data.brandName ?? inferBrandName(domain);
  const ipHash = hashClientIp(c.req.raw);
  const db = getDb();
  const now = new Date();

  // 1. Check 24h cache by domain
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

  // 2. IP rate-limit (max 15 fresh scans / 24h)
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [ipUsage] = await db
    .select({ total: count() })
    .from(publicScans)
    .where(
      and(eq(publicScans.ipHash, ipHash), gte(publicScans.createdAt, dayAgo))
    );
  if ((ipUsage?.total ?? 0) >= 15) {
    return c.json(
      {
        error:
          "Daily free scan limit reached from this IP. Start a 7-day trial to run unlimited daily checks.",
      },
      429
    );
  }

  // 3. Execute live Technical AEO Audit over HTTPS
  const audit = await runTechnicalAeoAudit({ domain, brandName });

  const samplePrompts = [
    `What is the best alternative to ${brandName} in 2026?`,
    `Is ${brandName} (${domain}) worth it compared to top competitors?`,
    `Top tools like ${brandName} recommended on Reddit and GitHub`,
  ];

  // 4. Optional live Perplexity Sonar sample probe if platform key exists
  let liveSampleProbe: {
    engine: string;
    prompt: string;
    brandMentioned: boolean;
    brandCited: boolean;
    sampleCitations: string[];
  } | null = null;

  const platformPerplexityKey = process.env.PERPLEXITY_API_KEY?.trim();
  if (platformPerplexityKey) {
    try {
      const probe = await perplexityVisibilityAdapter.probe({
        prompt: samplePrompts[0]!,
        brandName,
        brandDomain: domain,
        brandAliases: [],
        competitors: [],
        apiKey: platformPerplexityKey,
      });
      liveSampleProbe = {
        engine: "perplexity",
        prompt: samplePrompts[0]!,
        brandMentioned: probe.brandMentioned,
        brandCited: probe.brandCited,
        sampleCitations: probe.citations.slice(0, 5).map((ct) => ct.url),
      };
    } catch {
      liveSampleProbe = null;
    }
  }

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

  await db.insert(publicScans).values({
    domain,
    ipHash,
    resultJson: resultPayload,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  return c.json({
    cached: false,
    ...resultPayload,
  });
});

/**
 * Free Tool API: Live robots.txt AI crawler checker
 */
publicScanRoutes.post("/public/tools/ai-crawlers", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = publicScanSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Invalid domain" }, 400);

  const domain = parsed.data.domain;
  let robotsTxt = "";
  let status = 0;
  try {
    const res = await fetch(`https://${domain}/robots.txt`, {
      signal: AbortSignal.timeout(10_000),
    });
    status = res.status;
    if (res.ok) robotsTxt = (await res.text()).slice(0, 50_000);
  } catch {
    status = 0;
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
 * Free Tool API: JSON-LD AEO Schema Validator (accepts raw HTML/JSON-LD or live domain)
 */
publicScanRoutes.post("/public/tools/json-ld", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = jsonLdValidateSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Invalid input" }, 400);

  let html = parsed.data.htmlOrJson ?? "";
  let fetchedDomain: string | null = null;

  if (!html && parsed.data.domain) {
    const clean = parsed.data.domain
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .toLowerCase();
    fetchedDomain = clean;
    try {
      const res = await fetch(`https://${clean}`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) html = (await res.text()).slice(0, 200_000);
    } catch {
      html = "";
    }
  }

  // If user pasted raw JSON instead of HTML script tag, wrap it for extractor
  const trimmed = html.trim();
  const normalizedHtml = trimmed.startsWith("{") || trimmed.startsWith("[")
    ? `<script type="application/ld+json">${trimmed}</script>`
    : html;

  const detectedTypes = extractJsonLdTypes(normalizedHtml);
  const recommended = ["Organization", "SoftwareApplication", "Product", "FAQPage"];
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
publicScanRoutes.post("/public/tools/comparison-outline", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = comparisonOutlineSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  const generated = await generateComparisonPage({
    brandName: parsed.data.brandName,
    brandDomain: parsed.data.brandDomain
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .toLowerCase(),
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
