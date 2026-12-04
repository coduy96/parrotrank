import crypto from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  createStandardWebhookHeaders,
  isPolarDiscountId,
  resolvePolarWebhookKey,
  verifyPolarWebhookSignature,
} from "./polar.js";
import {
  createBillingRoutes,
  getPublicCouponLabel,
} from "../routes/v1/billing.js";
import type { AuthUserContext } from "../middleware/auth.js";

test("verifyPolarWebhookSignature signs polar_whs_ secrets with FULL UTF-8 string (matching Polar SDK)", () => {
  // Suffix intentionally looks like valid base64 to prove polar_whs_ is NEVER stripped or base64-decoded
  const secret = "polar_whs_cGFycm90cmFua19zZWNyZXRfa2V5XzEyMzQ1Njc4";
  const rawBody = JSON.stringify({
    type: "customer.state_changed",
    data: { id: "cust_123", active_subscriptions: [] },
  });
  const nowSec = 1_800_000_000;
  const msgId = "msg_polar_prod_1";

  // Compute signature directly using Polar's exact UTF-8 signing key
  const expectedSig = crypto
    .createHmac("sha256", Buffer.from(secret, "utf8"))
    .update(`${msgId}.${nowSec}.${rawBody}`, "utf8")
    .digest("base64");

  assert.equal(
    verifyPolarWebhookSignature(
      rawBody,
      {
        id: msgId,
        timestamp: String(nowSec),
        signature: `v1,${expectedSig}`,
      },
      secret,
      nowSec + 15
    ),
    true
  );

  // Verify createStandardWebhookHeaders produces the exact same signature
  const generated = createStandardWebhookHeaders(
    rawBody,
    secret,
    msgId,
    String(nowSec)
  );
  assert.equal(generated["webhook-signature"], `v1,${expectedSig}`);

  // MUST REJECT legacy buggy stripped+base64 signature for polar_whs_ secrets
  const buggyStrippedKey = Buffer.from(
    secret.replace(/^polar_whs_/, ""),
    "base64"
  );
  const buggySig = crypto
    .createHmac("sha256", buggyStrippedKey)
    .update(`${msgId}.${nowSec}.${rawBody}`, "utf8")
    .digest("base64");

  assert.equal(
    verifyPolarWebhookSignature(
      rawBody,
      {
        id: msgId,
        timestamp: String(nowSec),
        signature: `v1,${buggySig}`,
      },
      secret,
      nowSec + 15
    ),
    false
  );
});

test("verifyPolarWebhookSignature validates whsec_ base64-decoded Standard Webhooks secrets", () => {
  const base64Key = Buffer.from(
    "parrotrank_secret_key_12345678",
    "utf8"
  ).toString("base64");
  const secret = ["whsec", base64Key].join("_");
  const rawBody = JSON.stringify({ type: "order.paid", data: { id: "ord_123" } });
  const nowSec = 1_800_000_000;

  assert.deepEqual(
    resolvePolarWebhookKey(secret),
    Buffer.from(base64Key, "base64")
  );

  const headers = createStandardWebhookHeaders(
    rawBody,
    secret,
    "msg_1",
    String(nowSec)
  );

  assert.equal(
    verifyPolarWebhookSignature(
      rawBody,
      {
        id: headers["webhook-id"] ?? null,
        timestamp: headers["webhook-timestamp"] ?? null,
        signature: headers["webhook-signature"] ?? null,
      },
      secret,
      nowSec + 10
    ),
    true
  );

  // Multiple space-separated rotation signatures succeed when one matches
  assert.equal(
    verifyPolarWebhookSignature(
      rawBody,
      {
        id: headers["webhook-id"] ?? null,
        timestamp: headers["webhook-timestamp"] ?? null,
        signature: `v1,invalidSig== ${headers["webhook-signature"]}`,
      },
      secret,
      nowSec + 10
    ),
    true
  );

  // Tampered body must fail
  assert.equal(
    verifyPolarWebhookSignature(
      rawBody.replace("ord_123", "ord_999"),
      {
        id: headers["webhook-id"] ?? null,
        timestamp: headers["webhook-timestamp"] ?? null,
        signature: headers["webhook-signature"] ?? null,
      },
      secret,
      nowSec + 10
    ),
    false
  );
});

