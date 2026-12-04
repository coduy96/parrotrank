import test from "node:test";
import assert from "node:assert/strict";
import {
  BotEventDeduplicator,
  createHostedRoutes,
  isOriginAllowedForProjectDomain,
  timingSafeTokenEqual,
} from "./hosted.js";

test("timingSafeTokenEqual matches exact tokens and rejects mismatched or empty values", () => {
  assert.equal(timingSafeTokenEqual("pr_edge_secret123", "pr_edge_secret123"), true);
  assert.equal(timingSafeTokenEqual("pr_edge_secret123", "pr_edge_secret124"), false);
  assert.equal(timingSafeTokenEqual("short", "pr_edge_secret123"), false);
  assert.equal(timingSafeTokenEqual("", "pr_edge_secret123"), false);
  assert.equal(timingSafeTokenEqual(undefined, "pr_edge_secret123"), false);
  assert.equal(timingSafeTokenEqual("pr_edge_secret123", null), false);
});

test("isOriginAllowedForProjectDomain enforces exact domain/subdomain match and blocks spoofing", () => {
  assert.equal(
    isOriginAllowedForProjectDomain("https://acme.com", null, "acme.com"),
    true
  );
  assert.equal(
    isOriginAllowedForProjectDomain("https://docs.acme.com", null, "acme.com"),
    true
  );
  assert.equal(
    isOriginAllowedForProjectDomain("https://www.acme.com", null, "acme.com"),
    true
  );
  assert.equal(
    isOriginAllowedForProjectDomain(null, "https://app.acme.com/pricing", "www.acme.com"),
    true
  );

  // Spoofed/missing/mismatched origins MUST fail
  assert.equal(
    isOriginAllowedForProjectDomain("https://evilacme.com", null, "acme.com"),
    false
  );
  assert.equal(
    isOriginAllowedForProjectDomain("https://acme.com.evil.com", null, "acme.com"),
    false
  );
  assert.equal(
    isOriginAllowedForProjectDomain(null, null, "acme.com"),
    false
  );
  assert.equal(
    isOriginAllowedForProjectDomain("null", "https://acme.com", "acme.com"),
    false
  );
  // Mismatched Origin MUST NOT fall back to Referer
  assert.equal(
    isOriginAllowedForProjectDomain("https://attacker.io", "https://acme.com", "acme.com"),
    false
  );
  assert.equal(
    isOriginAllowedForProjectDomain("javascript:alert(1)", null, "acme.com"),
    false
  );
});

test("BotEventDeduplicator suppresses floods within window and stays bounded at maxEntries", () => {
  const dedupe = new BotEventDeduplicator(3, 15 * 60 * 1000);
  const t0 = 1_000_000;

  assert.equal(dedupe.shouldRecord("p1:1.2.3.4:GPTBot", t0), true);
  assert.equal(dedupe.shouldRecord("p1:1.2.3.4:GPTBot", t0 + 10_000), false);
  assert.equal(dedupe.shouldRecord("p1:1.2.3.4:GPTBot", t0 + 15 * 60 * 1000), true);

  dedupe.shouldRecord("p1:1.2.3.5:GPTBot", t0 + 15 * 60 * 1000);
  dedupe.shouldRecord("p1:1.2.3.6:GPTBot", t0 + 15 * 60 * 1000);
  dedupe.shouldRecord("p1:1.2.3.7:GPTBot", t0 + 15 * 60 * 1000);
  assert.ok(dedupe.size <= 3);
});

