import assert from "node:assert/strict";
import test from "node:test";
import {
  assertCloudEntitlement,
  assertSpendWithinCap,
  consumeContentGenerationQuota,
  evaluateCloudEntitlement,
  evaluateSpendCap,
} from "./billing-guard.js";

test("evaluateCloudEntitlement blocks unpaid free, null trialEndsAt, expired trials, and revoked subscriptions", () => {
  const now = new Date("2026-12-04T12:00:00Z");

  // Missing billing record
  const missing = evaluateCloudEntitlement(null, "ai_probe", now);
  assert.equal(missing.allowed, false);
  assert.equal(missing.code, "BILLING_NOT_FOUND");

  // Free plan: cannot run AI probes or content generation, CAN create baseline project (maxDomains=1)
  const freeProbe = evaluateCloudEntitlement(
    { planTier: "free", status: "free", trialEndsAt: null },
    "ai_probe",
    now
  );
  assert.equal(freeProbe.allowed, false);
  assert.equal(freeProbe.code, "PLAN_UPGRADE_REQUIRED");

  const freeProject = evaluateCloudEntitlement(
    { planTier: "free", status: "free", trialEndsAt: null },
    "create_project",
    now
  );
  assert.equal(freeProject.allowed, true);

  // Legacy unpaid trial with trialEndsAt: null MUST be blocked
  const nullTrial = evaluateCloudEntitlement(
    { planTier: "starter", status: "trialing", trialEndsAt: null },
    "ai_probe",
    now
  );
  assert.equal(nullTrial.allowed, false);
  assert.equal(nullTrial.code, "TRIAL_EXPIRED");

  // Expired trial MUST be blocked
  const expiredTrial = evaluateCloudEntitlement(
    {
      planTier: "starter",
      status: "trialing",
      trialEndsAt: new Date("2026-12-03T12:00:00Z"),
    },
    "ai_probe",
    now
  );
  assert.equal(expiredTrial.allowed, false);
  assert.equal(expiredTrial.code, "TRIAL_EXPIRED");

  // Revoked subscription blocked even for create_project
  const revoked = evaluateCloudEntitlement(
    { planTier: "growth", status: "revoked", trialEndsAt: null },
    "create_project",
    now
  );
  assert.equal(revoked.allowed, false);
  assert.equal(revoked.code, "SUBSCRIPTION_INACTIVE");
});

test("evaluateCloudEntitlement allows active & verified trialing plans and enforces tier feature flags", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  const futureTrial = new Date("2026-12-10T12:00:00Z");

  // Starter verified trial: ai_probe allowed, offsite_radar & autonomous_workflow blocked
  const starterProbe = evaluateCloudEntitlement(
    { planTier: "starter", status: "trialing", trialEndsAt: futureTrial },
    "ai_probe",
    now
  );
  assert.equal(starterProbe.allowed, true);
  assert.equal(starterProbe.planTier, "starter");

  const starterRadar = evaluateCloudEntitlement(
    { planTier: "starter", status: "active", trialEndsAt: null },
    "offsite_radar",
    now
  );
  assert.equal(starterRadar.allowed, false);
  assert.equal(starterRadar.code, "FEATURE_NOT_IN_PLAN");

  const starterAuto = evaluateCloudEntitlement(
    { planTier: "starter", status: "active", trialEndsAt: null },
    "autonomous_workflow",
    now
  );
  assert.equal(starterAuto.allowed, false);
  assert.equal(starterAuto.code, "FEATURE_NOT_IN_PLAN");

  // Growth active: offsite_radar & autonomous_workflow allowed
  const growthRadar = evaluateCloudEntitlement(
    { planTier: "growth", status: "active", trialEndsAt: null },
    "offsite_radar",
    now
  );
  assert.equal(growthRadar.allowed, true);

  const growthAuto = evaluateCloudEntitlement(
    { planTier: "growth", status: "active", trialEndsAt: null },
    "autonomous_workflow",
    now
  );
  assert.equal(growthAuto.allowed, true);
});

test("evaluateSpendCap trips global and workspace circuit breakers", () => {
  const ok = evaluateSpendCap({
    globalSpend24hMicrocents: 500_000,
    workspaceSpend24hMicrocents: 100_000,
    globalCapMicrocents: 1_500_000,
    workspaceCapMicrocents: 200_000,
  });
  assert.equal(ok.allowed, true);

  const globalTripped = evaluateSpendCap({
    globalSpend24hMicrocents: 1_500_000,
    workspaceSpend24hMicrocents: 100_000,
    globalCapMicrocents: 1_500_000,
    workspaceCapMicrocents: 200_000,
  });
  assert.equal(globalTripped.allowed, false);
  assert.equal(globalTripped.code, "GLOBAL_SPEND_CAP_EXCEEDED");

  const wsTripped = evaluateSpendCap({
    globalSpend24hMicrocents: 500_000,
    workspaceSpend24hMicrocents: 200_000,
    globalCapMicrocents: 1_500_000,
    workspaceCapMicrocents: 200_000,
  });
  assert.equal(wsTripped.allowed, false);
  assert.equal(wsTripped.code, "WORKSPACE_SPEND_CAP_EXCEEDED");

  // Emergency kill-switch (globalCap = 0)
  const killSwitch = evaluateSpendCap({
    globalSpend24hMicrocents: 0,
    workspaceSpend24hMicrocents: 0,
    globalCapMicrocents: 0,
    workspaceCapMicrocents: 200_000,
  });
  assert.equal(killSwitch.allowed, false);
  assert.equal(killSwitch.code, "GLOBAL_SPEND_CAP_EXCEEDED");
});

test("guards allow all features in self_hosted mode without DB lookup", async () => {
  const prev = process.env.PARROTRANK_MODE;
  process.env.PARROTRANK_MODE = "self_hosted";
  try {
    const ent = await assertCloudEntitlement("ws_any", "ai_probe");
    assert.equal(ent.allowed, true);
    assert.equal(ent.planTier, "self_hosted");

    const spend = await assertSpendWithinCap("ws_any", "self_hosted");
    assert.equal(spend.allowed, true);

    const quota = await consumeContentGenerationQuota("ws_any");
    assert.equal(quota.allowed, true);
    assert.equal(quota.source, "self_hosted");
  } finally {
    if (prev === undefined) delete process.env.PARROTRANK_MODE;
    else process.env.PARROTRANK_MODE = prev;
  }
});
