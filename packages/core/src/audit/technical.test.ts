import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateSiteSnapshot,
  extractJsonLdTypes,
  findBlockedAiBots,
  needsFirecrawlFallback,
  runTechnicalAeoAudit,
  scrapeHomepageWithFirecrawl,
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
  const prevFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = (async () => {
    fetchCalled = true;
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  try {
    for (const domain of [
      "127.0.0.1",
      "localhost",
      "169.254.169.254",
      "metadata.google.internal",
    ]) {
      await assert.rejects(
        () =>
          runTechnicalAeoAudit({
            domain,
            brandName: "Test",
            firecrawlApiKey: "fc-should-never-be-sent",
          }),
        (err: unknown) =>
          err instanceof SafeFetchError && err.code === "PRIVATE_HOST"
      );
    }
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("needsFirecrawlFallback triggers for blocked/SPA pages and skips complete SSR HTML", () => {
  assert.equal(
    needsFirecrawlFallback({ ok: false, html: "<html>403 Forbidden</html>" }),
    true
  );
  assert.equal(
    needsFirecrawlFallback({
      ok: true,
      html: `<html><head><title>Acme</title></head><body><div id="root"></div></body></html>`,
    }),
    true
  );
  assert.equal(
    needsFirecrawlFallback({
      ok: true,
      html: `<html><head><title>Acme</title><meta name="description" content="Acme AEO engine"></head><body></body></html>`,
    }),
    false
  );
  assert.equal(
    needsFirecrawlFallback({
      ok: true,
      html: `<html><head><script type="application/ld+json">{"@type":"Organization","name":"Acme"}</script></head></html>`,
    }),
    false
  );
});

test("scrapeHomepageWithFirecrawl posts Bearer request and handles upstream errors gracefully", async () => {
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
          html: "<html><head><title>Rendered SPA</title></head><body>OK</body></html>",
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    const ok = await scrapeHomepageWithFirecrawl(
      "https://spa.example.com",
      "fc-test-key"
    );
    assert.equal(capturedAuth, "Bearer fc-test-key");
    assert.deepEqual(capturedBody, {
      url: "https://spa.example.com",
      formats: ["html"],
    });
    assert.equal(ok.creditConsumed, true);
    assert.ok(ok.html?.includes("Rendered SPA"));

    globalThis.fetch = (async () =>
      new Response("Payment Required: Bearer fc-test-key", {
        status: 402,
      })) as typeof fetch;

    const failed = await scrapeHomepageWithFirecrawl(
      "https://spa.example.com",
      "fc-test-key"
    );
    assert.equal(failed.creditConsumed, false);
    assert.equal(failed.html, null);
  } finally {
    globalThis.fetch = prevFetch;
  }
});