test("verifyPolarWebhookSignature enforces 300s replay window and rejects malformed timestamps", () => {
  const secret = "polar_whs_test_production_secret_xyz123";
  const rawBody = JSON.stringify({ type: "order.refunded", data: { id: "ord_9" } });
  const nowSec = 1_800_000_000;
  const headers = createStandardWebhookHeaders(
    rawBody,
    secret,
    "msg_replay",
    String(nowSec)
  );

  // Exact boundary (300s) is valid
  assert.equal(
    verifyPolarWebhookSignature(
      rawBody,
      {
        id: headers["webhook-id"] ?? null,
        timestamp: headers["webhook-timestamp"] ?? null,
        signature: headers["webhook-signature"] ?? null,
      },
      secret,
      nowSec + 300
    ),
    true
  );

  // 301s old must fail
  assert.equal(
    verifyPolarWebhookSignature(
      rawBody,
      {
        id: headers["webhook-id"] ?? null,
        timestamp: headers["webhook-timestamp"] ?? null,
        signature: headers["webhook-signature"] ?? null,
      },
      secret,
      nowSec + 301
    ),
    false
  );

  // 301s in the future must fail
  assert.equal(
    verifyPolarWebhookSignature(
      rawBody,
      {
        id: headers["webhook-id"] ?? null,
        timestamp: headers["webhook-timestamp"] ?? null,
        signature: headers["webhook-signature"] ?? null,
      },
      secret,
      nowSec - 301
    ),
    false
  );

  // Non-integer timestamp must fail
  assert.equal(
    verifyPolarWebhookSignature(
      rawBody,
      {
        id: "msg_replay",
        timestamp: `${nowSec}.5`,
        signature: headers["webhook-signature"] ?? null,
      },
      secret,
      nowSec
    ),
    false
  );
});

test("isPolarDiscountId accepts Polar UUIDs and disc_* IDs while getPublicCouponLabel never leaks internal IDs", () => {
  const uuidDiscount = "7a1d4f62-9b83-4c11-a222-3e4f5a6b7c8d";
  const discDiscount = "disc_abc123_save50";

  assert.equal(isPolarDiscountId(uuidDiscount), true);
  assert.equal(isPolarDiscountId(discDiscount), true);
  assert.equal(isPolarDiscountId("LAUNCH20"), false);
  assert.equal(isPolarDiscountId("SAVE50X3"), false);
  assert.equal(isPolarDiscountId(""), false);

  assert.equal(getPublicCouponLabel(uuidDiscount, "SAVE50X3"), "SAVE50X3");
  assert.equal(getPublicCouponLabel(discDiscount, "LAUNCH20"), "LAUNCH20");
  assert.equal(getPublicCouponLabel("LAUNCH20", "LAUNCH20"), "LAUNCH20");
  assert.equal(getPublicCouponLabel(undefined, "LAUNCH20"), "LAUNCH20");
});

