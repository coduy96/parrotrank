import type { ProbeCitation, VisibilityProbeAdapter } from "../providers.js";
import { analyzeProbeAnswer } from "./analyzer.js";

interface OpenAiResponsesPayload {
  model?: string;
  output_text?: string;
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
      if (textParts.length === 0 && typeof block.text === "string" && block.text.trim()) {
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
    modelUsed: payload.model ?? process.env.OPENAI_PROBE_MODEL ?? "gpt-4o-mini",
  };
}

export const openAiVisibilityAdapter: VisibilityProbeAdapter = {
  engine: "chatgpt",
  requiredProvider: "openai",

  async probe(input) {
    const model = process.env.OPENAI_PROBE_MODEL ?? "gpt-4o-mini";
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
      throw new Error(`OpenAI Responses API error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as OpenAiResponsesPayload;
    const parsed = parseOpenAiResponsesPayload(data);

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
      costMicrocents: 350, // ~$0.0035 estimated grounded probe
    });
  },
};
