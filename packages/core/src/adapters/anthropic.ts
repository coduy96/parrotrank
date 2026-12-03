import type { ProbeCitation, VisibilityProbeAdapter } from "../providers.js";
import { analyzeProbeAnswer } from "./analyzer.js";

interface AnthropicMessagePayload {
  model?: string;
  content?: Array<{
    type?: string;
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
      process.env.ANTHROPIC_PROBE_MODEL ??
      "claude-haiku-4-5-20251001",
  };
}

export const anthropicVisibilityAdapter: VisibilityProbeAdapter = {
  engine: "claude",
  requiredProvider: "anthropic",

  async probe(input) {
    const model =
      process.env.ANTHROPIC_PROBE_MODEL ?? "claude-haiku-4-5-20251001";
    const started = Date.now();
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": input.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        tools: [
          {
            type: "web_search_20250305",
            name: "web_search",
            max_uses: 3,
          },
        ],
        messages: [{ role: "user", content: input.prompt }],
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`Anthropic API error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as AnthropicMessagePayload;
    const parsed = parseAnthropicPayload(data);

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
      costMicrocents: 400, // ~$0.004 estimated Haiku + web search
    });
  },
};
