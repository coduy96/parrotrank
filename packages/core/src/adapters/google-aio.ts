import type { ProbeCitation, VisibilityProbeAdapter } from "../providers.js";
import { sanitizeUpstreamError } from "../security/url-safety.js";
import { analyzeProbeAnswer } from "./analyzer.js";

interface DataForSeoPayload {
  tasks?: Array<{
    result?: Array<{
      items?: Array<{
        type?: string;
        markdown?: string;
        text?: string;
        title?: string;
        url?: string;
        description?: string;
        references?: Array<{
          url?: string;
          title?: string;
          text?: string;
        }>;
      }>;
    }>;
  }>;
}

interface SerperPayload {
  answerBox?: { snippet?: string; title?: string; link?: string };
  organic?: Array<{ title?: string; link?: string; snippet?: string }>;
}

export function parseDataForSeoAioPayload(payload: DataForSeoPayload): {
  text: string;
  citations: ProbeCitation[];
} {
  const items = payload.tasks?.[0]?.result?.[0]?.items ?? [];
  const textParts: string[] = [];
  const citations: ProbeCitation[] = [];

  for (const item of items) {
    if (item.type === "ai_overview") {
      if (item.markdown) textParts.push(item.markdown);
      else if (item.text) textParts.push(item.text);
      for (const ref of item.references ?? []) {
        if (ref.url) {
          citations.push({ url: ref.url, title: ref.title, snippet: ref.text });
        }
      }
    } else if (item.type === "organic" && item.url && citations.length < 10) {
      citations.push({
        url: item.url,
        title: item.title,
        snippet: item.description,
      });
      if (textParts.length === 0 && item.title) {
        textParts.push(`${item.title}: ${item.description ?? ""}`.trim());
      }
    }
  }

  return { text: textParts.join("\n\n"), citations };
}

export function parseSerperPayload(payload: SerperPayload): {
  text: string;
  citations: ProbeCitation[];
} {
  const textParts: string[] = [];
  const citations: ProbeCitation[] = [];

  if (payload.answerBox?.snippet) {
    textParts.push(payload.answerBox.snippet);
    if (payload.answerBox.link) {
      citations.push({
        url: payload.answerBox.link,
        title: payload.answerBox.title,
        snippet: payload.answerBox.snippet,
      });
    }
  }

  for (const item of (payload.organic ?? []).slice(0, 10)) {
    if (item.link) {
      citations.push({
        url: item.link,
        title: item.title,
        snippet: item.snippet,
      });
    }
    if (item.title || item.snippet) {
      textParts.push(`${item.title ?? ""} — ${item.snippet ?? ""}`.trim());
    }
  }

  return { text: textParts.join("\n"), citations };
}

export const googleAioDataForSeoAdapter: VisibilityProbeAdapter = {
  engine: "google_aio",
  requiredProvider: "dataforseo",

  async probe(input) {
    const started = Date.now();
    const basicToken = Buffer.from(input.apiKey, "utf8").toString("base64");
    const res = await fetch(
      "https://api.dataforseo.com/v3/serp/google/organic/live/advanced",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${basicToken}`,
        },
        body: JSON.stringify([
          {
            keyword: input.prompt,
            location_code: 2840,
            language_code: "en",
            device: "desktop",
            load_async_ai_overview: true,
          },
        ]),
        signal: AbortSignal.timeout(45_000),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(
        `DataForSEO error (${res.status}): ${sanitizeUpstreamError(errText)}`
      );
    }

    const data = (await res.json()) as DataForSeoPayload;
    const parsed = parseDataForSeoAioPayload(data);

    return analyzeProbeAnswer({
      engine: "google_aio",
      modelUsed: "google-ai-overview-dataforseo",
      rawAnswer: parsed.text,
      citations: parsed.citations,
      brandName: input.brandName,
      brandDomain: input.brandDomain,
      brandAliases: input.brandAliases,
      competitors: input.competitors,
      latencyMs: Date.now() - started,
      costMicrocents: 200,
    });
  },
};

export const googleSerperAdapter: VisibilityProbeAdapter = {
  engine: "google_aio",
  requiredProvider: "serper",

  async probe(input) {
    const started = Date.now();
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": input.apiKey,
      },
      body: JSON.stringify({ q: input.prompt, num: 10 }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(
        `Serper API error (${res.status}): ${sanitizeUpstreamError(errText)}`
      );
    }

    const data = (await res.json()) as SerperPayload;
    const parsed = parseSerperPayload(data);

    return analyzeProbeAnswer({
      engine: "google_aio",
      modelUsed: "google-serp-serper",
      rawAnswer: parsed.text,
      citations: parsed.citations,
      brandName: input.brandName,
      brandDomain: input.brandDomain,
      brandAliases: input.brandAliases,
      competitors: input.competitors,
      latencyMs: Date.now() - started,
      costMicrocents: 100,
    });
  },
};
