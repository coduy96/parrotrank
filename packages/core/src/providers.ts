export const AI_ENGINES = [
  "chatgpt",
  "perplexity",
  "claude",
  "google_aio",
] as const;

export type AiEngine = (typeof AI_ENGINES)[number];

export const PROVIDER_KEYS = [
  "openai",
  "perplexity",
  "anthropic",
  "dataforseo",
  "serper",
  "firecrawl",
] as const;

export type ProviderKey = (typeof PROVIDER_KEYS)[number];

export const CITATION_SOURCE_TYPES = [
  "reddit",
  "github",
  "x",
  "linkedin",
  "youtube",
  "review_site",
  "competitor_blog",
  "own_site",
  "other",
] as const;

export type CitationSourceType = (typeof CITATION_SOURCE_TYPES)[number];

export const KNOWN_AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "ClaudeBot",
  "Claude-Web",
  "Google-Extended",
  "Applebot-Extended",
] as const;

export interface ProviderMetadata {
  key: ProviderKey;
  label: string;
  engines: AiEngine[];
  description: string;
  envVar: string;
  docsUrl: string;
}

export const PROVIDER_METADATA: Record<ProviderKey, ProviderMetadata> = {
  openai: {
    key: "openai",
    label: "OpenAI (Responses web_search)",
    engines: ["chatgpt"],
    description:
      "Runs live grounded ChatGPT web-search visibility probes and returns URL citations.",
    envVar: "OPENAI_API_KEY",
    docsUrl: "https://platform.openai.com/api-keys",
  },
  perplexity: {
    key: "perplexity",
    label: "Perplexity (Sonar)",
    engines: ["perplexity"],
    description:
      "Fast, low-cost Perplexity Sonar visibility checks with native citation arrays.",
    envVar: "PERPLEXITY_API_KEY",
    docsUrl: "https://www.perplexity.ai/settings/api",
  },
  anthropic: {
    key: "anthropic",
    label: "Anthropic (Claude web_search)",
    engines: ["claude"],
    description:
      "Measures Claude citation share and generates high-converting comparison pages.",
    envVar: "ANTHROPIC_API_KEY",
    docsUrl: "https://console.anthropic.com/settings/keys",
  },
  dataforseo: {
    key: "dataforseo",
    label: "DataForSEO (Google AI Overviews & SERP)",
    engines: ["google_aio"],
    description:
      "Captures real Google AI Overviews and SERP citation links (format: login:password).",
    envVar: "DATAFORSEO_LOGIN",
    docsUrl: "https://app.dataforseo.com/api-access",
  },
  serper: {
    key: "serper",
    label: "Serper.dev (Fast Google SERP)",
    engines: ["google_aio"],
    description:
      "Low-cost fallback Google SERP provider for fast competitor research.",
    envVar: "SERPER_API_KEY",
    docsUrl: "https://serper.dev/api-key",
  },
  firecrawl: {
    key: "firecrawl",
    label: "Firecrawl (JS Page Reader & Web Search)",
    engines: ["google_aio"],
    description:
      "SPA/anti-bot page reader for technical AEO audits and free-tier Google SERP fallback via Firecrawl Search.",
    envVar: "FIRECRAWL_API_KEY",
    docsUrl: "https://www.firecrawl.dev/app/api-keys",
  },
};

export interface ProbeCitation {
  url: string;
  title?: string;
  snippet?: string;
}

export interface VisibilityProbeResult {
  engine: AiEngine;
  modelUsed: string;
  rawAnswer: string;
  brandMentioned: boolean;
  brandCited: boolean;
  mentionRank: number | null;
  sentiment: "positive" | "neutral" | "negative";
  competitorsMentioned: string[];
  citations: ProbeCitation[];
  latencyMs: number;
  costMicrocents: number;
}

export interface VisibilityProbeAdapter {
  readonly engine: AiEngine;
  readonly requiredProvider: ProviderKey;
  probe(input: {
    prompt: string;
    brandName: string;
    brandDomain: string;
    brandAliases: string[];
    competitors: Array<{ name: string; domain: string }>;
    apiKey: string;
  }): Promise<VisibilityProbeResult>;
}

export function classifyCitationSource(
  url: string,
  ownDomain: string,
  competitorDomains: string[] = []
): CitationSourceType {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    const cleanOwn = ownDomain.replace(/^www\./, "").toLowerCase();

    if (host === cleanOwn || host.endsWith(`.${cleanOwn}`)) return "own_site";
    if (host === "reddit.com" || host.endsWith(".reddit.com")) return "reddit";
    if (host === "github.com" || host.endsWith(".github.com")) return "github";
    if (host === "x.com" || host === "twitter.com") return "x";
    if (host === "linkedin.com" || host.endsWith(".linkedin.com"))
      return "linkedin";
    if (host === "youtube.com" || host === "youtu.be") return "youtube";
    if (
      [
        "g2.com",
        "capterra.com",
        "trustpilot.com",
        "producthunt.com",
        "alternativeto.net",
        "trustradius.com",
      ].some((d) => host === d || host.endsWith(`.${d}`))
    ) {
      return "review_site";
    }
    if (
      competitorDomains.some((d) => {
        const cleanComp = d.replace(/^www\./, "").toLowerCase();
        return host === cleanComp || host.endsWith(`.${cleanComp}`);
      })
    ) {
      return "competitor_blog";
    }
    return "other";
  } catch {
    return "other";
  }
}

/**
 * Scores how valuable an off-site citation URL is as an AEO growth opportunity (0-100).
 * Highest priority: community / authority URLs (Reddit, GitHub, X, LinkedIn, review sites)
 * where competitors are already cited and our brand is missing.
 */
export function calculateOpportunityScore(input: {
  sourceType: CitationSourceType;
  citesBrand: boolean;
  competitorCount: number;
}): number {
  if (input.sourceType === "own_site" || input.citesBrand) {
    return 0;
  }

  const baseByType: Record<CitationSourceType, number> = {
    reddit: 75,
    github: 72,
    review_site: 70,
    linkedin: 64,
    x: 62,
    youtube: 58,
    other: 45,
    competitor_blog: 30,
    own_site: 0,
  };

  const competitorBonus = Math.min(input.competitorCount * 10, 25);
  return Math.min(100, baseByType[input.sourceType] + competitorBonus);
}

export function detectAiBot(userAgent: string): string | null {
  const ua = userAgent.toLowerCase();
  for (const bot of KNOWN_AI_BOTS) {
    if (ua.includes(bot.toLowerCase())) {
      return bot;
    }
  }
  return null;
}
