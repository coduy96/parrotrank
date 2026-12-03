import test from "node:test";
import assert from "node:assert/strict";
import { generateComparisonPage } from "./comparison.js";

test("generateComparisonPage builds structured MDX with Brand Memory, FAQ JSON-LD, and do_not_say guardrails", async () => {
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
    ],
    llmProvider: null,
  });

  assert.equal(result.generationMode, "template");
  assert.equal(result.filePath, "content/compare/parrotrank-vs-rankspot.mdx");
  assert.match(result.markdownContent, /# ParrotRank vs RankSpot/);
  assert.match(result.markdownContent, /FAQPage/);
  assert.match(result.markdownContent, /Zero hidden API markups/);
  assert.doesNotMatch(result.markdownContent, /legacy workflow/i);
  assert.match(result.unifiedDiff, /^\-\-\- \/dev\/null/m);
  assert.match(result.unifiedDiff, /^\+\+\+ b\/content\/compare\/parrotrank-vs-rankspot\.mdx/m);
});
