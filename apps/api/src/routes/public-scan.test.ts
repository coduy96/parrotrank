import test from "node:test";
import assert from "node:assert/strict";
import { SafeFetchError } from "@parrotrank/core";
import {
  classifySafeFetchError,
  createPublicScanRoutes,
  hashClientIp,
} from "./public-scan.js";

test("hashClientIp uses keyed HMAC salt and changes when IP_HASH_SALT changes", () => {
  const prevSalt = process.env.IP_HASH_SALT;
  try {
    process.env.IP_HASH_SALT = "salt-one";
    const h1 = hashClientIp("203.0.113.42");
    process.env.IP_HASH_SALT = "salt-two";
    const h2 = hashClientIp("203.0.113.42");
    assert.equal(h1.length, 32);
    assert.notEqual(h1, h2);
  } finally {
    if (prevSalt === undefined) {
      delete process.env.IP_HASH_SALT;
    } else {
      process.env.IP_HASH_SALT = prevSalt;
    }
  }
});

test("POST /public/scan never invokes Perplexity even when PERPLEXITY_API_KEY is set and returns liveSampleProbe: null", async () => {
  const prevPerplexity = process.env.PERPLEXITY_API_KEY;
  process.env.PERPLEXITY_API_KEY = "pplx-should-never-be-called";

  const origFetch = globalThis.fetch;
  let globalFetchCalled = false;
  globalThis.fetch = (async () => {
    globalFetchCalled = true;
    throw new Error("global fetch must not be called for Perplexity");
  }) as typeof fetch;

  try {
    const reservationId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    let updatedPayload: Record<string, unknown> | null = null;

    const mockTx = {
      async execute() {
        return [];
      },
      select(fields?: Record<string, unknown>) {
        if (fields && "total" in fields) {
          return {
            from() {
              return {
                async where() {
                  return [{ total: 0 }];
                },
              };
            },
          };
        }
        return {
          from() {
            return {
              where() {
                return {
                  orderBy() {
                    return {
                      async limit() {
                        return [];
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
      insert() {
        return {
          values() {
            return {
              async returning() {
                return [{ id: reservationId }];
              },
            };
          },
        };
      },
    };

    const mockDb = {
      select() {
        return {
          from() {
            return {
              where() {
                return {
                  orderBy() {
                    return {
                      async limit() {
                        return [];
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
      async transaction<T>(fn: (tx: typeof mockTx) => Promise<T>): Promise<T> {
        return fn(mockTx);
      },
      update() {
        return {
          set(values: Record<string, unknown>) {
            updatedPayload = values;
            return {
              async where() {
                return [];
              },
            };
          },
        };
      },
    };

    const routes = createPublicScanRoutes({
      getDbFn: () =>
        mockDb as unknown as ReturnType<typeof import("@parrotrank/db").getDb>,
      runAudit: async ({ domain }) => ({
        domain,
        score: 84,
        checks: [
          {
            key: "robots_ai_bots",
            label: "AI Crawlers Allowed",
            passed: true,
            severity: "critical",
            details: "All bots allowed",
          },
        ],
        blockedAiBots: [],
        discoveredJsonLdTypes: ["Organization"],
        suggestedPatches: [],
      }),
    });

    const res = await routes.request("/public/scan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-real-ip": "198.51.100.12",
      },
      body: JSON.stringify({ domain: "example.com", brandName: "Example" }),
    });

    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      cached: boolean;
      score: number;
      liveSampleProbe: unknown;
    };
    assert.equal(json.cached, false);
    assert.equal(json.score, 84);
    assert.equal(json.liveSampleProbe, null);
    assert.equal(globalFetchCalled, false);
    assert.ok(updatedPayload !== null);
  } finally {
    globalThis.fetch = origFetch;
    if (prevPerplexity === undefined) {
      delete process.env.PERPLEXITY_API_KEY;
    } else {
      process.env.PERPLEXITY_API_KEY = prevPerplexity;
    }
  }
});

test("POST /public/scan rejects SSRF / private / internal domains with 400 before touching DB", async () => {
  let dbTouched = false;
  const routes = createPublicScanRoutes({
    getDbFn: () => {
      dbTouched = true;
      throw new Error("DB should not be called for invalid domains");
    },
  });

  for (const badDomain of [
    "127.0.0.1",
    "169.254.169.254",
    "localhost",
    "metadata.google.internal",
    "127.0.0.1:4000",
    "postgres:5432",
    "evil.local",
  ]) {
    const res = await routes.request("/public/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain: badDomain }),
    });
    assert.equal(res.status, 400, `Expected 400 for ${badDomain}`);
  }
  assert.equal(dbTouched, false);
});

test("POST /public/tools/ai-crawlers and /public/tools/json-ld use safePublicFetch and map SafeFetchError cleanly", async () => {
  const routes = createPublicScanRoutes({
    fetchPublic: async (url) => {
      if (url.includes("ssrf-redirect.example")) {
        throw new SafeFetchError("REDIRECT_BLOCKED", "Redirect to 169.254.169.254 blocked");
      }
      if (url.includes("timeout.example")) {
        throw new SafeFetchError("TIMEOUT", "Request timed out");
      }
      if (url.endsWith("/robots.txt")) {
        return {
          ok: true,
          status: 200,
          url,
          finalUrl: url,
          headers: {},
          body: "User-agent: GPTBot\nDisallow: /\n",
          bytesRead: 31,
          truncated: false,
          redirectsFollowed: 0,
        };
      }
      return {
        ok: true,
        status: 200,
        url,
        finalUrl: url,
        headers: {},
        body: '<script type="application/ld+json">{"@type":"Organization"}</script>',
        bytesRead: 68,
        truncated: false,
        redirectsFollowed: 0,
      };
    },
  });

  // SSRF IP rejected at schema validation
  const ipRes = await routes.request("/public/tools/ai-crawlers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: "169.254.169.254" }),
  });
  assert.equal(ipRes.status, 400);

  // Redirect to internal IP blocked -> 400
  const redirRes = await routes.request("/public/tools/ai-crawlers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: "ssrf-redirect.example" }),
  });
  assert.equal(redirRes.status, 400);

  // Timeout -> 502
  const timeoutRes = await routes.request("/public/tools/ai-crawlers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: "timeout.example" }),
  });
  assert.equal(timeoutRes.status, 502);

  // Valid robots.txt fetch
  const okCrawler = await routes.request("/public/tools/ai-crawlers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: "acme.example" }),
  });
  assert.equal(okCrawler.status, 200);
  const crawlerJson = (await okCrawler.json()) as {
    robotsFound: boolean;
    blockedAiBots: string[];
  };
  assert.equal(crawlerJson.robotsFound, true);
  assert.ok(crawlerJson.blockedAiBots.includes("GPTBot"));

  // JSON-LD tool SSRF redirect -> 400
  const jsonLdSsrf = await routes.request("/public/tools/json-ld", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: "ssrf-redirect.example" }),
  });
  assert.equal(jsonLdSsrf.status, 400);

  // JSON-LD tool with raw JSON and empty domain string succeeds without network fetch
  const jsonLdRaw = await routes.request("/public/tools/json-ld", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      domain: "",
      htmlOrJson: '{"@context":"https://schema.org","@type":"Product"}',
    }),
  });
  assert.equal(jsonLdRaw.status, 200);
  const jsonLdData = (await jsonLdRaw.json()) as {
    detectedTypes: string[];
    passed: boolean;
  };
  assert.deepEqual(jsonLdData.detectedTypes, ["Product"]);
  assert.equal(jsonLdData.passed, true);

  assert.equal(
    classifySafeFetchError(new SafeFetchError("MAX_BYTES_EXCEEDED", "too big"))
      .status,
    502
  );
});

test("GET /public/auth-providers exposes only boolean provider availability without secrets", async () => {
  const prevEnv = {
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET,
  };

  try {
    process.env.GOOGLE_CLIENT_ID = "test-google-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-google-secret";
    delete process.env.GITHUB_CLIENT_ID;
    delete process.env.GITHUB_CLIENT_SECRET;

    const routes = createPublicScanRoutes();
    const res = await routes.request("/public/auth-providers");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");

    const body = (await res.json()) as {
      mode: string;
      providers: { google: boolean; github: boolean };
    };
    assert.equal(typeof body.mode, "string");
    assert.deepEqual(body.providers, { google: true, github: false });
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  }
});
