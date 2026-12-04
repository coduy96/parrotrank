import type { AiEngine, ProbeCitation, VisibilityProbeResult } from "../providers.js";
import { isSafeHttpUrl } from "../security/url-safety.js";

export interface AnalyzeAnswerInput {
  engine: AiEngine;
  modelUsed: string;
  rawAnswer: string;
  citations: ProbeCitation[];
  brandName: string;
  brandDomain: string;
  brandAliases: string[];
  competitors: Array<{ name: string; domain: string }>;
  latencyMs: number;
  costMicrocents: number;
}

const POSITIVE_WORDS = [
  "best",
  "leading",
  "recommended",
  "popular",
  "top",
  "strong",
  "powerful",
  "reliable",
  "fast",
  "excellent",
  "open-source",
];

const NEGATIVE_WORDS = [
  "limited",
  "expensive",
  "slow",
  "outdated",
  "lacks",
  "poor",
  "weak",
  "complex",
  "deprecated",
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findFirstMatchIndex(haystack: string, needles: string[]): number {
  let earliest = -1;
  for (const needle of needles) {
    const clean = needle.trim();
    if (!clean) continue;
    const regex = new RegExp(`\\b${escapeRegex(clean)}\\b`, "i");
    const match = regex.exec(haystack);
    if (match && (earliest === -1 || match.index < earliest)) {
      earliest = match.index;
    }
  }
  return earliest;
}

function normalizeDomain(domain: string): string {
  return domain
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/.*$/, "")
    .toLowerCase();
}

export function analyzeProbeAnswer(
  input: AnalyzeAnswerInput
): VisibilityProbeResult {
  const cleanOwnDomain = normalizeDomain(input.brandDomain);
  const safeCitations = dedupeCitations(input.citations);
  const brandTerms = [
    input.brandName,
    cleanOwnDomain,
    ...input.brandAliases,
  ].filter(Boolean);

  const brandIndex = findFirstMatchIndex(input.rawAnswer, brandTerms);
  const brandMentioned = brandIndex !== -1;

  const brandCited = safeCitations.some((c) => {
    try {
      const host = normalizeDomain(new URL(c.url).hostname);
      return host === cleanOwnDomain || host.endsWith(`.${cleanOwnDomain}`);
    } catch {
      return false;
    }
  });

  const competitorPositions: Array<{ name: string; index: number }> = [];
  for (const comp of input.competitors) {
    const compDomain = normalizeDomain(comp.domain);
    const idx = findFirstMatchIndex(input.rawAnswer, [comp.name, compDomain]);
    const citedInUrls = safeCitations.some((c) => {
      try {
        const host = normalizeDomain(new URL(c.url).hostname);
        return host === compDomain || host.endsWith(`.${compDomain}`);
      } catch {
        return false;
      }
    });
    if (idx !== -1 || citedInUrls) {
      competitorPositions.push({
        name: comp.name,
        index: idx === -1 ? Number.MAX_SAFE_INTEGER : idx,
      });
    }
  }

  let mentionRank: number | null = null;
  if (brandMentioned) {
    const competitorsBeforeBrand = competitorPositions.filter(
      (c) => c.index < brandIndex
    ).length;
    mentionRank = competitorsBeforeBrand + 1;
  }

  let sentiment: "positive" | "neutral" | "negative" = "neutral";
  if (brandMentioned) {
    const windowStart = Math.max(0, brandIndex - 140);
    const windowEnd = Math.min(input.rawAnswer.length, brandIndex + 220);
    const snippet = input.rawAnswer.slice(windowStart, windowEnd).toLowerCase();
    const posHits = POSITIVE_WORDS.filter((w) => snippet.includes(w)).length;
    const negHits = NEGATIVE_WORDS.filter((w) => snippet.includes(w)).length;
    if (posHits > negHits) sentiment = "positive";
    else if (negHits > posHits) sentiment = "negative";
  }

  return {
    engine: input.engine,
    modelUsed: input.modelUsed,
    rawAnswer: input.rawAnswer,
    brandMentioned: brandMentioned || brandCited,
    brandCited,
    mentionRank,
    sentiment,
    competitorsMentioned: competitorPositions.map((c) => c.name),
    citations: safeCitations,
    latencyMs: input.latencyMs,
    costMicrocents: input.costMicrocents,
  };
}

export function dedupeCitations(citations: ProbeCitation[]): ProbeCitation[] {
  const seen = new Set<string>();
  const out: ProbeCitation[] = [];
  for (const c of citations) {
    const cleanUrl = c.url.trim();
    if (!cleanUrl || !isSafeHttpUrl(cleanUrl) || seen.has(cleanUrl)) continue;
    seen.add(cleanUrl);
    out.push({
      url: cleanUrl,
      title: c.title?.trim() || undefined,
      snippet: c.snippet?.trim() || undefined,
    });
  }
  return out;
}
