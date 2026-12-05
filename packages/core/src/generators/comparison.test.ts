import test from "node:test";
import assert from "node:assert/strict";
import {
  applyDoNotSayGuardrails,
  generateComparisonPage,
  sanitizeGeneratedMdx,
} from "./comparison.js";

test("generateComparisonPage builds structured MDX with Brand Memory, escaped FAQ JSON-LD, and do_not_say guardrails", async () => {
  const result = await generateComparisonPage({
    brandName: "ParrotRank",
    brandDomain: "parrotrank.com",
    competitorName: "RankSpot",
    competitorDomain: "rankspot.ai",
    pageType: "comparison",
    memories: [
      {
        category: "positioning",
        key: "core",
        content: "Open-source agent-first AI search visibility platform.",
      },
      {
        category: "proof_points",
        key: "margin",
        content: "Zero hidden API markups with BYOK self-hosting.",
      },
      {
        category: "do_not_say",
        key: "banned_word",
        content: "legacy workflow",
      },
    ],
    topCitations: [
      {
        url: "https://reddit.com/r/SaaS/comments/1/aeo",
        sourceType: "reddit",
        pageTitle: "r/SaaS AEO thread",
      },
      {
        url: "javascript:alert(1)",
        sourceType: "other",
        pageTitle: "Malicious link",
      },
    ],
    llmProvider: null,
  });

  assert.equal(result.generationMode, "template");
  assert.equal(result.costMicrocents, 0);
  assert.equal(result.filePath, "content/compare/parrotrank-vs-rankspot.mdx");
  assert.match(result.markdownContent, /# ParrotRank vs RankSpot/);
  assert.match(result.markdownContent, /FAQPage/);
  assert.match(result.markdownContent, /Zero hidden API markups/);
  assert.doesNotMatch(result.markdownContent, /legacy workflow/i);
  assert.doesNotMatch(result.markdownContent, /javascript:/i);
  assert.match(result.unifiedDiff, /^\-\-\- \/dev\/null/m);
  assert.match(
    result.unifiedDiff,
    /^\+\+\+ b\/content\/compare\/parrotrank-vs-rankspot\.mdx/m
  );
});

test("generateComparisonPage prevents JSON-LD </script> breakout and rejects unsafe targetPath", async () => {
  const result = await generateComparisonPage({
    brandName: `Acme</script><script>alert(1)</script>`,
    brandDomain: "acme.io",
    competitorName: `Evil"Competitor\nInjected: true`,
    pageType: "comparison",
    memories: [],
    topCitations: [],
    llmProvider: null,
  });

  // Must not contain raw injected <script> tags (only the single application/ld+json block)
  const scriptTags = result.markdownContent.match(/<script\b[^>]*>/gi) ?? [];
  assert.equal(scriptTags.length, 1);
  assert.match(scriptTags[0]!, /application\/ld\+json/i);
  assert.doesNotMatch(result.markdownContent, /alert\(1\)\<\/script>/i);

  // Reject traversal / dotdir targetPath
  await assert.rejects(
    () =>
      generateComparisonPage({
        brandName: "Acme",
        brandDomain: "acme.io",
        competitorName: "Rival",
        pageType: "comparison",
        targetPath: "../../.github/workflows/pwn.yml",
        memories: [],
        topCitations: [],
        llmProvider: null,
      }),
    /Invalid targetPath/
  );
});

test("sanitizeGeneratedMdx strips unsafe MDX/JS while keeping valid JSON-LD and applyDoNotSayGuardrails redacts", () => {
  const dirtyMdx = [
    `import fs from "node:fs";`,
    `export default function Evil() {}`,
    `<script>alert("xss")</script>`,
    `<div onclick="steal()">Click</div>`,
    `[bad](javascript:alert(1))`,
    `We claim guaranteed #1 ranking every day.`,
    `<script type="application/ld+json">{"@type":"FAQPage","name":"</script><script>pwn()</script>"}</script>`,
  ].join("\n");

  const sanitized = applyDoNotSayGuardrails(sanitizeGeneratedMdx(dirtyMdx), [
    { category: "do_not_say", key: "claims", content: "guaranteed #1 ranking" },
  ]);

  assert.doesNotMatch(sanitized, /import fs/);
  assert.doesNotMatch(sanitized, /export default/);
  assert.doesNotMatch(sanitized, /alert\("xss"\)/);
  assert.doesNotMatch(sanitized, /onclick=/i);
  assert.doesNotMatch(sanitized, /javascript:/i);
  assert.doesNotMatch(sanitized, /guaranteed #1 ranking/i);
  assert.match(sanitized, /\[redacted-by-brand-memory\]/);
  assert.match(sanitized, /application\/ld\+json/);
  assert.match(sanitized, /\\u003c\/script\\u003e/);
});

test("generateComparisonPage defaults Anthropic to claude-sonnet-5-5 and falls back to gpt-4.1-mini when primary fails", async () => {
  const prevAnthropicModel = process.env.ANTHROPIC_WRITER_MODEL;
  const prevOpenAiModel = process.env.OPENAI_WRITER_MODEL;
  const prevFetch = globalThis.fetch;
  delete process.env.ANTHROPIC_WRITER_MODEL;
  delete process.env.OPENAI_WRITER_MODEL;

  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const sampleMdx =
    "# ParrotRank vs Rival\n\n" +
    "ParrotRank delivers full AEO telemetry, visibility tracking, and open-source self-hosting for engineering teams building AI search presence.\n\n" +
    "## Comparison\n\n| Feature | ParrotRank | Rival |\n| --- | --- | --- |\n| Open Source | Yes | No |\n";

  globalThis.fetch = (async (
    input: Parameters<typeof fetch>[0],
    init?: RequestInit
  ) => {
    const url = String(input);
    const parsedBody =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : {};
    calls.push({ url, body: parsedBody });

    if (url.includes("api.anthropic.com")) {
      return new Response(
        JSON.stringify({
          type: "error",
          error: { type: "not_found_error", message: "model unavailable" },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        model: String(parsedBody.model ?? "gpt-4.1-mini"),
        usage: { prompt_tokens: 120, completion_tokens: 80 },
        choices: [{ message: { content: sampleMdx } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    const result = await generateComparisonPage({
      brandName: "ParrotRank",
      brandDomain: "parrotrank.com",
      competitorName: "Rival",
      pageType: "comparison",
      memories: [],
      topCitations: [],
      llmProvider: { provider: "anthropic", apiKey: "sk-ant-test-key" },
      fallbackLlmProvider: { provider: "openai", apiKey: "sk-openai-test-key" },
    });

    assert.equal(calls.length, 2);
    assert.equal(calls[0]?.body.model, "claude-sonnet-5-5");
    assert.equal(calls[1]?.body.model, "gpt-4.1-mini");
    assert.equal(calls[1]?.body.max_tokens, 3000);
    assert.equal(result.generationMode, "llm");
    assert.equal(result.providerUsed, "openai");
    assert.equal(result.modelUsed, "gpt-4.1-mini");
    assert.ok(result.costMicrocents > 0);

    // Reasoning OpenAI models (gpt-5.4-nano) must receive max_completion_tokens instead of max_tokens
    process.env.OPENAI_WRITER_MODEL = "gpt-5.4-nano";
    const reasoningResult = await generateComparisonPage({
      brandName: "ParrotRank",
      brandDomain: "parrotrank.com",
      competitorName: "Rival",
      pageType: "comparison",
      memories: [],
      topCitations: [],
      llmProvider: { provider: "openai", apiKey: "sk-openai-test-key" },
    });
    assert.equal(calls[2]?.body.model, "gpt-5.4-nano");
    assert.equal(calls[2]?.body.max_completion_tokens, 3000);
    assert.equal(calls[2]?.body.max_tokens, undefined);
    assert.equal(calls[2]?.body.reasoning_effort, "none");
    assert.equal(reasoningResult.modelUsed, "gpt-5.4-nano");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevAnthropicModel !== undefined) {
      process.env.ANTHROPIC_WRITER_MODEL = prevAnthropicModel;
    } else {
      delete process.env.ANTHROPIC_WRITER_MODEL;
    }
    if (prevOpenAiModel !== undefined) {
      process.env.OPENAI_WRITER_MODEL = prevOpenAiModel;
    } else {
      delete process.env.OPENAI_WRITER_MODEL;
    }
  }
});