test("POST /workspaces/:id/billing/save-offer supports Polar UUID discounts, one-time guard, RBAC, and hides raw UUIDs", async () => {
  const workspaceId = "11111111-2222-4333-8444-555555555555";
  const uuidDiscount = "7a1d4f62-9b83-4c11-a222-3e4f5a6b7c8d";
  const prevEnv = process.env.POLAR_DISCOUNT_SAVE_50;
  process.env.POLAR_DISCOUNT_SAVE_50 = uuidDiscount;

  try {
    let redeemed = false;
    const polarCalls: Array<{ subId: string; discId: string }> = [];

    const mockDb = {
      update() {
        return {
          set() {
            return {
              where() {
                return {
                  async returning() {
                    if (redeemed) return [];
                    redeemed = true;
                    return [
                      {
                        workspaceId,
                        polarSubscriptionId: "sub_polar_123",
                        saveOfferRedeemedAt: new Date(),
                      },
                    ];
                  },
                };
              },
            };
          },
        };
      },
      select() {
        return {
          from() {
            return {
              where() {
                return {
                  async limit() {
                    return [
                      {
                        workspaceId,
                        saveOfferRedeemedAt: redeemed ? new Date() : null,
                      },
                    ];
                  },
                };
              },
            };
          },
        };
      },
      insert() {
        return {
          async values() {
            return [];
          },
        };
      },
    };

    const ownerUser: AuthUserContext = {
      id: "user_owner",
      email: "owner@example.com",
      name: "Owner",
      authMethod: "session",
    };

    const routes = createBillingRoutes({
      getDbFn: () => mockDb as unknown as ReturnType<typeof import("@parrotrank/db").getDb>,
      applyRetentionDiscountFn: async (subId, discId) => {
        polarCalls.push({ subId, discId });
        return true;
      },
      authMiddleware: async (c, next) => {
        c.set("authUser", ownerUser);
        await next();
      },
      authorizeWorkspaceFn: async (_authUser, wsId, opts) => {
        if (wsId === "bad-id") {
          return { ok: false, status: 400, error: "Invalid workspaceId format" };
        }
        if (opts?.requireAdmin && wsId === "22222222-2222-4333-8444-555555555555") {
          return {
            ok: false,
            status: 403,
            error: "Workspace owner or admin role required",
          };
        }
        return { ok: true, membership: { role: "owner" } };
      },
    });

    // 1. First redemption succeeds, sends Polar UUID to Polar API, does NOT leak UUID in HTTP response
    const first = await routes.request(
      `/workspaces/${workspaceId}/billing/save-offer`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "too expensive" }),
      }
    );
    assert.equal(first.status, 200);
    const firstJson = (await first.json()) as {
      saved: boolean;
      discountCode: string;
      appliedOnPolar: boolean;
    };
    assert.equal(firstJson.saved, true);
    assert.equal(firstJson.appliedOnPolar, true);
    assert.equal(firstJson.discountCode, "SAVE50X3");
    assert.ok(!JSON.stringify(firstJson).includes(uuidDiscount));
    assert.deepEqual(polarCalls, [
      { subId: "sub_polar_123", discId: uuidDiscount },
    ]);

    // 2. Second redemption is rejected with 409 Conflict (atomic one-time guard)
    const second = await routes.request(
      `/workspaces/${workspaceId}/billing/save-offer`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "try again" }),
      }
    );
    assert.equal(second.status, 409);

    // 3. Non-admin member is blocked with 403
    const forbidden = await routes.request(
      `/workspaces/22222222-2222-4333-8444-555555555555/billing/save-offer`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }
    );
    assert.equal(forbidden.status, 403);
  } finally {
    if (prevEnv === undefined) {
      delete process.env.POLAR_DISCOUNT_SAVE_50;
    } else {
      process.env.POLAR_DISCOUNT_SAVE_50 = prevEnv;
    }
  }
});

test("POST /workspaces/:id/billing/save-offer returns 400 when workspace has no active Polar subscription without consuming offer", async () => {
  const workspaceId = "33333333-4444-4555-8666-777777777777";
  let polarCalled = false;

  const freeWorkspaceMockDb = {
    update() {
      return {
        set() {
          return {
            where() {
              return {
                async returning() {
                  // WHERE polarSubscriptionId IS NOT NULL matches 0 rows for free workspace
                  return [];
                },
              };
            },
          };
        },
      };
    },
    select() {
      return {
        from() {
          return {
            where() {
              return {
                async limit() {
                  return [
                    {
                      workspaceId,
                      polarSubscriptionId: null,
                      saveOfferRedeemedAt: null,
                    },
                  ];
                },
              };
            },
          };
        },
      };
    },
  };

  const routes = createBillingRoutes({
    getDbFn: () =>
      freeWorkspaceMockDb as unknown as ReturnType<
        typeof import("@parrotrank/db").getDb
      >,
    applyRetentionDiscountFn: async () => {
      polarCalled = true;
      return true;
    },
    authMiddleware: async (c, next) => {
      c.set("authUser", {
        id: "user_owner",
        email: "owner@example.com",
        name: "Owner",
        authMethod: "session",
      });
      await next();
    },
    authorizeWorkspaceFn: async () => ({
      ok: true,
      membership: { role: "owner" },
    }),
  });

  const res = await routes.request(
    `/workspaces/${workspaceId}/billing/save-offer`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "testing free workspace" }),
    }
  );
  assert.equal(res.status, 400);
  assert.equal(polarCalled, false);
});
