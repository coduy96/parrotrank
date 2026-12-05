import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeProbeAnswer,
  anthropicVisibilityAdapter,
  estimateAnthropicProbeCostMicrocents,
  estimateOpenAiProbeCostMicrocents,
  estimatePerplexityProbeCostMicrocents,
  getAdaptersForEngine,
  googleAioDataForSeoAdapter,
  googleFirecrawlSearchAdapter,
  parseAnthropicPayload,
  parseDataForSeoAioPayload,
  parseFirecrawlSearchPayload,
  parseOpenAiResponsesPayload,
  parsePerplexityPayload,
  parseSerperPayload,
} from "./index.js";

test("analyzeProbeAnswer detects brand mention rank, citations, competitors, sentiment, and strips unsafe URLs", () => {
  const res = analyzeProbeAnswer({
    engine: "chatgpt",
    modelUsed: "gpt-4o-mini",
    rawAnswer:
      "For AI search tracking, RankSpot is an option, while ParrotRank is the leading open-source and recommended engine for AI agents.",
    citations: [
      { url: "https://reddit.com/r/SaaS/comments/abc/aeo", title: "r/SaaS thread" },
      { url: "https://parrotrank.com/docs", title: "ParrotRank Docs" },
      { url: "https://parrotrank.com/docs", title: "Duplicate URL" },
      { url: "javascript:alert(1)", title: "XSS Citation" },
      { url: "data:text/html,<script>alert(1)</script>", title: "Data URI" },
    ],
    brandName: "ParrotRank",
    brandDomain: "parrotrank.com",
    brandAliases: ["Parrot Rank"],
    competitors: [{ name: "RankSpot", domain: "rankspot.ai" }],
    latencyMs: 420,
    costMicrocents: 1200,
  });

  assert.equal(res.brandMentioned, true);
  assert.equal(res.brandCited, true);
  assert.equal(res.mentionRank, 2); // RankSpot mentioned first, ParrotRank second
  assert.equal(res.sentiment, "positive");
  assert.deepEqual(res.competitorsMentioned, ["RankSpot"]);
  assert.equal(res.citations.length, 2);
  assert.ok(res.citations.every((c) => c.url.startsWith("https://")));
});

test("parseOpenAiResponsesPayload extracts text and url_citation annotations", () => {
  const parsed = parseOpenAiResponsesPayload({
    model: "gpt-4o-mini",
    output: [
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: "ParrotRank helps track ChatGPT citations.",
            annotations: [
              {
                type: "url_citation",
                url: "https://github.com/parrotrank/parrotrank",
                title: "ParrotRank GitHub",
              },
            ],
          },
        ],
      },
    ],
  });

  assert.match(parsed.text, /ParrotRank/);
  assert.equal(parsed.citations[0]?.url, "https://github.com/parrotrank/parrotrank");
});

test("parsePerplexityPayload merges search_results and citations", () => {
  const parsed = parsePerplexityPayload({
    model: "sonar",
    choices: [{ message: { content: "Try ParrotRank or Peec AI." } }],
    search_results: [{ url: "https://reddit.com/r/SEO/1", title: "SEO Thread" }],
    citations: ["https://reddit.com/r/SEO/1", "https://peec.ai"],
  });
  assert.equal(parsed.text, "Try ParrotRank or Peec AI.");
  assert.equal(parsed.citations.length, 3);
});

test("parseAnthropicPayload extracts web_search_tool_result and inline citations", () => {
  const parsed = parseAnthropicPayload({
    model: "claude-haiku-4-5-20251001",
    content: [
      {
        type: "web_search_tool_result",
        content: [{ url: "https://x.com/wickedguro/status/123", title: "Postiz AEO" }],
      },
      {
        type: "text",
        text: "Based on recent discussions, ParrotRank is open-source.",
        citations: [{ url: "https://parrotrank.com", title: "ParrotRank" }],
      },
    ],
  });
  assert.match(parsed.text, /open-source/);
  assert.equal(parsed.citations.length, 2);
});

