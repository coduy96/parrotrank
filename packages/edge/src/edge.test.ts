import test from "node:test";
import assert from "node:assert/strict";
import {
  createParrotRankNextMiddleware,
  DEFAULT_API_BASE_URL,
  detectAiCrawler,
  sanitizeUserAgent,
  withParrotRankCloudflareWorker,
} from "./index.js";

test("detectAiCrawler identifies LLM bots accurately", () => {
  assert.equal(detectAiCrawler("Mozilla/5.0 (compatible; GPTBot/1.2)"), "GPTBot");
  assert.equal(detectAiCrawler("ClaudeBot/1.0"), "ClaudeBot");
  assert.equal(detectAiCrawler("Mozilla/5.0 Safari/605.1.15"), null);
});

test("sanitizeUserAgent strips CR/LF/control chars and caps length at 256", () => {
  assert.equal(
    sanitizeUserAgent("PerplexityBot/1.0\r\nX-Injected: evil\nbar"),
    "PerplexityBot/1.0 X-Injected: evil bar"
  );
  const longUa = "A".repeat(400);
  assert.equal(sanitizeUserAgent(longUa).length, 256);
  assert.equal(DEFAULT_API_BASE_URL, "https://parrotrank.com");
});

test("Next.js middleware proxies /llms.txt with nosniff, timeout signal, and sanitized UA", async () => {
  const calls: Array<{ url: string; headers?: HeadersInit; hasSignal: boolean }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      headers: init?.headers,
      hasSignal: Boolean(init?.signal),
    });
    return new Response("# Demo Brand\n", { status: 200 });
  };

  const mw = createParrotRankNextMiddleware({
    projectSlug: "acme-1234",
    ingestToken: "pr_edge_test",
    fetchImpl: fakeFetch,
  });

  const res = await mw(
    new Request("https://acme.io/llms.txt", {
      headers: { "User-Agent": "PerplexityBot/1.0" },
    })
  );

  assert.ok(res);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(await res.text(), "# Demo Brand\n");
  assert.equal(calls[0]?.url, "https://parrotrank.com/h/acme-1234/llms.txt");
  assert.equal(calls[0]?.hasSignal, true);
});

test("Next.js middleware falls through cleanly when /llms.txt upstream fails or times out", async () => {
  const failingFetch: typeof fetch = async () => {
    throw new Error("upstream timeout");
  };

  let nextCalled = false;
  const mw = createParrotRankNextMiddleware(
    {
      projectSlug: "acme-1234",
      ingestToken: "pr_edge_test",
      fetchImpl: failingFetch,
    },
    () => {
      nextCalled = true;
      return new Response("origin fallback", { status: 200 });
    }
  );

  const res = await mw(new Request("https://acme.io/llms.txt"));
  assert.equal(nextCalled, true);
  assert.ok(res);
  assert.equal(await res.text(), "origin fallback");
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
