import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { createRateLimiter, securityHeaders } from "./security.js";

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
