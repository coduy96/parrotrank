import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateOpportunityScore,
  classifyCitationSource,
  createProjectSchema,
  detectAiBot,
  getParrotRankMode,
  getPlanLimits,
} from "./index.js";

test("mode resolution defaults to self_hosted and switches cleanly to cloud", () => {
  assert.equal(getParrotRankMode(undefined), "self_hosted");
  assert.equal(getParrotRankMode("self_hosted"), "self_hosted");
  assert.equal(getParrotRankMode("cloud"), "cloud");
});

test("plan limits reflect ParrotRank 2.0 subscription tiers", () => {
  const starter = getPlanLimits("starter");
  const growth = getPlanLimits("growth");
  const agency = getPlanLimits("agency");

  assert.equal(starter.priceMonthlyUsd, 39);
  assert.equal(starter.trialDays, 7);
  assert.equal(growth.priceMonthlyUsd, 99);
  assert.equal(growth.offsiteCitationRadar, true);
  assert.equal(agency.maxDomains, 20);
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

test("createProjectSchema normalizes domain input", () => {
  const parsed = createProjectSchema.parse({
    name: "Acme SaaS",
    domain: "https://Acme.io/pricing",
    brandName: "Acme",
  });
  assert.equal(parsed.domain, "acme.io");
});