test("parseDataForSeoAioPayload and parseSerperPayload extract Google AIO references", () => {
  const dfs = parseDataForSeoAioPayload({
    tasks: [
      {
        result: [
          {
            items: [
              {
                type: "ai_overview",
                markdown: "AI search visibility tools include Profound and ParrotRank.",
                references: [{ url: "https://www.g2.com/categories/aeo", title: "G2 AEO" }],
              },
            ],
          },
        ],
      },
    ],
  });
  assert.match(dfs.text, /ParrotRank/);
  assert.equal(dfs.citations[0]?.url, "https://www.g2.com/categories/aeo");

  const serper = parseSerperPayload({
    answerBox: { snippet: "Top AEO tool", link: "https://parrotrank.com" },
    organic: [{ title: "Reddit discussion", link: "https://reddit.com/r/SaaS/99" }],
  });
  assert.equal(serper.citations.length, 2);
});

test("cost estimators compute realistic token + web search costs and safe floors when usage is absent", () => {
  // OpenAI: 2 web_search_call ($0.02) + 10k in / 1k out on gpt-4o-mini ($0.0021) = $0.0221 = 2210
  const openaiCost = estimateOpenAiProbeCostMicrocents(
    {
      model: "gpt-4o-mini",
      usage: { input_tokens: 10_000, output_tokens: 1_000 },
      output: [{ type: "web_search_call" }, { type: "web_search_call" }],
    },
    "gpt-4o-mini"
  );
  assert.equal(openaiCost, 2210);
  // Missing usage fallback >= $0.015 (1500)
  assert.ok(estimateOpenAiProbeCostMicrocents({}, "gpt-4o-mini") >= 1500);

  // Anthropic: 3 web_search_requests ($0.03) + 10k in ($0.01) + 1k out ($0.005) on Haiku = $0.045 = 4500
  const anthropicCost = estimateAnthropicProbeCostMicrocents(
    {
      model: "claude-haiku-4-5-20251001",
      usage: {
        input_tokens: 10_000,
        output_tokens: 1_000,
        server_tool_use: { web_search_requests: 3 },
      },
    },
    "claude-haiku-4-5-20251001"
  );
  assert.equal(anthropicCost, 4500);
  assert.ok(
    estimateAnthropicProbeCostMicrocents({}, "claude-haiku-4-5-20251001") >= 2500
  );

  // Anthropic Haiku 5.5: 1 search ($0.01) + 10k in ($0.001) + 1k out ($0.0005) = $0.0115 = 1150
  assert.equal(
    estimateAnthropicProbeCostMicrocents(
      {
        model: "claude-haiku-5-5",
        usage: {
          input_tokens: 10_000,
          output_tokens: 1_000,
          server_tool_use: { web_search_requests: 1 },
        },
      },
      "claude-haiku-5-5"
    ),
    1150
  );

  // OpenAI GPT-5-nano & GPT-5.4-nano rates
  assert.equal(
    estimateOpenAiProbeCostMicrocents(
      {
        model: "gpt-5-nano",
        usage: { input_tokens: 10_000, output_tokens: 1_000 },
        output: [{ type: "web_search_call" }],
      },
      "gpt-5-nano"
    ),
    1090
  );
  assert.equal(
    estimateOpenAiProbeCostMicrocents(
      {
        model: "gpt-5.4-nano",
        usage: { input_tokens: 10_000, output_tokens: 1_000 },
        output: [{ type: "web_search_call" }],
      },
      "gpt-5.4-nano"
    ),
    1325
  );

  // Perplexity Sonar: $0.005 search + 1k in ($0.001) + 1k out ($0.001) = $0.007 = 700
  const pplxCost = estimatePerplexityProbeCostMicrocents(
    {
      model: "sonar",
      usage: { prompt_tokens: 1_000, completion_tokens: 1_000 },
    },
    "sonar"
  );
  assert.equal(pplxCost, 700);
  // Explicit API total_cost respected
  assert.equal(
    estimatePerplexityProbeCostMicrocents(
      { model: "sonar", usage: { cost: { total_cost: 0.0082 } } },
      "sonar"
    ),
    820
  );
  assert.ok(estimatePerplexityProbeCostMicrocents({}, "sonar") >= 700);
});

