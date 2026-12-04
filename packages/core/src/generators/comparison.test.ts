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