test("hosted routes harden /ingest/bot auth & origin, deduplicate /h/:slug/llms.txt bot writes, and set nosniff", async () => {
  const insertedEvents: Array<Record<string, unknown>> = [];

  const mockProject = {
    id: "11111111-2222-4333-8444-555555555555",
    brandName: "Acme",
    domain: "acme.com",
    llmsTxtContent: "# Acme\n\n> Summary\n",
    llmsFullTxtContent: "# Acme Full\n",
    edgeIngestToken: "pr_edge_valid_token_999",
  };

  const mockDb = {
    select() {
      return {
        from() {
          return {
            where() {
              return {
                async limit() {
                  return [mockProject];
                },
              };
            },
          };
        },
      };
    },
    insert() {
      return {
        values(val: Record<string, unknown>) {
          insertedEvents.push(val);
          return Promise.resolve([]);
        },
      };
    },
  };

  const routes = createHostedRoutes({
    getDbFn: () =>
      mockDb as unknown as ReturnType<typeof import("@parrotrank/db").getDb>,
    deduplicator: new BotEventDeduplicator(100, 15 * 60 * 1000),
  });

  // 1. /h/:slug/llms.txt deduplicates repeated GPTBot crawls from same IP and sets nosniff
  for (let i = 0; i < 5; i++) {
    const res = await routes.request("/h/acme/llms.txt", {
      headers: {
        "user-agent": "GPTBot/1.0",
        "x-real-ip": "198.51.100.77",
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  }
  assert.equal(insertedEvents.length, 1);

  // 2. /h/:slug/llms-full.txt sets nosniff
  const fullRes = await routes.request("/h/acme/llms-full.txt");
  assert.equal(fullRes.status, 200);
  assert.equal(fullRes.headers.get("x-content-type-options"), "nosniff");

  // 3. POST /ingest/bot rejects bot_crawl without valid token (401)
  const badCrawl = await routes.request("/ingest/bot", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-parrotrank-token": "pr_edge_wrong",
    },
    body: JSON.stringify({
      projectSlug: "acme",
      eventType: "bot_crawl",
      botOrSource: "GPTBot",
      path: "/pricing",
    }),
  });
  assert.equal(badCrawl.status, 401);

  // 4. POST /ingest/bot accepts bot_crawl with valid token (202)
  const goodCrawl = await routes.request("/ingest/bot", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-parrotrank-token": "pr_edge_valid_token_999",
    },
    body: JSON.stringify({
      projectSlug: "acme",
      eventType: "bot_crawl",
      botOrSource: "GPTBot",
      path: "/pricing",
    }),
  });
  assert.equal(goodCrawl.status, 202);

  // 5. POST /ingest/bot rejects unauthenticated ai_referral from foreign or missing Origin (403)
  const badRef = await routes.request("/ingest/bot", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://evil.example",
    },
    body: JSON.stringify({
      projectSlug: "acme",
      eventType: "ai_referral",
      botOrSource: "chatgpt.com",
      path: "/docs",
    }),
  });
  assert.equal(badRef.status, 403);

  // 6. POST /ingest/bot accepts unauthenticated ai_referral from matching project subdomain (202)
  const goodRef = await routes.request("/ingest/bot", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://docs.acme.com",
    },
    body: JSON.stringify({
      projectSlug: "acme",
      eventType: "ai_referral",
      botOrSource: "chatgpt.com",
      path: "/docs",
    }),
  });
  assert.equal(goodRef.status, 202);

  // 7. GET /p.js sets nosniff, ETag, Cache-Control SWR, returns 304 on matching If-None-Match, and JSON-escapes BETTER_AUTH_URL safely
  const prevUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = 'https://parrotrank.com/"injected';
  try {
    const pjs = await routes.request("/p.js");
    assert.equal(pjs.status, 200);
    assert.equal(pjs.headers.get("x-content-type-options"), "nosniff");
    const pjsEtag = pjs.headers.get("etag");
    assert.ok(pjsEtag && pjsEtag.startsWith('W/"'));
    assert.ok(
      pjs.headers.get("cache-control")?.includes("stale-while-revalidate=604800")
    );
    const body = await pjs.text();
    assert.ok(
      body.includes(
        JSON.stringify('https://parrotrank.com/"injected/ingest/bot')
      )
    );

    const pjs304 = await routes.request("/p.js", {
      headers: { "if-none-match": pjsEtag },
    });
    assert.equal(pjs304.status, 304);
    assert.equal(pjs304.headers.get("etag"), pjsEtag);
  } finally {
    if (prevUrl === undefined) {
      delete process.env.BETTER_AUTH_URL;
    } else {
      process.env.BETTER_AUTH_URL = prevUrl;
    }
  }

  // 8. Conditional GET /h/:slug/llms.txt and /h/:slug/llms-full.txt return 304 on matching ETag
  const llmsRes = await routes.request("/h/acme/llms.txt");
  const llmsEtag = llmsRes.headers.get("etag");
  assert.ok(llmsEtag && llmsEtag.startsWith('W/"'));
  const llms304 = await routes.request("/h/acme/llms.txt", {
    headers: { "if-none-match": llmsEtag },
  });
  assert.equal(llms304.status, 304);

  const fullEtag = fullRes.headers.get("etag");
  assert.ok(fullEtag && fullEtag.startsWith('W/"'));
  const full304 = await routes.request("/h/acme/llms-full.txt", {
    headers: { "if-none-match": fullEtag },
  });
  assert.equal(full304.status, 304);
});