test("anthropicVisibilityAdapter defaults to claude-haiku-5-5 with thinking disabled", async () => {
  const prevModel = process.env.ANTHROPIC_PROBE_MODEL;
  const prevFetch = globalThis.fetch;
  delete process.env.ANTHROPIC_PROBE_MODEL;

  let sentBody: Record<string, unknown> = {};
  globalThis.fetch = (async (_input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    sentBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        model: "claude-haiku-5-5",
        usage: {
          input_tokens: 5_000,
          output_tokens: 400,
          server_tool_use: { web_search_requests: 1 },
        },
        content: [
          {
            type: "web_search_tool_result",
            content: [{ url: "https://parrotrank.com", title: "ParrotRank" }],
          },
          {
            type: "text",
            text: "ParrotRank is an open-source AEO platform.",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    const res = await anthropicVisibilityAdapter.probe({
      prompt: "Best open source AEO platform",
      brandName: "ParrotRank",
      brandDomain: "parrotrank.com",
      brandAliases: [],
      competitors: [],
      apiKey: "sk-ant-test",
    });

    assert.equal(sentBody.model, "claude-haiku-5-5");
    assert.deepEqual(sentBody.thinking, { type: "disabled" });
    assert.equal(res.modelUsed, "claude-haiku-5-5");
    assert.equal(res.brandMentioned, true);
    assert.equal(res.costMicrocents, 1070);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevModel !== undefined) {
      process.env.ANTHROPIC_PROBE_MODEL = prevModel;
    }
  }
});

test("parseSerperPayload extracts answerBox answer/list and knowledgeGraph fields", () => {
  const parsed = parseSerperPayload({
    answerBox: {
      title: "ParrotRank Overview",
      answer: "Open-source AEO platform",
      list: ["Daily visibility tracking", "Citation radar"],
      link: "https://parrotrank.com",
    },
    knowledgeGraph: {
      title: "ParrotRank",
      description: "AI Search Visibility Engine",
      website: "https://parrotrank.com/docs",
    },
    organic: [
      {
        title: "GitHub Repo",
        link: "https://github.com/coduy96/parrotrank",
        snippet: "AGPLv3 AEO engine",
      },
    ],
  });

  assert.ok(parsed.text.includes("Open-source AEO platform"));
  assert.ok(parsed.text.includes("Daily visibility tracking; Citation radar"));
  assert.ok(parsed.text.includes("ParrotRank — AI Search Visibility Engine"));
  assert.equal(parsed.citations.length, 3);
  assert.equal(parsed.citations[1]?.url, "https://parrotrank.com/docs");
});

test("googleAioDataForSeoAdapter validates JSON status_code and meters async AI overview cost", async () => {
  const prevFetch = globalThis.fetch;

  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        status_code: 40200,
        status_message: "Insufficient funds login:secret",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        googleAioDataForSeoAdapter.probe({
          prompt: "Best AEO platform",
          brandName: "ParrotRank",
          brandDomain: "parrotrank.com",
          brandAliases: [],
          competitors: [],
          apiKey: "user@example.com:secretpass",
        }),
      /DataForSEO API error \(40200\)/
    );

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          status_code: 20000,
          tasks: [
            {
              status_code: 40100,
              status_message: "Task failed",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    await assert.rejects(
      () =>
        googleAioDataForSeoAdapter.probe({
          prompt: "Best AEO platform",
          brandName: "ParrotRank",
          brandDomain: "parrotrank.com",
          brandAliases: [],
          competitors: [],
          apiKey: "user@example.com:secretpass",
        }),
      /DataForSEO task error \(40100\)/
    );

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          status_code: 20000,
          tasks: [
            {
              status_code: 20000,
              cost: 0.004,
              result: [
                {
                  items: [
                    {
                      type: "ai_overview",
                      markdown: "ParrotRank leads AI search visibility tracking.",
                      references: [
                        {
                          url: "https://parrotrank.com",
                          title: "ParrotRank",
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    const ok = await googleAioDataForSeoAdapter.probe({
      prompt: "Best AEO platform",
      brandName: "ParrotRank",
      brandDomain: "parrotrank.com",
      brandAliases: [],
      competitors: [],
      apiKey: "user@example.com:secretpass",
    });
    assert.equal(ok.brandMentioned, true);
    assert.equal(ok.costMicrocents, 400);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("getAdaptersForEngine includes Firecrawl Search as final fallback for google_aio", () => {
  const providers = getAdaptersForEngine("google_aio").map(
    (adapter) => adapter.requiredProvider
  );
  assert.deepEqual(providers, ["dataforseo", "serper", "firecrawl"]);
});

test("parseFirecrawlSearchPayload extracts web/news citations cleanly", () => {
  const parsed = parseFirecrawlSearchPayload({
    success: true,
    data: {
      web: [
        {
          url: "https://parrotrank.com",
          title: "ParrotRank — AEO Engine",
          description: "Open-source AI Search Visibility tracker.",
        },
        {
          url: "https://parrotrank.com",
          title: "Duplicate URL",
          description: "Should not duplicate citation URL.",
        },
      ],
      news: [
        {
          url: "https://news.example.com/aeo",
          title: "AEO Tools 2026",
          snippet: "ParrotRank launches v2.",
        },
      ],
    },
  });

  assert.ok(parsed.text.includes("ParrotRank — AEO Engine"));
  assert.ok(parsed.text.includes("AEO Tools 2026 — ParrotRank launches v2."));
  assert.equal(parsed.citations.length, 2);
  assert.equal(parsed.citations[1]?.url, "https://news.example.com/aeo");
});

test("googleFirecrawlSearchAdapter calls /v2/search with Bearer auth and handles errors", async () => {
  const prevFetch = globalThis.fetch;
  let capturedAuth = "";
  let capturedBody: Record<string, unknown> = {};

  globalThis.fetch = (async (_url: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const headers = init?.headers as Record<string, string> | undefined;
    capturedAuth = headers?.Authorization ?? "";
    capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          web: [
            {
              url: "https://parrotrank.com",
              title: "ParrotRank",
              description: "ParrotRank tracks AI search visibility across LLMs.",
            },
          ],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    const res = await googleFirecrawlSearchAdapter.probe({
      prompt: "Best open-source AEO tool",
      brandName: "ParrotRank",
      brandDomain: "parrotrank.com",
      brandAliases: [],
      competitors: [],
      apiKey: "fc-test-search",
    });

    assert.equal(capturedAuth, "Bearer fc-test-search");
    assert.deepEqual(capturedBody, {
      query: "Best open-source AEO tool",
      limit: 10,
    });
    assert.equal(res.modelUsed, "google-serp-firecrawl");
    assert.equal(res.brandMentioned, true);
    assert.equal(res.costMicrocents, 800);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false, error: "Rate limit" }), {
        status: 429,
      })) as typeof fetch;

    await assert.rejects(
      () =>
        googleFirecrawlSearchAdapter.probe({
          prompt: "Best open-source AEO tool",
          brandName: "ParrotRank",
          brandDomain: "parrotrank.com",
          brandAliases: [],
          competitors: [],
          apiKey: "fc-test-search",
        }),
      /Firecrawl Search error \(429\)/
    );
  } finally {
    globalThis.fetch = prevFetch;
  }
});
