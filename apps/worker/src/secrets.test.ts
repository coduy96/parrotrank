import assert from "node:assert/strict";
import test from "node:test";
import { getPlanLimits, type PlanTier, type ProviderKey } from "@parrotrank/core";
import {
  encryptSecret,
  type CloudEntitlementResult,
  type SpendCapResult,
} from "@parrotrank/db";
import {
  resolveProviderKey,
  resolveProviderKeyWithMeta,
  type ProviderBillingFeature,
} from "./secrets.js";

const TEST_ENCRYPTION_KEY = "a".repeat(64);

function makeEntitlement(
  overrides: Partial<CloudEntitlementResult> = {}
): CloudEntitlementResult {
  const planTier: PlanTier = overrides.planTier ?? "starter";
  return {
    allowed: true,
    code: "OK",
    planTier,
    status: "active",
    limits: getPlanLimits(planTier),
    ...overrides,
  };
}

function makeSpendCap(overrides: Partial<SpendCapResult> = {}): SpendCapResult {
  return {
    allowed: true,
    code: "OK",
    globalSpend24hMicrocents: 100_000,
    globalCapMicrocents: 1_500_000,
    workspaceSpend24hMicrocents: 50_000,
    workspaceCapMicrocents: 200_000,
    ...overrides,
  };
}

const PLATFORM_ENV: Record<string, string> = {
  OPENAI_API_KEY: "sk-proj-platform-openai-secret",
  PERPLEXITY_API_KEY: "pplx-platform-perplexity-secret",
  ANTHROPIC_API_KEY: "sk-ant-platform-anthropic-secret",
  SERPER_API_KEY: "serper-platform-secret",
  DATAFORSEO_LOGIN: "dfs-login",
  DATAFORSEO_PASSWORD: "dfs-password",
};

test("cloud mode NEVER returns platform keys when workspace entitlement is denied (free, revoked, expired trial, missing)", async () => {
  const deniedCases: Array<CloudEntitlementResult> = [
    makeEntitlement({
      allowed: false,
      code: "PLAN_UPGRADE_REQUIRED",
      planTier: "free",
      status: "free",
      reason: "Upgrade required",
    }),
    makeEntitlement({
      allowed: false,
      code: "SUBSCRIPTION_INACTIVE",
      planTier: "growth",
      status: "revoked",
      reason: "Subscription revoked",
    }),
    makeEntitlement({
      allowed: false,
      code: "TRIAL_EXPIRED",
      planTier: "starter",
      status: "trialing",
      reason: "Trial expired",
    }),
    makeEntitlement({
      allowed: false,
      code: "BILLING_NOT_FOUND",
      planTier: "free",
      status: "free",
      reason: "No billing record",
    }),
  ];

  const providers: ProviderKey[] = [
    "openai",
    "perplexity",
    "anthropic",
    "serper",
    "dataforseo",
  ];

  for (const deniedEntitlement of deniedCases) {
    for (const provider of providers) {
      let spendCapChecked = false;
      const res = await resolveProviderKeyWithMeta("ws_unpaid", provider, {
        deps: {
          isCloudMode: () => true,
          env: PLATFORM_ENV,
          findWorkspaceSecret: async () => null,
          assertCloudEntitlement: async () => deniedEntitlement,
          assertSpendWithinCap: async () => {
            spendCapChecked = true;
            return makeSpendCap();
          },
        },
      });

      assert.equal(res.apiKey, null);
      assert.equal(res.source, "denied");
      assert.equal(res.deniedCode, deniedEntitlement.code);
      assert.equal(spendCapChecked, false);
    }
  }
});

test("cloud mode NEVER returns platform keys when global or workspace daily spend cap is exceeded", async () => {
  const capCases: SpendCapResult[] = [
    makeSpendCap({
      allowed: false,
      code: "GLOBAL_SPEND_CAP_EXCEEDED",
      globalSpend24hMicrocents: 1_500_000,
      reason: "Global daily cap reached",
    }),
    makeSpendCap({
      allowed: false,
      code: "WORKSPACE_SPEND_CAP_EXCEEDED",
      workspaceSpend24hMicrocents: 200_000,
      reason: "Workspace daily cap reached",
    }),
  ];

  for (const capResult of capCases) {
    const key = await resolveProviderKey("ws_paid", "openai", {
      deps: {
        isCloudMode: () => true,
        env: PLATFORM_ENV,
        findWorkspaceSecret: async () => null,
        assertCloudEntitlement: async () => makeEntitlement(),
        assertSpendWithinCap: async () => capResult,
      },
    });
    assert.equal(key, null);

    const meta = await resolveProviderKeyWithMeta("ws_paid", "anthropic", {
      feature: "content_generation",
      deps: {
        isCloudMode: () => true,
        env: PLATFORM_ENV,
        findWorkspaceSecret: async () => null,
        assertCloudEntitlement: async () => makeEntitlement({ planTier: "growth" }),
        assertSpendWithinCap: async () => capResult,
      },
    });
    assert.equal(meta.apiKey, null);
    assert.equal(meta.source, "denied");
    assert.equal(meta.deniedCode, capResult.code);
  }
});

