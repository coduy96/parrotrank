import { KNOWN_AI_BOTS } from "../providers.js";
import {
  isPublicHostname,
  SafeFetchError,
  safePublicFetch,
} from "../security/safe-fetch.js";
import {
  escapeJsonLd,
  sanitizeUpstreamError,
} from "../security/url-safety.js";

export interface TechnicalCheckResult {
  key: string;
  label: string;
  passed: boolean;
  severity: "critical" | "warning" | "info";
  details: string;
}

export interface TechnicalAuditPatch {
  filePath: string;
  description: string;
  unifiedDiff: string;
}

export interface TechnicalAuditReport {
  domain: string;
  score: number;
  checks: TechnicalCheckResult[];
  suggestedPatches: TechnicalAuditPatch[];
  discoveredJsonLdTypes: string[];
  blockedAiBots: string[];
  usedFirecrawl?: boolean;
}

export interface SiteProbeSnapshot {
  domain: string;
  brandName: string;
  llmsTxt: { ok: boolean; status: number; body: string };
  llmsFullTxt: { ok: boolean; status: number; body: string };
  robotsTxt: { ok: boolean; status: number; body: string };
  homepage: { ok: boolean; status: number; html: string };
  sitemapXml: { ok: boolean; status: number; body: string };
}

async function fetchPublicText(
  url: string,
  timeoutMs = 10_000
): Promise<{ ok: boolean; status: number; body: string }> {
  try {
    const res = await safePublicFetch(url, {
      timeoutMs,
      maxBytes: 256 * 1024,
      maxRedirects: 3,
    });
    return { ok: res.ok, status: res.status, body: res.body };
  } catch {
    return { ok: false, status: 0, body: "" };
  }
}

export function findBlockedAiBots(robotsTxt: string): string[] {
  if (!robotsTxt.trim()) return [];
  const blocked = new Set<string>();
  const lines = robotsTxt.split(/\r?\n/);
  let activeAgents: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) {
      activeAgents = [];
      continue;
    }
    const [directiveRaw, ...rest] = line.split(":");
    const directive = directiveRaw?.trim().toLowerCase();
    const value = rest.join(":").trim();

    if (directive === "user-agent") {
      activeAgents.push(value.toLowerCase());
    } else if (directive === "disallow" && value === "/") {
      for (const bot of KNOWN_AI_BOTS) {
        const lowerBot = bot.toLowerCase();
        if (activeAgents.includes(lowerBot) || activeAgents.includes("*")) {
          blocked.add(bot);
        }
      }
    }
  }

  return Array.from(blocked);
}

export function extractJsonLdTypes(html: string): string[] {
  const types = new Set<string>();
  const regex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  const collect = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) collect(item);
      return;
    }
    const rec = node as Record<string, unknown>;
    if (typeof rec["@type"] === "string") types.add(rec["@type"]);
    else if (Array.isArray(rec["@type"])) {
      for (const t of rec["@type"]) {
        if (typeof t === "string") types.add(t);
      }
    }
    if (rec["@graph"]) collect(rec["@graph"]);
  };

  while ((match = regex.exec(html)) !== null) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      collect(JSON.parse(raw));
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return Array.from(types);
}

