import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { createApp, resolveCorsOrigins } from "../app.js";
import {
  createCsrfOriginGuard,
  createRateLimiter,
  getClientIp,
  securityHeaders,
} from "./security.js";

test("createRateLimiter allows up to max requests and returns 429 afterwards", async () => {
  const app = new Hono();
  app.use("*", securityHeaders());
  app.use(
    "/limited/*",
    createRateLimiter({ keyPrefix: "test", max: 2, windowMs: 60_000 })
  );
  app.get("/limited/ping", (c) => c.json({ ok: true }));

  const reqHeaders = { "x-forwarded-for": "203.0.113.10" };
  const r1 = await app.request("/limited/ping", { headers: reqHeaders });
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get("x-ratelimit-remaining"), "1");
  assert.equal(r1.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r1.headers.get("x-frame-options"), "DENY");
  assert.equal(r1.headers.get("x-parrotrank-mode"), null);

  const r2 = await app.request("/limited/ping", { headers: reqHeaders });
  assert.equal(r2.status, 200);
  assert.equal(r2.headers.get("x-ratelimit-remaining"), "0");

  const r3 = await app.request("/limited/ping", { headers: reqHeaders });
  assert.equal(r3.status, 429);
  assert.ok(Number(r3.headers.get("retry-after")) >= 1);

  // Different IP gets its own independent bucket
  const r4 = await app.request("/limited/ping", {
    headers: { "x-forwarded-for": "203.0.113.11" },
  });
  assert.equal(r4.status, 200);
});

test("getClientIp ignores spoofed CF-Connecting-IP unless TRUST_CLOUDFLARE=1", async () => {
  const prevTrust = process.env.TRUST_CLOUDFLARE;
  delete process.env.TRUST_CLOUDFLARE;

  try {
    const app = new Hono();
    app.get("/ip", (c) => c.json({ ip: getClientIp(c) }));

    // Spoofed CF-Connecting-IP ignored; X-Real-IP trusted
    const r1 = await app.request("/ip", {
      headers: {
        "cf-connecting-ip": "1.1.1.1",
        "x-real-ip": "203.0.113.50",
        "x-forwarded-for": "8.8.8.8, 198.51.100.7",
      },
    });
    assert.deepEqual(await r1.json(), { ip: "203.0.113.50" });

    // Without X-Real-IP, uses rightmost valid IP in X-Forwarded-For (not leftmost spoofed IP)
    const r2 = await app.request("/ip", {
      headers: {
        "cf-connecting-ip": "1.1.1.1",
        "x-forwarded-for": "9.9.9.9, 198.51.100.42",
      },
    });
    assert.deepEqual(await r2.json(), { ip: "198.51.100.42" });

    // Skips invalid trailing entries in X-Forwarded-For
    const r3 = await app.request("/ip", {
      headers: {
        "x-forwarded-for": "9.9.9.9, 198.51.100.88, not-an-ip",
      },
    });
    assert.deepEqual(await r3.json(), { ip: "198.51.100.88" });

    // Spoofed CF-Connecting-IP alone falls back to 127.0.0.1
    const r4 = await app.request("/ip", {
      headers: { "cf-connecting-ip": "1.1.1.1" },
    });
    assert.deepEqual(await r4.json(), { ip: "127.0.0.1" });

    // When TRUST_CLOUDFLARE=1, CF-Connecting-IP takes precedence
    process.env.TRUST_CLOUDFLARE = "1";
    const r5 = await app.request("/ip", {
      headers: {
        "cf-connecting-ip": "2001:db8::42",
        "x-real-ip": "10.0.0.5",
        "x-forwarded-for": "198.51.100.42",
      },
    });
    assert.deepEqual(await r5.json(), { ip: "2001:db8::42" });
  } finally {
    if (prevTrust === undefined) {
      delete process.env.TRUST_CLOUDFLARE;
    } else {
      process.env.TRUST_CLOUDFLARE = prevTrust;
    }
  }
});

test("securityHeaders adds HSTS in production and omits X-ParrotRank-Mode", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    const app = new Hono();
    app.use("*", securityHeaders());
    app.get("/check", (c) => c.json({ ok: true }));

    process.env.NODE_ENV = "production";
    const prodRes = await app.request("/check");
    assert.equal(
      prodRes.headers.get("strict-transport-security"),
      "max-age=31536000; includeSubDomains"
    );
    assert.equal(prodRes.headers.get("x-parrotrank-mode"), null);

    process.env.NODE_ENV = "development";
    const devRes = await app.request("/check");
    assert.equal(devRes.headers.get("strict-transport-security"), null);
    assert.equal(devRes.headers.get("x-parrotrank-mode"), null);
  } finally {
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevNodeEnv;
    }
  }
});

