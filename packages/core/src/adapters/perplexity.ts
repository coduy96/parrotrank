import type { ProbeCitation, VisibilityProbeAdapter } from "../providers.js";
import { analyzeProbeAnswer } from "./analyzer.js";

interface PerplexityResponsePayload {
  model?: string;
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
      throw new Error(`Perplexity API error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as PerplexityResponsePayload;
    const parsed = parsePerplexityPayload(data);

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
      costMicrocents: 250, // ~$0.0025 estimated Sonar probe
    });
  },
};
