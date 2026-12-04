import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PARROTRANK_BASE_URL,
  encodeProjectId,
  normalizeParrotRankBaseUrl,
  ParrotRank,
  ParrotRankApi,
  ParrotRankTrigger,
} from "./index.js";

test("ParrotRankApi credentials expose https://parrotrank.com default Base URL and Bearer auth", () => {
  const creds = new ParrotRankApi();
  assert.equal(creds.name, "parrotRankApi");
  const baseUrlProp = creds.properties.find((p) => p.name === "baseUrl");
  assert.equal(baseUrlProp?.default, "https://parrotrank.com");
  assert.equal(DEFAULT_PARROTRANK_BASE_URL, "https://parrotrank.com");
  assert.ok(creds.properties.some((p) => p.name === "apiKey"));
});

test("ParrotRank action and trigger nodes define valid n8n descriptors", () => {
  const action = new ParrotRank();
  const trigger = new ParrotRankTrigger();
  assert.equal(action.description.name, "parrotRank");
  assert.equal(trigger.description.polling, true);
});

test("normalizeParrotRankBaseUrl validates http/https schemes and encodeProjectId encodes traversal", () => {
  assert.equal(
    normalizeParrotRankBaseUrl("https://parrotrank.com///"),
    "https://parrotrank.com"
  );
  assert.equal(
    normalizeParrotRankBaseUrl("http://localhost:4000/"),
    "http://localhost:4000"
  );
  assert.throws(
    () => normalizeParrotRankBaseUrl("file:///etc/passwd"),
    /protocol must be http: or https:/i
  );
  assert.throws(
    () => normalizeParrotRankBaseUrl("javascript:alert(1)"),
    /protocol must be http: or https:/i
  );

  assert.equal(encodeProjectId("../../admin"), "..%2F..%2Fadmin");
  assert.throws(() => encodeProjectId("   "), /non-empty projectId/i);
});

test("ParrotRank.execute encodes projectId and attaches timeout signal", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; hasSignal: boolean }> = [];
  globalThis.fetch = (async (input, init) => {
    calls.push({ url: String(input), hasSignal: Boolean(init?.signal) });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const node = new ParrotRank();
    const res = await node.execute.call({
      getInputData: () => [{ json: {} }],
      getCredentials: async () => ({
        baseUrl: "https://parrotrank.com/",
        apiKey: "pr_live_test",
      }),
      getNodeParameter: (name: string) => {
        if (name === "operation") return "sweep";
        if (name === "projectId") return "../../escape/id";
        return "";
      },
    });
    assert.deepEqual(res, [[{ json: { ok: true } }]]);
    assert.equal(calls.length, 1);
    assert.equal(
      calls[0]?.url,
      "https://parrotrank.com/v1/projects/..%2F..%2Fescape%2Fid/jobs/sweep"
    );
    assert.equal(calls[0]?.hasSignal, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("ParrotRankTrigger.poll encodes projectId and attaches timeout signal", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; hasSignal: boolean }> = [];
  globalThis.fetch = (async (input, init) => {
    calls.push({ url: String(input), hasSignal: Boolean(init?.signal) });
    return new Response(JSON.stringify({ citations: [{ id: "c1" }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const trigger = new ParrotRankTrigger();
    const staticData: Record<string, unknown> = {};
    const out = await trigger.poll.call({
      getCredentials: async () => ({
        baseUrl: "https://parrotrank.com",
        apiKey: "pr_live_test",
      }),
      getNodeParameter: (name: string, fallback?: unknown) => {
        if (name === "event") return "citation_gap";
        if (name === "projectId") return "proj/../secret";
        if (name === "minScore") return 80;
        return fallback;
      },
      getWorkflowStaticData: () => staticData,
    });
    assert.deepEqual(out, [[{ json: { id: "c1" } }]]);
    assert.equal(calls.length, 1);
    assert.equal(
      calls[0]?.url,
      "https://parrotrank.com/v1/projects/proj%2F..%2Fsecret/citations?status=open&minScore=80"
    );
    assert.equal(calls[0]?.hasSignal, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