test("createCsrfOriginGuard blocks cross-site cookie mutations and allows same-origin or Bearer requests", async () => {
  const app = new Hono();
  app.use(
    "*",
    createCsrfOriginGuard(() => ["https://parrotrank.com"])
  );
  app.post("/mutate", (c) => c.json({ ok: true }));
  app.get("/read", (c) => c.json({ ok: true }));

  // Safe GET passes with cookies and no Origin
  const getRes = await app.request("/read", {
    headers: { cookie: "better-auth.session_token=abc" },
  });
  assert.equal(getRes.status, 200);

  // Cross-origin POST with session cookie is blocked
  const badOrigin = await app.request("/mutate", {
    method: "POST",
    headers: {
      cookie: "better-auth.session_token=abc",
      origin: "https://evil.example",
    },
  });
  assert.equal(badOrigin.status, 403);

  // Sec-Fetch-Site: cross-site is blocked even with allowed Origin
  const crossSite = await app.request("/mutate", {
    method: "POST",
    headers: {
      cookie: "better-auth.session_token=abc",
      origin: "https://parrotrank.com",
      "sec-fetch-site": "cross-site",
    },
  });
  assert.equal(crossSite.status, 403);

  // Missing Origin and Referer with cookie is blocked
  const missingOrigin = await app.request("/mutate", {
    method: "POST",
    headers: { cookie: "better-auth.session_token=abc" },
  });
  assert.equal(missingOrigin.status, 403);

  // Allowed Origin with cookie passes
  const goodOrigin = await app.request("/mutate", {
    method: "POST",
    headers: {
      cookie: "better-auth.session_token=abc",
      origin: "https://parrotrank.com",
      "sec-fetch-site": "same-origin",
    },
  });
  assert.equal(goodOrigin.status, 200);

  // Allowed Referer fallback with cookie passes
  const goodReferer = await app.request("/mutate", {
    method: "POST",
    headers: {
      cookie: "better-auth.session_token=abc",
      referer: "https://parrotrank.com/oauth/consent",
    },
  });
  assert.equal(goodReferer.status, 200);

  // Bearer token auth bypasses cookie CSRF check
  const bearerReq = await app.request("/mutate", {
    method: "POST",
    headers: {
      authorization: "Bearer pr_oat_example",
      origin: "https://client.example",
    },
  });
  assert.equal(bearerReq.status, 200);

  // Non-cookie request passes (route auth handles 401)
  const noCookieReq = await app.request("/mutate", {
    method: "POST",
  });
  assert.equal(noCookieReq.status, 200);
});

test("resolveCorsOrigins omits http://localhost:3000 in production", () => {
  const prodOrigins = resolveCorsOrigins({
    NODE_ENV: "production",
    NEXT_PUBLIC_APP_URL: "https://parrotrank.com/",
  });
  assert.deepEqual(prodOrigins, ["https://parrotrank.com"]);
  assert.equal(prodOrigins.includes("http://localhost:3000"), false);

  const devOrigins = resolveCorsOrigins({
    NODE_ENV: "development",
    NEXT_PUBLIC_APP_URL: "https://staging.parrotrank.com",
  });
  assert.equal(devOrigins.includes("http://localhost:3000"), true);
  assert.equal(devOrigins.includes("https://staging.parrotrank.com"), true);
});

test("createApp enforces 256KB default bodyLimit and 1MB limit on PATCH /v1/projects/*", async () => {
  const app = createApp();
  const payload300Kb = JSON.stringify({ data: "a".repeat(300 * 1024) });
  const payload1100Kb = JSON.stringify({ data: "a".repeat(1100 * 1024) });

  // >256KB rejected on /webhooks/polar, /oauth/register, /mcp
  const webhookRes = await app.request("/webhooks/polar", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: payload300Kb,
  });
  assert.equal(webhookRes.status, 413);

  const registerRes = await app.request("/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: payload300Kb,
  });
  assert.equal(registerRes.status, 413);

  const mcpRes = await app.request("/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: payload300Kb,
  });
  assert.equal(mcpRes.status, 413);

  // >1MB rejected on PATCH /v1/projects/:id
  const oversizedPatch = await app.request("/v1/projects/test-id", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: payload1100Kb,
  });
  assert.equal(oversizedPatch.status, 413);

  // 300KB allowed past bodyLimit on PATCH /v1/projects/:id (reaches CSRF guard -> 403, not 413)
  const allowedPatch = await app.request("/v1/projects/test-id", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      cookie: "better-auth.session_token=abc",
      origin: "https://evil.example",
    },
    body: payload300Kb,
  });
  assert.equal(allowedPatch.status, 403);
});

test("GET /health minimizes public metadata and is rate-limited", async () => {
  const app = createApp();
  const res = await app.request("/health", {
    headers: { "x-real-ip": "198.51.100.200" },
  });
  assert.ok(res.status === 200 || res.status === 503);
  assert.equal(res.headers.get("x-ratelimit-limit"), "60");
  assert.equal(res.headers.get("x-parrotrank-mode"), null);
  assert.equal(res.headers.get("cache-control"), "no-store");

  const body = (await res.json()) as Record<string, unknown>;
  assert.deepEqual(Object.keys(body).sort(), ["status", "timestamp"]);
  assert.equal("providersConfigured" in body, false);
  assert.equal("githubAppReady" in body, false);
  assert.equal("billing" in body, false);
  assert.equal("mode" in body, false);
  assert.equal("uptimeSeconds" in body, false);
});

test("CORS preflight caches Access-Control-Max-Age for 24h", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  try {
    const app = createApp();
    const res = await app.request("/health", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "GET",
      },
    });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get("access-control-max-age"), "86400");
  } finally {
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevNodeEnv;
    }
  }
});
