import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeProbeAnswer,
  estimateAnthropicProbeCostMicrocents,
  estimateOpenAiProbeCostMicrocents,
  estimatePerplexityProbeCostMicrocents,
  parseAnthropicPayload,
  parseDataForSeoAioPayload,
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
