import test from "node:test";
import assert from "node:assert/strict";
import { createStandardWebhookHeaders } from "../billing/polar.js";
import {
  computeRefundedBurstCredits,
  createWebhooksRoutes,
  isStaleBillingEvent,
  resolveAuthoritativeProductSlug,
  shouldResetBillingCycle,
  webhooksRoutes,
} from "./webhooks.js";

test("isStaleBillingEvent blocks older out-of-order state events from overwriting newer revocations", () => {
  const revokedAt = new Date("2026-06-10T12:00:00.000Z");
  const olderActiveRetry = new Date("2026-06-10T11:59:59.000Z");
  const newerResubscribe = new Date("2026-06-10T12:05:00.000Z");

  assert.equal(isStaleBillingEvent(null, olderActiveRetry), false);
  assert.equal(isStaleBillingEvent(revokedAt, olderActiveRetry), true);
  assert.equal(isStaleBillingEvent(revokedAt, revokedAt), false);
  assert.equal(isStaleBillingEvent(revokedAt, newerResubscribe), false);
});

test("shouldResetBillingCycle triggers reset when a new billing period begins", () => {
  const cycle1Start = new Date("2026-05-01T00:00:00.000Z");
  const cycle1End = new Date("2026-06-01T00:00:00.000Z");
  const cycle2Start = new Date("2026-06-01T00:00:00.000Z");
  const cycle2End = new Date("2026-07-01T00:00:00.000Z");

  // First cycle with no prior reset timestamp
  assert.equal(
    shouldResetBillingCycle({
      existingBillingCycleResetAt: null,
      existingCurrentPeriodEnd: null,
      newPeriodStart: cycle1Start,
      newPeriodEnd: cycle1End,
    }),
    true
  );

  // Same billing cycle update should NOT reset usage
  assert.equal(
    shouldResetBillingCycle({
      existingBillingCycleResetAt: cycle1Start,
      existingCurrentPeriodEnd: cycle1End,
      newPeriodStart: cycle1Start,
      newPeriodEnd: cycle1End,
    }),
    false
  );

  // New billing cycle start MUST reset monthlyGenerationsUsed
  assert.equal(
    shouldResetBillingCycle({
      existingBillingCycleResetAt: cycle1Start,
      existingCurrentPeriodEnd: cycle1End,
      newPeriodStart: cycle2Start,
      newPeriodEnd: cycle2End,
    }),
    true
  );
});

test("resolveAuthoritativeProductSlug derives product tier strictly from configured POLAR_PRODUCT_* IDs", () => {
  const prevGrowth = process.env.POLAR_PRODUCT_GROWTH_MONTHLY;
  process.env.POLAR_PRODUCT_GROWTH_MONTHLY = "prod_growth_live_123";
  try {
    assert.equal(
      resolveAuthoritativeProductSlug("prod_growth_live_123"),
      "growth-monthly"
    );
    assert.equal(resolveAuthoritativeProductSlug("prod_unknown"), null);
    assert.equal(resolveAuthoritativeProductSlug(null), null);
  } finally {
    if (prevGrowth === undefined) {
      delete process.env.POLAR_PRODUCT_GROWTH_MONTHLY;
    } else {
      process.env.POLAR_PRODUCT_GROWTH_MONTHLY = prevGrowth;
    }
  }
});

test("computeRefundedBurstCredits computes full, multi-unit, and partial burst credit deductions", () => {
  assert.equal(computeRefundedBurstCredits("burst-25", {}), 25);
  assert.equal(computeRefundedBurstCredits("burst-75", {}), 90);
  assert.equal(computeRefundedBurstCredits("burst-25", { units: 2 }), 50);
  assert.equal(
    computeRefundedBurstCredits("burst-25", {
      total_amount: 2500,
      refunded_amount: 1250,
    }),
    13
  );
  assert.equal(computeRefundedBurstCredits("starter-monthly", {}), 0);
  assert.equal(computeRefundedBurstCredits(null, {}), 0);
});

test("POST /webhooks/polar rejects invalid signatures with 401 and invalid JSON with 400", async () => {
  const prevSecret = process.env.POLAR_WEBHOOK_SECRET;
  const secret = "polar_whs_test_secret_987654321";
  process.env.POLAR_WEBHOOK_SECRET = secret;

  try {
    const badSig = await webhooksRoutes.request("/polar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "webhook-id": "msg_bad",
        "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
        "webhook-signature": "v1,forged==",
      },
      body: JSON.stringify({ type: "order.paid", data: {} }),
    });
    assert.equal(badSig.status, 401);

    const invalidJsonBody = "{not-valid-json";
    const validHeaders = createStandardWebhookHeaders(invalidJsonBody, secret);
    const badJson = await webhooksRoutes.request("/polar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...validHeaders,
      },
      body: invalidJsonBody,
    });
    assert.equal(badJson.status, 400);
  } finally {
    if (prevSecret === undefined) {
      delete process.env.POLAR_WEBHOOK_SECRET;
    } else {
      process.env.POLAR_WEBHOOK_SECRET = prevSecret;
    }
  }
});

