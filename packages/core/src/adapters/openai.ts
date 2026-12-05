import { usdToMicrocents } from "../config.js";
import type { ProbeCitation, VisibilityProbeAdapter } from "../providers.js";
import { sanitizeUpstreamError } from "../security/url-safety.js";
import { analyzeProbeAnswer } from "./analyzer.js";

export interface OpenAiResponsesPayload {
  model?: string;
  output_text?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
  };
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
      annotations?: Array<{
        type?: string;
        url?: string;
        title?: string;
      }>;
    }>;
  }>;
}

export const DEFAULT_OPENAI_PROBE_MODEL = "gpt-4o-mini";
const OPENAI_WEB_SEARCH_USD_PER_CALL = 0.01; // $10 / 1,000 web_search tool calls
const OPENAI_PROBE_FALLBACK_FLOOR_USD = 0.015; // Safe floor when usage is absent

function getOpenAiTokenRatesPerMillion(model: string): {
  inputUsd: number;
  outputUsd: number;
} {
  const m = model.toLowerCase();
  if (m.includes("gpt-5.4-nano")) return { inputUsd: 0.2, outputUsd: 1.25 };
  if (m.includes("gpt-5.4-mini")) return { inputUsd: 0.75, outputUsd: 4.5 };
  if (m.includes("gpt-5-nano")) return { inputUsd: 0.05, outputUsd: 0.4 };
  if (m.includes("gpt-5-mini")) return { inputUsd: 0.25, outputUsd: 2.0 };
  if (m.includes("gpt-4o-mini")) return { inputUsd: 0.15, outputUsd: 0.6 };
  if (m.includes("gpt-4.1-nano")) return { inputUsd: 0.1, outputUsd: 0.4 };
  if (m.includes("gpt-4.1-mini")) return { inputUsd: 0.4, outputUsd: 1.6 };
  if (m.includes("gpt-4.1")) return { inputUsd: 2.0, outputUsd: 8.0 };
  if (m.includes("gpt-4o")) return { inputUsd: 2.5, outputUsd: 10.0 };
  return { inputUsd: 2.5, outputUsd: 10.0 };
}

export function estimateOpenAiProbeCostMicrocents(
  payload: OpenAiResponsesPayload,
  modelUsed: string
): number {
  const outputItems = payload.output ?? [];
  const explicitSearchCalls = outputItems.filter(
    (item) => item.type === "web_search_call"
  ).length;
  const hasCitations = outputItems.some((item) =>
    (item.content ?? []).some((block) =>
      (block.annotations ?? []).some((a) => a.type === "url_citation" && a.url)
    )
  );
  const searchCalls =
    explicitSearchCalls > 0 ? explicitSearchCalls : hasCitations ? 1 : 0;

  const inputTokens = payload.usage?.input_tokens ?? 0;
  const outputTokens = payload.usage?.output_tokens ?? 0;
  const hasUsage =
    typeof payload.usage?.input_tokens === "number" ||
    typeof payload.usage?.output_tokens === "number";

  if (!hasUsage) {
    const floorUsd = Math.max(
      OPENAI_PROBE_FALLBACK_FLOOR_USD,
      Math.max(1, searchCalls) * OPENAI_WEB_SEARCH_USD_PER_CALL + 0.002
    );
    return usdToMicrocents(floorUsd);
  }

  const rates = getOpenAiTokenRatesPerMillion(modelUsed);
  const tokenUsd =
    (Math.max(0, inputTokens) * rates.inputUsd +
      Math.max(0, outputTokens) * rates.outputUsd) /
    1_000_000;
  const searchUsd = Math.max(1, searchCalls) * OPENAI_WEB_SEARCH_USD_PER_CALL;

  return Math.max(1, usdToMicrocents(tokenUsd + searchUsd));
}

export function parseOpenAiResponsesPayload(payload: OpenAiResponsesPayload): {
  text: string;
  citations: ProbeCitation[];
  modelUsed: string;
} {
  const textParts: string[] = [];
  const citations: ProbeCitation[] = [];

  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    textParts.push(payload.output_text.trim());
  }

  for (const item of payload.output ?? []) {
    for (const block of item.content ?? []) {
      if (
        textParts.length === 0 &&
        typeof block.text === "string" &&
        block.text.trim()
      ) {
        textParts.push(block.text.trim());
      }
      for (const ann of block.annotations ?? []) {
        if (ann.type === "url_citation" && ann.url) {
          citations.push({
            url: ann.url,
            title: ann.title,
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
      (process.env.OPENAI_PROBE_MODEL?.trim() || DEFAULT_OPENAI_PROBE_MODEL),
  };
}

export const openAiVisibilityAdapter: VisibilityProbeAdapter = {
  engine: "chatgpt",
  requiredProvider: "openai",

  async probe(input) {
    const model =
      process.env.OPENAI_PROBE_MODEL?.trim() || DEFAULT_OPENAI_PROBE_MODEL;
    const started = Date.now();
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.apiKey}`,
      },
      body: JSON.stringify({
        model,
        tools: [{ type: "web_search" }],
        input: input.prompt,
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(
        `OpenAI Responses API error (${res.status}): ${sanitizeUpstreamError(errText)}`
      );
    }

    const data = (await res.json()) as OpenAiResponsesPayload;
    const parsed = parseOpenAiResponsesPayload(data);
    const costMicrocents = estimateOpenAiProbeCostMicrocents(
      data,
      parsed.modelUsed
    );

    return analyzeProbeAnswer({
      engine: "chatgpt",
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