export function evaluateSiteSnapshot(
  snapshot: SiteProbeSnapshot
): TechnicalAuditReport {
  const checks: TechnicalCheckResult[] = [];
  const suggestedPatches: TechnicalAuditPatch[] = [];
  let score = 0;

  // 1. /llms.txt check (25 pts)
  const hasLlmsTxt =
    snapshot.llmsTxt.ok &&
    snapshot.llmsTxt.body.trim().length >= 40 &&
    !snapshot.llmsTxt.body.trim().toLowerCase().startsWith("<!doctype html");

  checks.push({
    key: "llms_txt",
    label: "/llms.txt AI Discovery File",
    passed: hasLlmsTxt,
    severity: "critical",
    details: hasLlmsTxt
      ? `Found /llms.txt (${snapshot.llmsTxt.body.trim().length} chars).`
      : `Missing or invalid /llms.txt (HTTP ${snapshot.llmsTxt.status || "unreachable"}).`,
  });

  if (hasLlmsTxt) {
    score += 25;
  } else {
    const templateLines = [
      `+# ${snapshot.brandName}`,
      `+`,
      `+> Concise AI-readable overview of ${snapshot.brandName} (${snapshot.domain}).`,
      `+`,
      `+## Core Product`,
      `+- Homepage: https://${snapshot.domain}`,
      `+- Pricing: https://${snapshot.domain}/pricing`,
      `+- Documentation: https://${snapshot.domain}/docs`,
    ].join("\n");
    suggestedPatches.push({
      filePath: "public/llms.txt",
      description: `Add /llms.txt so ChatGPT, Perplexity, and Claude read structured product facts for ${snapshot.brandName}.`,
      unifiedDiff: `--- /dev/null\n+++ b/public/llms.txt\n@@ -0,0 +1,8 @@\n${templateLines}`,
    });
  }

  // 2. /llms-full.txt check (10 pts)
  const hasLlmsFull =
    snapshot.llmsFullTxt.ok &&
    snapshot.llmsFullTxt.body.trim().length >= 100 &&
    !snapshot.llmsFullTxt.body.trim().toLowerCase().startsWith("<!doctype html");

  checks.push({
    key: "llms_full_txt",
    label: "/llms-full.txt Complete Context File",
    passed: hasLlmsFull,
    severity: "info",
    details: hasLlmsFull
      ? `Found /llms-full.txt (${snapshot.llmsFullTxt.body.trim().length} chars).`
      : "No /llms-full.txt found — adding one helps agents ingest deep product docs in a single fetch.",
  });
  if (hasLlmsFull) score += 10;

  // 3. AI Bot robots.txt check (20 pts)
  const blockedAiBots = findBlockedAiBots(snapshot.robotsTxt.body);
  const botsAllowed = blockedAiBots.length === 0;
  checks.push({
    key: "robots_ai_bots",
    label: "AI Crawler Access in robots.txt",
    passed: botsAllowed,
    severity: "critical",
    details: botsAllowed
      ? "GPTBot, OAI-SearchBot, PerplexityBot, and ClaudeBot are allowed to crawl."
      : `Blocked AI bots detected in robots.txt: ${blockedAiBots.join(", ")}.`,
  });
  if (botsAllowed) {
    score += 20;
  } else {
    suggestedPatches.push({
      filePath: "public/robots.txt",
      description: `Allow search-indexing AI crawlers (${blockedAiBots.join(", ")}) in robots.txt.`,
      unifiedDiff: [
        "--- a/public/robots.txt",
        "+++ b/public/robots.txt",
        "@@ -1,3 +1,9 @@",
        "+User-agent: OAI-SearchBot",
        "+Allow: /",
        "+User-agent: PerplexityBot",
        "+Allow: /",
        "+User-agent: ClaudeBot",
        "+Allow: /",
      ].join("\n"),
    });
  }

  // 4. JSON-LD Structured Data (20 pts)
  const discoveredJsonLdTypes = extractJsonLdTypes(snapshot.homepage.html);
  const hasRichJsonLd = discoveredJsonLdTypes.some((t) =>
    [
      "Organization",
      "SoftwareApplication",
      "Product",
      "WebSite",
      "FAQPage",
    ].includes(t)
  );
  checks.push({
    key: "json_ld_org_product",
    label: "JSON-LD Structured Schema (Organization / Product)",
    passed: hasRichJsonLd,
    severity: "critical",
    details: hasRichJsonLd
      ? `Detected JSON-LD types: ${discoveredJsonLdTypes.join(", ")}.`
      : "No Organization, Product, or SoftwareApplication JSON-LD found in SSR HTML.",
  });
  if (hasRichJsonLd) {
    score += 20;
  } else {
    const schemaJson = escapeJsonLd(
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: snapshot.brandName,
        url: `https://${snapshot.domain}`,
        applicationCategory: "BusinessApplication",
      },
      2
    )
      .split("\n")
      .map((l) => `+${l}`)
      .join("\n");
    suggestedPatches.push({
      filePath: "src/components/aeo-schema.jsonld",
      description: `Embed SoftwareApplication / Organization JSON-LD into homepage <head> for ${snapshot.brandName}.`,
      unifiedDiff: `--- /dev/null\n+++ b/src/components/aeo-schema.jsonld\n@@ -0,0 +1,6 @@\n${schemaJson}`,
    });
  }

  // 5. SSR Title, Meta Description & Canonical (15 pts)
  const hasTitle = /<title[^>]*>[\s\S]*?\S[\s\S]*?<\/title>/i.test(
    snapshot.homepage.html
  );
  const hasMetaDesc =
    /<meta[^>]+name=["']description["'][^>]+content=["'][^"']{20,}/i.test(
      snapshot.homepage.html
    ) ||
    /<meta[^>]+content=["'][^"']{20,}["'][^>]+name=["']description["']/i.test(
      snapshot.homepage.html
    );
  const hasCanonical = /<link[^>]+rel=["']canonical["']/i.test(
    snapshot.homepage.html
  );
  const ssrMetaOk = snapshot.homepage.ok && hasTitle && hasMetaDesc;
  checks.push({
    key: "ssr_meta_canonicals",
    label: "SSR Metadata & Canonical Tags",
    passed: ssrMetaOk,
    severity: "warning",
    details: ssrMetaOk
      ? `SSR HTML ok (title=${hasTitle}, description=${hasMetaDesc}, canonical=${hasCanonical}).`
      : `Incomplete SSR metadata on homepage (HTTP ${snapshot.homepage.status}, title=${hasTitle}, description=${hasMetaDesc}).`,
  });
  if (ssrMetaOk) score += hasCanonical ? 15 : 10;

  // 6. Comparison / Alternative pages coverage in Sitemap (10 pts)
  const hasComparisonPages =
    snapshot.sitemapXml.ok &&
    /(\/vs[-/]|\/alternatives?\/|\/compare\/)/i.test(snapshot.sitemapXml.body);
  checks.push({
    key: "comparison_pages_coverage",
    label: "Comparison & Alternative Pages Coverage",
    passed: hasComparisonPages,
    severity: "warning",
    details: hasComparisonPages
      ? "Detected comparison/alternative URLs in sitemap.xml (highest-cited format in AI Search)."
      : "No /vs- or /alternatives pages found in sitemap.xml — LLMs cite comparison pages up to 3x more often.",
  });
  if (hasComparisonPages) score += 10;

  return {
    domain: snapshot.domain,
    score: Math.min(100, score),
    checks,
    suggestedPatches,
    discoveredJsonLdTypes,
    blockedAiBots,
  };
}

