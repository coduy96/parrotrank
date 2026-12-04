import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateSiteSnapshot,
  extractJsonLdTypes,
  findBlockedAiBots,
  runTechnicalAeoAudit,
} from "./technical.js";
import { SafeFetchError } from "../security/safe-fetch.js";

test("findBlockedAiBots detects disallowed LLM crawlers in robots.txt", () => {
  const robots = `
User-agent: GPTBot
Disallow: /

User-agent: PerplexityBot
Allow: /
`;
  const blocked = findBlockedAiBots(robots);
  assert.deepEqual(blocked, ["GPTBot"]);
});

test("extractJsonLdTypes parses @type and @graph schemas", () => {
  const html = `
<html><head>
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"Acme"},{"@type":"SoftwareApplication","name":"Acme App"}]}
</script>
</head></html>`;
  const types = extractJsonLdTypes(html);
  assert.ok(types.includes("Organization"));
  assert.ok(types.includes("SoftwareApplication"));
});

test("evaluateSiteSnapshot computes AEO score and generates patches when missing llms.txt & JSON-LD", () => {
  const report = evaluateSiteSnapshot({
    domain: "acme.io",
    brandName: "Acme",
    llmsTxt: { ok: false, status: 404, body: "Not Found" },
    llmsFullTxt: { ok: false, status: 404, body: "" },
    robotsTxt: { ok: true, status: 200, body: "User-agent: GPTBot\nDisallow: /\n" },
    homepage: {
      ok: true,
      status: 200,
      html: `<html><head><title>Acme</title><meta name="description" content="Acme is the fastest workflow platform for teams."><link rel="canonical" href="https://acme.io"></head></html>`,
    },
    sitemapXml: { ok: true, status: 200, body: "<url><loc>https://acme.io/vs-competitor</loc></url>" },
  });

  assert.equal(report.score, 25); // 15 SSR meta+canonical + 10 comparison pages
  assert.equal(report.suggestedPatches.length, 3); // llms.txt + robots.txt + json-ld
  assert.ok(report.blockedAiBots.includes("GPTBot"));
});

test("runTechnicalAeoAudit blocks private, loopback, and metadata domains upfront", async () => {
  for (const domain of [
    "127.0.0.1",
    "localhost",
    "169.254.169.254",
    "metadata.google.internal",
  ]) {
    await assert.rejects(
      () => runTechnicalAeoAudit({ domain, brandName: "Test" }),
      (err: unknown) =>
        err instanceof SafeFetchError && err.code === "PRIVATE_HOST"
    );
  }
});
