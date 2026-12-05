import { usdToMicrocents } from "../config.js";
import type { ProbeCitation, VisibilityProbeAdapter } from "../providers.js";
import { sanitizeUpstreamError } from "../security/url-safety.js";
import { analyzeProbeAnswer } from "./analyzer.js";

export interface AnthropicMessagePayload {
  model?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    server_tool_use?: {
      web_search_requests?: number;
    };
  };
  content?: Array<{
    type?: string;
    name?: string;
    text?: string;
    citations?: Array<{
      url?: string;
      title?: string;
      cited_text?: string;
    }>;
    content?: Array<{
      type?: string;
      url?: string;
      title?: string;
    }>;
  }>;
}

export const DEFAULT_ANTHROPIC_PROBE_MODEL = "claude-haiku-5-5";
const ANTHROPIC_WEB_SEARCH_USD_PER_CALL = 0.01; // $10 / 1,000 web searches
const ANTHROPIC_PROBE_FALLBACK_FLOOR_USD = 0.025; // Safe floor when usage missing

function isClaude5Model(model: string): boolean {
  return /^claude-(?:haiku|sonnet|opus|fable)-5/i.test(model);
}

function getAnthropicTokenRatesPerMillion(model: string): {
  inputUsd: number;
  outputUsd: number;
} {
  const m = model.toLowerCase();
  if (m.includes("haiku-5")) return { inputUsd: 0.1, outputUsd: 0.5 };
  if (m.includes("haiku")) return { inputUsd: 1.0, outputUsd: 5.0 };
  if (m.includes("fable")) return { inputUsd: 8.0, outputUsd: 40.0 };
  if (m.includes("opus")) return { inputUsd: 15.0, outputUsd: 75.0 };
  if (m.includes("sonnet-5")) return { inputUsd: 2.0, outputUsd: 10.0 };
  if (m.includes("sonnet")) return { inputUsd: 3.0, outputUsd: 15.0 };
  return { inputUsd: 3.0, outputUsd: 15.0 };
}

export function estimateAnthropicProbeCostMicrocents(
  payload: AnthropicMessagePayload,
  modelUsed: string
): number {
  const contentBlocks = payload.content ?? [];
  const countedToolResults = contentBlocks.filter(
    (b) => b.type === "web_search_tool_result"
  ).length;
  const countedToolCalls = contentBlocks.filter(
    (b) => b.type === "server_tool_use" && b.name === "web_search"
  ).length;
  const reportedSearches = payload.usage?.server_tool_use?.web_search_requests;
  const searchCalls =
    typeof reportedSearches === "number" && Number.isFinite(reportedSearches)
      ? Math.max(0, reportedSearches)
      : Math.max(countedToolResults, countedToolCalls);

  const inputTokens = payload.usage?.input_tokens ?? 0;
  const outputTokens = payload.usage?.output_tokens ?? 0;
  const hasUsage =
    typeof payload.usage?.input_tokens === "number" ||
    typeof payload.usage?.output_tokens === "number";

  if (!hasUsage) {
    const floorUsd = Math.max(
      ANTHROPIC_PROBE_FALLBACK_FLOOR_USD,
      searchCalls * ANTHROPIC_WEB_SEARCH_USD_PER_CALL + 0.005
    );
    return usdToMicrocents(floorUsd);
  }

  const rates = getAnthropicTokenRatesPerMillion(modelUsed);
  const tokenUsd =
    (Math.max(0, inputTokens) * rates.inputUsd +
      Math.max(0, outputTokens) * rates.outputUsd) /
    1_000_000;
  const searchUsd = searchCalls * ANTHROPIC_WEB_SEARCH_USD_PER_CALL;

  return Math.max(1, usdToMicrocents(tokenUsd + searchUsd));
}

export function parseAnthropicPayload(payload: AnthropicMessagePayload): {
  text: string;
  citations: ProbeCitation[];
  modelUsed: string;
} {
  const textParts: string[] = [];
  const citations: ProbeCitation[] = [];

  for (const block of payload.content ?? []) {
    if (block.type === "text" && block.text) {
      textParts.push(block.text.trim());
      for (const c of block.citations ?? []) {
        if (c.url) {
          citations.push({
            url: c.url,
            title: c.title,
            snippet: c.cited_text,
          });
        }
      }
    }
    if (block.type === "web_search_tool_result") {
      for (const item of block.content ?? []) {
        if (item.url) {
          citations.push({
            url: item.url,
            title: item.title,
          });
        }
      }
    }
  }

  return {
    text: textParts.join("\n\n"),
    citations,
    modelUsed:
      payload.model ??
      (process.env.ANTHROPIC_PROBE_MODEL?.trim() ||
        DEFAULT_ANTHROPIC_PROBE_MODEL),
  };
}

export const anthropicVisibilityAdapter: VisibilityProbeAdapter = {
  engine: "claude",
  requiredProvider: "anthropic",

  async probe(input) {
    const model =
      process.env.ANTHROPIC_PROBE_MODEL?.trim() ||
      DEFAULT_ANTHROPIC_PROBE_MODEL;
    const started = Date.now();
    const requestBody: Record<string, unknown> = {
      model,
      max_tokens: 1536,
      tools: [
        {
          type: "web_search_20250305",
          name: "web_search",
          max_uses: 3,
        },
      ],
      messages: [{ role: "user", content: input.prompt }],
    };
    if (isClaude5Model(model)) {
      // Claude 5.x enables thinking by default, which can consume the token budget before emitting grounded text.
      requestBody.thinking = { type: "disabled" };
    }
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": input.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(45_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(
        `Anthropic API error (${res.status}): ${sanitizeUpstreamError(errText)}`
      );
    }

    const data = (await res.json()) as AnthropicMessagePayload;
    const parsed = parseAnthropicPayload(data);
    const costMicrocents = estimateAnthropicProbeCostMicrocents(
      data,
      parsed.modelUsed
    );

    return analyzeProbeAnswer({
      engine: "claude",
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
