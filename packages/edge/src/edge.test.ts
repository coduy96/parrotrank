import test from "node:test";
import assert from "node:assert/strict";
import {
  createParrotRankNextMiddleware,
  detectAiCrawler,
  withParrotRankCloudflareWorker,
} from "./index.js";

test("detectAiCrawler identifies LLM bots accurately", () => {
  assert.equal(detectAiCrawler("Mozilla/5.0 (compatible; GPTBot/1.2)"), "GPTBot");
  assert.equal(detectAiCrawler("ClaudeBot/1.0"), "ClaudeBot");
  assert.equal(detectAiCrawler("Mozilla/5.0 Safari/605.1.15"), null);
});

test("Next.js middleware proxies /llms.txt from ParrotRank hosted endpoint", async () => {
  const calls: string[] = [];
  const fakeFetch: typeof fetch = async (input) => {
    calls.push(String(input));
    return new Response("# Demo Brand\n", { status: 200 });
  };

  const mw = createParrotRankNextMiddleware({
    projectSlug: "acme-1234",
    ingestToken: "pr_edge_test",
    apiBaseUrl: "http://localhost:4000",
    fetchImpl: fakeFetch,
  });

  const res = await mw(
    new Request("https://acme.io/llms.txt", {
      headers: { "User-Agent": "PerplexityBot/1.0" },
    })
  );

  assert.ok(res);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "# Demo Brand\n");
  assert.equal(calls[0], "http://localhost:4000/h/acme-1234/llms.txt");
});

test("Cloudflare worker logs AI bots asynchronously via ctx.waitUntil without blocking origin", async () => {
  const beacons: Array<{ url: string; body: string }> = [];
  const pending: Promise<unknown>[] = [];

  const fakeFetch: typeof fetch = async (input, init) => {
    beacons.push({ url: String(input), body: String(init?.body ?? "") });
    return new Response("ok", { status: 202 });
  };

  const worker = withParrotRankCloudflareWorker(
    {
      projectSlug: "acme-1234",
      ingestToken: "pr_edge_secret",
      apiBaseUrl: "http://localhost:4000",
      fetchImpl: fakeFetch,
    },
    () => new Response("origin-html", { status: 200 })
  );

  const response = await worker.fetch(
    new Request("https://acme.io/pricing", {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; OAI-SearchBot/1.0)" },
    }),
    {},
    { waitUntil: (p) => pending.push(p) }
  );

  assert.equal(await response.text(), "origin-html");
  await Promise.all(pending);
  assert.equal(beacons.length, 1);
  assert.equal(beacons[0]?.url, "http://localhost:4000/ingest/bot");
  assert.match(beacons[0]?.body ?? "", /OAI-SearchBot/);
});
