import { usdToMicrocents } from "../config.js";
import type { ProbeCitation, VisibilityProbeAdapter } from "../providers.js";
import { sanitizeUpstreamError } from "../security/url-safety.js";
import { analyzeProbeAnswer } from "./analyzer.js";

export interface PerplexityResponsePayload {
  model?: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    cost?: {
      total_cost?: number;
    };
  };
  citations?: string[];
  search_results?: Array<{
    url?: string;
    title?: string;
    snippet?: string;
  }>;
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

const PERPLEXITY_FALLBACK_FLOOR_USD = 0.007; // $5/1K search + tokens floor when usage missing

function getPerplexityPricing(model: string): {
  searchFeeUsd: number;
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
} {
  const m = model.toLowerCase();
  if (m.includes("sonar-pro")) {
    return {
      searchFeeUsd: 0.008,
      inputUsdPerMillion: 3.0,
      outputUsdPerMillion: 15.0,
    };
  }
  if (m.includes("reasoning") || m.includes("deep-research")) {
    return {
      searchFeeUsd: 0.008,
      inputUsdPerMillion: 2.0,
      outputUsdPerMillion: 8.0,
    };
  }
  // Standard sonar: $5 / 1,000 requests + $1/1M in + $1/1M out
  return {
    searchFeeUsd: 0.005,
    inputUsdPerMillion: 1.0,
    outputUsdPerMillion: 1.0,
  };
}

export function estimatePerplexityProbeCostMicrocents(
  payload: PerplexityResponsePayload,
  modelUsed: string
): number {
  const pricing = getPerplexityPricing(modelUsed);

  const reportedCostUsd = payload.usage?.cost?.total_cost;
  if (
    typeof reportedCostUsd === "number" &&
    Number.isFinite(reportedCostUsd) &&
    reportedCostUsd > 0
  ) {
    return Math.max(
      usdToMicrocents(pricing.searchFeeUsd),
      usdToMicrocents(reportedCostUsd)
    );
  }

  const promptTokens = payload.usage?.prompt_tokens ?? 0;
  const completionTokens = payload.usage?.completion_tokens ?? 0;
  const hasUsage =
    typeof payload.usage?.prompt_tokens === "number" ||
    typeof payload.usage?.completion_tokens === "number";

  if (!hasUsage) {
    return usdToMicrocents(
      Math.max(PERPLEXITY_FALLBACK_FLOOR_USD, pricing.searchFeeUsd + 0.002)
    );
  }

  const tokenUsd =
    (Math.max(0, promptTokens) * pricing.inputUsdPerMillion +
      Math.max(0, completionTokens) * pricing.outputUsdPerMillion) /
    1_000_000;

  return Math.max(
    usdToMicrocents(pricing.searchFeeUsd),
    usdToMicrocents(pricing.searchFeeUsd + tokenUsd)
  );
}

export function parsePerplexityPayload(payload: PerplexityResponsePayload): {
  text: string;
  citations: ProbeCitation[];
  modelUsed: string;
} {
  const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
  const citations: ProbeCitation[] = [];

  for (const sr of payload.search_results ?? []) {
    if (sr.url) {
      citations.push({
        url: sr.url,
        title: sr.title,
        snippet: sr.snippet,
      });
    }
  }

  for (const url of payload.citations ?? []) {
    if (url) {
      citations.push({ url });
    }
  }

  return {
    text,
    citations,
    modelUsed: payload.model ?? process.env.PERPLEXITY_PROBE_MODEL ?? "sonar",
  };
}

export const perplexityVisibilityAdapter: VisibilityProbeAdapter = {
  engine: "perplexity",
  requiredProvider: "perplexity",

  async probe(input) {
    const model = process.env.PERPLEXITY_PROBE_MODEL ?? "sonar";
    const started = Date.now();
    const res = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              "Answer concisely and cite the most relevant web sources that answer the user's buying question.",
          },
          { role: "user", content: input.prompt },
        ],
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(
        `Perplexity API error (${res.status}): ${sanitizeUpstreamError(errText)}`
      );
    }

    const data = (await res.json()) as PerplexityResponsePayload;
    const parsed = parsePerplexityPayload(data);
    const costMicrocents = estimatePerplexityProbeCostMicrocents(
      data,
      parsed.modelUsed
    );

    return analyzeProbeAnswer({
      engine: "perplexity",
      modelUsed: parsed.modelUsed,
      rawAnswer: parsed.text,
      citations: parsed.citations,
      brandName: input.brandName,
      brandDomain: input.brandDomain,
      brandAliases: input.brandAliases,
      competitors: input.competitors,
      latencyMs: Date.now() - started,
      costMicrocents,
    });
  },
};
