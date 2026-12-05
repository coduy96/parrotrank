import type { ProbeCitation, VisibilityProbeAdapter } from "../providers.js";
import { sanitizeUpstreamError } from "../security/url-safety.js";
import { analyzeProbeAnswer } from "./analyzer.js";

interface DataForSeoPayload {
  status_code?: number;
  status_message?: string;
  tasks?: Array<{
    status_code?: number;
    status_message?: string;
    cost?: number;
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
  answerBox?: {
    snippet?: string;
    answer?: string;
    list?: string[];
    title?: string;
    link?: string;
  };
  knowledgeGraph?: {
    title?: string;
    type?: string;
    description?: string;
    website?: string;
  };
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

  if (payload.answerBox) {
    const { title, answer, snippet, list, link } = payload.answerBox;
    const boxLines = [title, answer];
    if (snippet && snippet !== answer) {
      boxLines.push(snippet);
    }
    if (Array.isArray(list) && list.length > 0) {
      boxLines.push(list.filter(Boolean).join("; "));
    }
    const cleanBox = boxLines.filter(Boolean).join(" — ").trim();
    if (cleanBox) {
      textParts.push(cleanBox);
    }
    if (link) {
      citations.push({
        url: link,
        title,
        snippet: snippet ?? answer ?? list?.join("; "),
      });
    }
  }

  if (payload.knowledgeGraph) {
    const { title, description, website } = payload.knowledgeGraph;
    const kgSummary = [title, description].filter(Boolean).join(" — ").trim();
    if (kgSummary) {
      textParts.push(kgSummary);
    }
    if (website) {
      citations.push({
        url: website,
        title,
        snippet: description,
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
    if (typeof data.status_code === "number" && data.status_code !== 20000) {
      throw new Error(
        `DataForSEO API error (${data.status_code}): ${sanitizeUpstreamError(data.status_message ?? "Request rejected")}`
      );
    }
    const firstTask = data.tasks?.[0];
    if (
      firstTask &&
      typeof firstTask.status_code === "number" &&
      firstTask.status_code !== 20000
    ) {
      throw new Error(
        `DataForSEO task error (${firstTask.status_code}): ${sanitizeUpstreamError(firstTask.status_message ?? "Task rejected")}`
      );
    }

    const parsed = parseDataForSeoAioPayload(data);
    const taskCostUsd = firstTask?.cost;
    const costMicrocents =
      typeof taskCostUsd === "number" &&
      Number.isFinite(taskCostUsd) &&
      taskCostUsd > 0
        ? Math.max(1, Math.round(taskCostUsd * 100_000))
        : 400;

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
      costMicrocents,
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

interface FirecrawlSearchItem {
  url?: string;
  title?: string;
  description?: string;
  snippet?: string;
}

interface FirecrawlSearchPayload {
  success?: boolean;
  error?: string;
  data?:
    | FirecrawlSearchItem[]
    | {
        web?: FirecrawlSearchItem[];
        news?: FirecrawlSearchItem[];
      };
}

/** Extracts text snippets and deduplicated citations from a Firecrawl v2/v1 search payload. */
export function parseFirecrawlSearchPayload(payload: FirecrawlSearchPayload): {
  text: string;
  citations: ProbeCitation[];
} {
  const rawItems = Array.isArray(payload.data)
    ? payload.data
    : [...(payload.data?.web ?? []), ...(payload.data?.news ?? [])];

  const textParts: string[] = [];
  const citations: ProbeCitation[] = [];
  const seenUrls = new Set<string>();

  for (const item of rawItems) {
    if (citations.length >= 10) break;
    const summary = item.description ?? item.snippet;
    if (item.url && !seenUrls.has(item.url)) {
      seenUrls.add(item.url);
      citations.push({
        url: item.url,
        title: item.title,
        snippet: summary,
      });
    }
    if (item.title || summary) {
      textParts.push(`${item.title ?? ""} — ${summary ?? ""}`.trim());
    }
  }

  return { text: textParts.join("\n"), citations };
}

export const googleFirecrawlSearchAdapter: VisibilityProbeAdapter = {
  engine: "google_aio",
  requiredProvider: "firecrawl",

  async probe(input) {
    const started = Date.now();
    const res = await fetch("https://api.firecrawl.dev/v2/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.apiKey.trim()}`,
      },
      // Omit scrapeOptions so each 10-result search uses only 2 base credits (~$0.0076 / 800 microcents).
      body: JSON.stringify({ query: input.prompt, limit: 10 }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(
        `Firecrawl Search error (${res.status}): ${sanitizeUpstreamError(errText)}`
      );
    }

    const data = (await res.json()) as FirecrawlSearchPayload;
    if (data.success === false) {
      throw new Error(
        `Firecrawl Search error: ${sanitizeUpstreamError(data.error ?? "Search failed")}`
      );
    }

    const parsed = parseFirecrawlSearchPayload(data);

    return analyzeProbeAnswer({
      engine: "google_aio",
      modelUsed: "google-serp-firecrawl",
      rawAnswer: parsed.text,
      citations: parsed.citations,
      brandName: input.brandName,
      brandDomain: input.brandDomain,
      brandAliases: input.brandAliases,
      competitors: input.competitors,
      latencyMs: Date.now() - started,
      costMicrocents: 800,
    });
  },
};