test("POST /webhooks/polar revokes cancelled subscriptions via polarCustomerId fallback and blocks older stale retries", async () => {
  const prevSecret = process.env.POLAR_WEBHOOK_SECRET;
  const secret = "polar_whs_live_cancel_test_key_001";
  process.env.POLAR_WEBHOOK_SECRET = secret;

  try {
    const workspaceId = "11111111-2222-4333-8444-555555555555";
    const seenEventIds = new Set<string>();
    const billingState: {
      workspaceId: string;
      polarCustomerId: string;
      status: string;
      planTier: string;
      lastBillingEventAt: Date | null;
      billingCycleResetAt: Date | null;
      currentPeriodEnd: Date | null;
      monthlyGenerationsUsed: number;
    } = {
      workspaceId,
      polarCustomerId: "cust_polar_999",
      status: "active",
      planTier: "growth",
      lastBillingEventAt: new Date("2026-06-01T00:00:00.000Z"),
      billingCycleResetAt: new Date("2026-06-01T00:00:00.000Z"),
      currentPeriodEnd: new Date("2026-07-01T00:00:00.000Z"),
      monthlyGenerationsUsed: 12,
    };

    const mockTx = {
      select() {
        return {
          from() {
            return {
              where() {
                return {
                  for() {
                    return {
                      async limit() {
                        return [{ ...billingState }];
                      },
                    };
                  },
                  async limit() {
                    return [{ workspaceId, id: workspaceId }];
                  },
                };
              },
            };
          },
        };
      },
      insert() {
        return {
          values(vals: Record<string, unknown>) {
            return {
              onConflictDoNothing() {
                return {
                  async returning() {
                    const evId = String(vals.polarEventId ?? "");
                    if (seenEventIds.has(evId)) return [];
                    seenEventIds.add(evId);
                    return [{ id: "ev_1" }];
                  },
                };
              },
              onConflictDoUpdate(cfg: { set: Record<string, unknown> }) {
                if (typeof cfg.set.status === "string") {
                  billingState.status = cfg.set.status;
                }
                if (cfg.set.lastBillingEventAt instanceof Date) {
                  billingState.lastBillingEventAt = cfg.set.lastBillingEventAt;
                }
                return Promise.resolve([]);
              },
            };
          },
        };
      },
    };

    const mockDb = {
      async transaction<T>(fn: (tx: typeof mockTx) => Promise<T>): Promise<T> {
        return fn(mockTx);
      },
    };

    const routes = createWebhooksRoutes({
      getDbFn: () =>
        mockDb as unknown as ReturnType<typeof import("@parrotrank/db").getDb>,
    });

    // 1. Cancellation arrives with empty active_subscriptions and NO metadata (must resolve via polarCustomerId)
    const cancelBody = JSON.stringify({
      type: "customer.state_changed",
      timestamp: "2026-06-15T10:00:00.000Z",
      data: {
        id: "cust_polar_999",
        active_subscriptions: [],
      },
    });
    const cancelHeaders = createStandardWebhookHeaders(
      cancelBody,
      secret,
      "msg_cancel_1"
    );
    const cancelRes = await routes.request("/polar", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...cancelHeaders },
      body: cancelBody,
    });
    assert.equal(cancelRes.status, 200);
    const cancelJson = (await cancelRes.json()) as {
      applied: boolean;
      status: string;
    };
    assert.equal(cancelJson.applied, true);
    assert.equal(cancelJson.status, "revoked");
    assert.equal(billingState.status, "revoked");

    // 2. Older out-of-order active event arrives after cancellation -> MUST be ignored as stale!
    const staleBody = JSON.stringify({
      type: "customer.state_changed",
      timestamp: "2026-06-15T09:59:00.000Z",
      data: {
        id: "cust_polar_999",
        external_id: workspaceId,
        active_subscriptions: [
          {
            id: "sub_old",
            status: "active",
            product_id: "prod_growth",
          },
        ],
      },
    });
    const staleHeaders = createStandardWebhookHeaders(
      staleBody,
      secret,
      "msg_stale_active_1"
    );
    const staleRes = await routes.request("/polar", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...staleHeaders },
      body: staleBody,
    });
    assert.equal(staleRes.status, 200);
    const staleJson = (await staleRes.json()) as {
      applied: boolean;
      reason: string;
    };
    assert.equal(staleJson.applied, false);
    assert.equal(staleJson.reason, "stale");
    assert.equal(billingState.status, "revoked");

    // 3. Duplicate webhook-id delivery is idempotently ignored
    const dupRes = await routes.request("/polar", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...cancelHeaders },
      body: cancelBody,
    });
    assert.equal(dupRes.status, 200);
    const dupJson = (await dupRes.json()) as {
      applied: boolean;
      reason: string;
    };
    assert.equal(dupJson.applied, false);
    assert.equal(dupJson.reason, "duplicate");
  } finally {
    if (prevSecret === undefined) {
      delete process.env.POLAR_WEBHOOK_SECRET;
    } else {
      process.env.POLAR_WEBHOOK_SECRET = prevSecret;
    }
  }
});
