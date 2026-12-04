import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateOpportunityScore,
  classifyCitationSource,
  createProjectSchema,
  createPromptSchema,
  detectAiBot,
  getCloudDailySpendCapMicrocents,
  getParrotRankMode,
  getPlanLimits,
  getWorkspaceDailySpendCapMicrocents,
  MICROCENTS_PER_USD,
  safeRepoFilePathSchema,
  upsertMemorySchema,
  usdToMicrocents,
} from "./index.js";

test("mode resolution defaults to self_hosted, switches to cloud, and fails closed in production", () => {
  assert.equal(getParrotRankMode(undefined, "development"), "self_hosted");
  assert.equal(getParrotRankMode("self_hosted", "production"), "self_hosted");
  assert.equal(getParrotRankMode("cloud", "production"), "cloud");

  assert.throws(
    () => getParrotRankMode("Cloud", "production"),
    /Invalid PARROTRANK_MODE/
  );
  assert.throws(
    () => getParrotRankMode("saas", "production"),
    /Invalid PARROTRANK_MODE/
  );
});

test("plan limits reflect free tier and ParrotRank 2.0 subscription tiers", () => {
  const free = getPlanLimits("free");
  const selfHosted = getPlanLimits("self_hosted");
  const starter = getPlanLimits("starter");
  const growth = getPlanLimits("growth");
  const agency = getPlanLimits("agency");

  assert.equal(free.maxDomains, 1);
  assert.equal(free.maxDailyPrompts, 0);
  assert.equal(free.monthlyContentGenerations, 0);
  assert.equal(free.offsiteCitationRadar, false);
  assert.equal(free.autonomousWorkflows, false);
  assert.equal(free.platformAiEnabled, false);

  assert.equal(selfHosted.platformAiEnabled, false);
  assert.equal(starter.priceMonthlyUsd, 39);
  assert.equal(starter.trialDays, 7);
  assert.equal(starter.platformAiEnabled, true);
  assert.equal(growth.priceMonthlyUsd, 99);
  assert.equal(growth.offsiteCitationRadar, true);
  assert.equal(growth.platformAiEnabled, true);
  assert.equal(agency.maxDomains, 20);
  assert.equal(agency.platformAiEnabled, true);
});

test("spend cap helpers use consistent microcent units (1 USD = 100,000 units)", () => {
  assert.equal(MICROCENTS_PER_USD, 100_000);
  assert.equal(usdToMicrocents(15), 1_500_000);

  assert.equal(getCloudDailySpendCapMicrocents({}), 1_500_000);
  assert.equal(
    getCloudDailySpendCapMicrocents({ CLOUD_DAILY_SPEND_CAP_USD: "25" }),
    2_500_000
  );
  assert.equal(
    getCloudDailySpendCapMicrocents({ CLOUD_DAILY_SPEND_CAP_USD: "0" }),
    0
  );

  assert.equal(getWorkspaceDailySpendCapMicrocents("free"), 0);
  assert.equal(getWorkspaceDailySpendCapMicrocents("starter"), 200_000);
  assert.equal(getWorkspaceDailySpendCapMicrocents("growth"), 500_000);
  assert.equal(getWorkspaceDailySpendCapMicrocents("agency"), 1_500_000);
});

test("citation classification and opportunity scoring prioritize off-site competitor gaps", () => {
  const src = classifyCitationSource(
    "https://www.reddit.com/r/SaaS/comments/123/best-aeo-tools/",
    "parrotrank.com",
    ["rankspot.ai"]
  );
  assert.equal(src, "reddit");

  const highScore = calculateOpportunityScore({
    sourceType: src,
    citesBrand: false,
    competitorCount: 2,
  });
  assert.equal(highScore, 95);

  const zeroScore = calculateOpportunityScore({
    sourceType: "reddit",
    citesBrand: true,
    competitorCount: 2,
  });
  assert.equal(zeroScore, 0);
});

test("detectAiBot identifies known LLM crawlers", () => {
  assert.equal(
    detectAiBot("Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.2)"),
    "GPTBot"
  );
  assert.equal(detectAiBot("PerplexityBot/1.0"), "PerplexityBot");
  assert.equal(detectAiBot("Mozilla/5.0 Chrome/128.0"), null);
});

test("createProjectSchema normalizes valid public domains and rejects internal/IP hosts", () => {
  const parsed = createProjectSchema.parse({
    name: "Acme SaaS",
    domain: "https://Acme.io/pricing",
    brandName: "Acme",
    githubRepo: "acme-org/website",
  });
  assert.equal(parsed.domain, "acme.io");
  assert.equal(parsed.githubRepo, "acme-org/website");

  for (const badDomain of [
    "127.0.0.1",
    "127.0.0.1:4000",
    "169.254.169.254",
    "localhost",
    "metadata.google.internal",
    "postgres:5432",
    "acme.io:8080",
  ]) {
    assert.throws(
      () =>
        createProjectSchema.parse({
          name: "Bad Project",
          domain: badDomain,
          brandName: "Bad",
        }),
      `Expected domain "${badDomain}" to fail validation`
    );
  }
});

test("createPromptSchema deduplicates engines and caps array size to 4", () => {
  const deduped = createPromptSchema.parse({
    promptText: "Best AEO platform for SaaS?",
    engines: ["chatgpt", "chatgpt", "perplexity"],
  });
  assert.deepEqual(deduped.engines, ["chatgpt", "perplexity"]);

  assert.throws(() =>
    createPromptSchema.parse({
      promptText: "Spam engines prompt",
      engines: ["claude", "claude", "claude", "claude", "claude"],
    })
  );

  assert.throws(() =>
    createPromptSchema.parse({
      promptText: "Empty engines prompt",
      engines: [],
    })
  );
});

test("upsertMemorySchema caps content length at 2000 chars and safeRepoFilePathSchema blocks traversal", () => {
  assert.throws(() =>
    upsertMemorySchema.parse({
      category: "positioning",
      key: "huge",
      content: "x".repeat(2001),
    })
  );

  assert.equal(safeRepoFilePathSchema.safeParse("content/compare/a.mdx").success, true);
  assert.equal(safeRepoFilePathSchema.safeParse("../.github/workflows/pwn.yml").success, false);
});