test("cloud mode returns platform keys only when BOTH entitlement and spend cap are allowed", async () => {
  const seenFeatures: ProviderBillingFeature[] = [];
  const seenPlanTiers: PlanTier[] = [];

  const openaiRes = await resolveProviderKeyWithMeta("ws_active", "openai", {
    feature: "ai_probe",
    deps: {
      isCloudMode: () => true,
      env: PLATFORM_ENV,
      findWorkspaceSecret: async () => null,
      assertCloudEntitlement: async (_ws, feature) => {
        seenFeatures.push(feature);
        return makeEntitlement({ planTier: "growth", status: "active" });
      },
      assertSpendWithinCap: async (_ws, tier) => {
        seenPlanTiers.push(tier);
        return makeSpendCap();
      },
    },
  });

  assert.equal(openaiRes.apiKey, PLATFORM_ENV.OPENAI_API_KEY);
  assert.equal(openaiRes.source, "platform");
  assert.deepEqual(seenFeatures, ["ai_probe"]);
  assert.deepEqual(seenPlanTiers, ["growth"]);

  const dfsRes = await resolveProviderKeyWithMeta("ws_active", "dataforseo", {
    feature: "content_generation",
    deps: {
      isCloudMode: () => true,
      env: PLATFORM_ENV,
      findWorkspaceSecret: async () => null,
      assertCloudEntitlement: async (_ws, feature) => {
        seenFeatures.push(feature);
        return makeEntitlement({ planTier: "agency", status: "trialing" });
      },
      assertSpendWithinCap: async () => makeSpendCap(),
    },
  });

  assert.equal(dfsRes.apiKey, "dfs-login:dfs-password");
  assert.equal(dfsRes.source, "platform");
  assert.deepEqual(seenFeatures, ["ai_probe", "content_generation"]);
});

test("cloud mode supports optional BYOK override for entitled workspaces (AAD + legacy decrypt) even if platform cap trips", async () => {
  const prevKey = process.env.ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY = TEST_ENCRYPTION_KEY;

  try {
    const aadEncrypted = encryptSecret("sk-byok-aad-key", {
      rawKey: TEST_ENCRYPTION_KEY,
      aad: "ws_enterprise:openai",
    });

    const aadResult = await resolveProviderKeyWithMeta("ws_enterprise", "openai", {
      deps: {
        isCloudMode: () => true,
        env: PLATFORM_ENV,
        findWorkspaceSecret: async () => aadEncrypted,
        assertCloudEntitlement: async () =>
          makeEntitlement({ planTier: "enterprise" }),
        assertSpendWithinCap: async () =>
          makeSpendCap({ allowed: false, code: "GLOBAL_SPEND_CAP_EXCEEDED" }),
      },
    });
    assert.equal(aadResult.apiKey, "sk-byok-aad-key");
    assert.equal(aadResult.source, "byok");

    // Legacy ciphertext created without AAD still decrypts cleanly
    const legacyEncrypted = encryptSecret(
      "sk-byok-legacy-key",
      TEST_ENCRYPTION_KEY
    );
    const legacyResult = await resolveProviderKeyWithMeta(
      "ws_enterprise",
      "anthropic",
      {
        deps: {
          isCloudMode: () => true,
          env: PLATFORM_ENV,
          findWorkspaceSecret: async () => legacyEncrypted,
          assertCloudEntitlement: async () =>
            makeEntitlement({ planTier: "enterprise" }),
          assertSpendWithinCap: async () => makeSpendCap(),
        },
      }
    );
    assert.equal(legacyResult.apiKey, "sk-byok-legacy-key");
    assert.equal(legacyResult.source, "byok");

    // Unentitled / revoked workspace CANNOT use BYOK in cloud mode
    const revokedWithByok = await resolveProviderKeyWithMeta(
      "ws_revoked",
      "openai",
      {
        deps: {
          isCloudMode: () => true,
          env: PLATFORM_ENV,
          findWorkspaceSecret: async () => aadEncrypted,
          assertCloudEntitlement: async () =>
            makeEntitlement({
              allowed: false,
              code: "SUBSCRIPTION_INACTIVE",
              status: "revoked",
            }),
        },
      }
    );
    assert.equal(revokedWithByok.apiKey, null);
    assert.equal(revokedWithByok.source, "denied");
  } finally {
    if (prevKey === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = prevKey;
  }
});

test("self_hosted mode prefers BYOK secret and falls back to host env without cloud billing checks", async () => {
  const prevKey = process.env.ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY = TEST_ENCRYPTION_KEY;

  try {
    const encrypted = encryptSecret("sk-self-hosted-byok", {
      rawKey: TEST_ENCRYPTION_KEY,
      aad: "ws_local:openai",
    });

    let entitlementCalled = false;
    const byokRes = await resolveProviderKeyWithMeta("ws_local", "openai", {
      deps: {
        isCloudMode: () => false,
        env: PLATFORM_ENV,
        findWorkspaceSecret: async () => encrypted,
        assertCloudEntitlement: async () => {
          entitlementCalled = true;
          return makeEntitlement({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
        },
      },
    });
    assert.equal(byokRes.apiKey, "sk-self-hosted-byok");
    assert.equal(byokRes.source, "byok");
    assert.equal(entitlementCalled, false);

    const envRes = await resolveProviderKeyWithMeta("ws_local", "perplexity", {
      deps: {
        isCloudMode: () => false,
        env: PLATFORM_ENV,
        findWorkspaceSecret: async () => null,
        assertCloudEntitlement: async () => {
          entitlementCalled = true;
          return makeEntitlement({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
        },
      },
    });
    assert.equal(envRes.apiKey, PLATFORM_ENV.PERPLEXITY_API_KEY);
    assert.equal(envRes.source, "env");
    assert.equal(entitlementCalled, false);
  } finally {
    if (prevKey === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = prevKey;
  }
});