const FIRECRAWL_SCRAPE_URL = "https://api.firecrawl.dev/v1/scrape";
export const FIRECRAWL_SCRAPE_COST_MICROCENTS = 400; // ~$0.0038/page on Firecrawl Hobby ($19 / 5,000 credits)

export function needsFirecrawlFallback(homepage: {
  ok: boolean;
  html: string;
}): boolean {
  if (!homepage.ok || homepage.html.trim().length === 0) {
    return true;
  }
  const hasTitle = /<title[^>]*>[\s\S]*?\S[\s\S]*?<\/title>/i.test(
    homepage.html
  );
  const hasMetaDesc =
    /<meta[^>]+name\s*=\s*["']description["'][^>]*content\s*=\s*["'][^"']+["']|<meta[^>]+content\s*=\s*["'][^"']+["'][^>]*name\s*=\s*["']description["']/i.test(
      homepage.html
    );
  const hasJsonLd = extractJsonLdTypes(homepage.html).length > 0;
  return (!hasTitle || !hasMetaDesc) && !hasJsonLd;
}

export async function scrapeHomepageWithFirecrawl(
  url: string,
  apiKey: string
): Promise<{ html: string | null; creditConsumed: boolean }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return { html: null, creditConsumed: false };
  }
  try {
    const res = await fetch(FIRECRAWL_SCRAPE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cleanKey}`,
      },
      body: JSON.stringify({
        url,
        formats: ["html"],
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      console.warn(
        `[parrotrank/audit] Firecrawl scrape failed (${res.status}): ${sanitizeUpstreamError(errText)}`
      );
      return { html: null, creditConsumed: false };
    }

    const payload = (await res.json()) as {
      success?: boolean;
      data?: { html?: string; rawHtml?: string };
    };
    if (payload.success === false) {
      return { html: null, creditConsumed: false };
    }
    const html = payload.data?.html ?? payload.data?.rawHtml ?? "";
    if (html.trim().length === 0) {
      return { html: null, creditConsumed: false };
    }
    return { html, creditConsumed: true };
  } catch (err) {
    console.warn(
      `[parrotrank/audit] Firecrawl scrape error: ${sanitizeUpstreamError(err)}`
    );
    return { html: null, creditConsumed: false };
  }
}

export async function runTechnicalAeoAudit(input: {
  domain: string;
  brandName: string;
  firecrawlApiKey?: string | null;
}): Promise<TechnicalAuditReport> {
  const cleanDomain = input.domain
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .toLowerCase();

  if (!isPublicHostname(cleanDomain)) {
    throw new SafeFetchError(
      "PRIVATE_HOST",
      "Audit domain must be a valid public hostname."
    );
  }

  const base = `https://${cleanDomain}`;

  const [llmsTxt, llmsFullTxt, robotsTxt, homepage, sitemapXml] =
    await Promise.all([
      fetchPublicText(`${base}/llms.txt`),
      fetchPublicText(`${base}/llms-full.txt`),
      fetchPublicText(`${base}/robots.txt`),
      fetchPublicText(base),
      fetchPublicText(`${base}/sitemap.xml`),
    ]);

  let resolvedHomepage = {
    ok: homepage.ok,
    status: homepage.status,
    html: homepage.body,
  };
  let usedFirecrawl = false;

  const firecrawlKey = input.firecrawlApiKey?.trim();
  if (
    firecrawlKey &&
    needsFirecrawlFallback({
      ok: resolvedHomepage.ok,
      html: resolvedHomepage.html,
    })
  ) {
    const fallback = await scrapeHomepageWithFirecrawl(base, firecrawlKey);
    if (fallback.html) {
      resolvedHomepage = {
        ok: true,
        status: 200,
        html: fallback.html,
      };
      usedFirecrawl = fallback.creditConsumed;
    }
  }

  const report = evaluateSiteSnapshot({
    domain: cleanDomain,
    brandName: input.brandName,
    llmsTxt,
    llmsFullTxt,
    robotsTxt,
    homepage: resolvedHomepage,
    sitemapXml,
  });

  return {
    ...report,
    usedFirecrawl,
  };
}
