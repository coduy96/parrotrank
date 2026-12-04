import { and, eq, gt, gte, lt, sql } from "drizzle-orm";
import {
  getCloudDailySpendCapMicrocents,
  getPlanLimits,
  getWorkspaceDailySpendCapMicrocents,
  isCloudMode,
  PLAN_LIMITS,
  type PlanLimits,
  type PlanTier,
} from "@parrotrank/core";
import { getDb, type ParrotRankDb } from "./client.js";
import { aiSpendEvents, workspaceBilling } from "./schema/domain.js";

export type CloudEntitlementFeature =
  | "ai_probe"
  | "content_generation"
  | "offsite_radar"
  | "autonomous_workflow"
  | "create_project";

export type CloudEntitlementCode =
  | "OK"
  | "BILLING_NOT_FOUND"
  | "SUBSCRIPTION_INACTIVE"
  | "TRIAL_EXPIRED"
  | "PLAN_UPGRADE_REQUIRED"
  | "FEATURE_NOT_IN_PLAN";

export interface CloudEntitlementResult {
  allowed: boolean;
  code: CloudEntitlementCode;
  reason?: string;
  planTier: PlanTier;
  status: string;
  limits: PlanLimits;
}

export interface WorkspaceBillingSnapshot {
  planTier: string;
  status: string;
  trialEndsAt: Date | null;
  monthlyGenerationsUsed?: number;
  burstCreditsBalance?: number;
}

export interface SpendCapResult {
  allowed: boolean;
  code: "OK" | "GLOBAL_SPEND_CAP_EXCEEDED" | "WORKSPACE_SPEND_CAP_EXCEEDED";
  reason?: string;
  globalSpend24hMicrocents: number;
  globalCapMicrocents: number;
  workspaceSpend24hMicrocents: number;
  workspaceCapMicrocents: number;
}

export interface RecordAiSpendEventInput {
  workspaceId: string;
  projectId?: string | null;
  provider: string;
  operation: string;
  costMicrocents: number;
}

export type QuotaConsumptionSource = "self_hosted" | "monthly" | "burst";

export interface ConsumeQuotaResult {
  allowed: boolean;
  source?: QuotaConsumptionSource;
  code:
    | "OK"
    | CloudEntitlementCode
    | "GLOBAL_SPEND_CAP_EXCEEDED"
    | "WORKSPACE_SPEND_CAP_EXCEEDED"
    | "QUOTA_EXCEEDED";
  reason?: string;
}

function resolvePlanTier(rawTier: string | undefined | null): PlanTier {
  if (rawTier && rawTier in PLAN_LIMITS) {
    return rawTier as PlanTier;
  }
  return "free";
}

/**
 * Pure entitlement evaluation helper for Cloud mode billing records.
 * Exported for deterministic unit testing and reuse.
 */
export function evaluateCloudEntitlement(
  billing: WorkspaceBillingSnapshot | null | undefined,
  feature: CloudEntitlementFeature,
  now = new Date()
): CloudEntitlementResult {
  if (!billing) {
    return {
      allowed: false,
      code: "BILLING_NOT_FOUND",
      reason:
        "Workspace has no billing record. Start a plan to enable this feature.",
      planTier: "free",
      status: "free",
      limits: getPlanLimits("free"),
    };
  }

  const planTier = resolvePlanTier(billing.planTier);
  const limits = getPlanLimits(planTier);
  const status = billing.status;
  const isActive = status === "active";
  const isValidTrial =
    status === "trialing" &&
    billing.trialEndsAt !== null &&
    billing.trialEndsAt.getTime() > now.getTime();
  const isFreeBaseline = status === "free" && planTier === "free";

  // Allow free workspaces to create their baseline project (up to maxDomains = 1),
  // while still blocking revoked, canceled, past_due, or expired-trial workspaces.
  if (feature === "create_project") {
    if (isActive || isValidTrial || isFreeBaseline) {
      return {
        allowed: true,
        code: "OK",
        planTier,
        status,
        limits,
      };
    }
    if (status === "trialing") {
      return {
        allowed: false,
        code: "TRIAL_EXPIRED",
        reason:
          "Your trial has expired or has no verified end date. Upgrade to continue creating projects.",
        planTier,
        status,
        limits,
      };
    }
    return {
      allowed: false,
      code: "SUBSCRIPTION_INACTIVE",
      reason: `Workspace subscription is ${status}. Reactivate your plan to create projects.`,
      planTier,
      status,
      limits,
    };
  }

  // All AI / paid capabilities strictly require an active subscription or verified unexpired trial.
  if (!isActive && !isValidTrial) {
    if (status === "trialing") {
      return {
        allowed: false,
        code: "TRIAL_EXPIRED",
        reason:
          "Your 7-day trial has ended or is unverified. Upgrade to a paid plan to run live AI checks and generation.",
        planTier,
        status,
        limits,
      };
    }
    if (status === "free") {
      return {
        allowed: false,
        code: "PLAN_UPGRADE_REQUIRED",
        reason:
          "Live AI tracking and content generation require an active Starter, Growth, or Agency plan.",
        planTier,
        status,
        limits,
      };
    }
    return {
      allowed: false,
      code: "SUBSCRIPTION_INACTIVE",
      reason: `Workspace subscription is ${status}. Update billing to restore access.`,
      planTier,
      status,
      limits,
    };
  }

  if (planTier === "free" || !limits.platformAiEnabled) {
    return {
      allowed: false,
      code: "PLAN_UPGRADE_REQUIRED",
      reason:
        "Upgrade from Free to an active paid Cloud plan to enable platform AI capabilities.",
      planTier,
      status,
      limits,
    };
  }

  if (feature === "offsite_radar" && !limits.offsiteCitationRadar) {
    return {
      allowed: false,
      code: "FEATURE_NOT_IN_PLAN",
      reason:
        "Off-Site Citation Radar is available on Growth and Agency plans.",
      planTier,
      status,
      limits,
    };
  }

  if (feature === "autonomous_workflow" && !limits.autonomousWorkflows) {
    return {
      allowed: false,
      code: "FEATURE_NOT_IN_PLAN",
      reason:
        "Autonomous workflows are available on Growth and Agency plans.",
      planTier,
      status,
      limits,
    };
  }

  return {
    allowed: true,
    code: "OK",
    planTier,
    status,
    limits,
  };
}

/**
 * Pure trailing-24h spend cap evaluator. Exported for unit testing.
 */
export function evaluateSpendCap(input: {
  globalSpend24hMicrocents: number;
  workspaceSpend24hMicrocents: number;
  globalCapMicrocents: number;
  workspaceCapMicrocents: number;
}): SpendCapResult {
  const {
    globalSpend24hMicrocents,
    workspaceSpend24hMicrocents,
    globalCapMicrocents,
    workspaceCapMicrocents,
  } = input;

  if (globalCapMicrocents <= 0 || globalSpend24hMicrocents >= globalCapMicrocents) {
    return {
      allowed: false,
      code: "GLOBAL_SPEND_CAP_EXCEEDED",
      reason:
        "Platform daily AI spend protection cap reached. Automated checks will resume automatically once the 24h window resets.",
      globalSpend24hMicrocents,
      globalCapMicrocents,
      workspaceSpend24hMicrocents,
      workspaceCapMicrocents,
    };
  }

  if (
    workspaceCapMicrocents <= 0 ||
    workspaceSpend24hMicrocents >= workspaceCapMicrocents
  ) {
    return {
      allowed: false,
      code: "WORKSPACE_SPEND_CAP_EXCEEDED",
      reason:
        "Workspace daily AI usage safety cap reached for your current plan. Upgrade your plan or retry after the 24h window resets.",
      globalSpend24hMicrocents,
      globalCapMicrocents,
      workspaceSpend24hMicrocents,
      workspaceCapMicrocents,
    };
  }

  return {
    allowed: true,
    code: "OK",
    globalSpend24hMicrocents,
    globalCapMicrocents,
    workspaceSpend24hMicrocents,
    workspaceCapMicrocents,
  };
}

/**
 * Verifies whether a workspace is entitled to execute a given feature.
 * Always allowed in self_hosted (BYOK) mode; strictly enforced against Polar billing in cloud mode.
 */
export async function assertCloudEntitlement(
  workspaceId: string,
  feature: CloudEntitlementFeature,
  dbOverride?: ParrotRankDb
): Promise<CloudEntitlementResult> {
  if (!isCloudMode()) {
    return {
      allowed: true,
      code: "OK",
      planTier: "self_hosted",
      status: "active",
      limits: getPlanLimits("self_hosted"),
    };
  }

  const db = dbOverride ?? getDb();
  const [billing] = await db
    .select()
    .from(workspaceBilling)
    .where(eq(workspaceBilling.workspaceId, workspaceId))
    .limit(1);

  return evaluateCloudEntitlement(billing, feature);
}

/**
 * Checks trailing 24-hour global and per-workspace AI spend against configured safety caps.
 * Always allowed in self_hosted (BYOK) mode.
 */
export async function assertSpendWithinCap(
  workspaceId: string,
  planTier: PlanTier,
  dbOverride?: ParrotRankDb
): Promise<SpendCapResult> {
  if (!isCloudMode()) {
    return {
      allowed: true,
      code: "OK",
      globalSpend24hMicrocents: 0,
      globalCapMicrocents: Number.MAX_SAFE_INTEGER,
      workspaceSpend24hMicrocents: 0,
      workspaceCapMicrocents: Number.MAX_SAFE_INTEGER,
    };
  }

  const globalCapMicrocents = getCloudDailySpendCapMicrocents();
  const workspaceCapMicrocents = getWorkspaceDailySpendCapMicrocents(planTier);

  if (globalCapMicrocents <= 0 || workspaceCapMicrocents <= 0) {
    return evaluateSpendCap({
      globalSpend24hMicrocents: 0,
      workspaceSpend24hMicrocents: 0,
      globalCapMicrocents,
      workspaceCapMicrocents,
    });
  }

  const db = dbOverride ?? getDb();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [totals] = await db
    .select({
      globalTotal: sql<string>`COALESCE(SUM(${aiSpendEvents.costMicrocents}), 0)`,
      workspaceTotal: sql<string>`COALESCE(SUM(${aiSpendEvents.costMicrocents}) FILTER (WHERE ${aiSpendEvents.workspaceId} = ${workspaceId}), 0)`,
    })
    .from(aiSpendEvents)
    .where(gte(aiSpendEvents.createdAt, since));

  const globalSpend24hMicrocents = Number(totals?.globalTotal ?? 0);
  const workspaceSpend24hMicrocents = Number(totals?.workspaceTotal ?? 0);

  return evaluateSpendCap({
    globalSpend24hMicrocents,
    workspaceSpend24hMicrocents,
    globalCapMicrocents,
    workspaceCapMicrocents,
  });
}

/**
 * Persists a single AI provider spend event for real-time circuit-breaker accounting.
 */
export async function recordAiSpendEvent(
  input: RecordAiSpendEventInput,
  dbOverride?: ParrotRankDb
): Promise<void> {
  const db = dbOverride ?? getDb();
  const costMicrocents = Math.max(
    0,
    Number.isFinite(input.costMicrocents) ? Math.round(input.costMicrocents) : 0
  );

  await db.insert(aiSpendEvents).values({
    workspaceId: input.workspaceId,
    projectId: input.projectId ?? null,
    provider: input.provider,
    operation: input.operation,
    costMicrocents,
  });
}

/**
 * Atomically verifies Cloud entitlement, checks daily spend circuit breakers, and deducts
 * 1 content generation credit (monthly allowance first, then burst credit balance).
 * Eliminates TOCTOU double-spend races across REST API and MCP calls.
 */
export async function consumeContentGenerationQuota(
  workspaceId: string,
  dbOverride?: ParrotRankDb
): Promise<ConsumeQuotaResult> {
  if (!isCloudMode()) {
    return { allowed: true, source: "self_hosted", code: "OK" };
  }

  const db = dbOverride ?? getDb();
  const entitlement = await assertCloudEntitlement(
    workspaceId,
    "content_generation",
    db
  );
  if (!entitlement.allowed) {
    return {
      allowed: false,
      code: entitlement.code,
      reason: entitlement.reason,
    };
  }

  const spendCheck = await assertSpendWithinCap(
    workspaceId,
    entitlement.planTier,
    db
  );
  if (!spendCheck.allowed) {
    return {
      allowed: false,
      code: spendCheck.code,
      reason: spendCheck.reason,
    };
  }

  const monthlyLimit = entitlement.limits.monthlyContentGenerations;

  return db.transaction(async (tx) => {
    // 1. Try consuming from monthly allowance atomically
    if (monthlyLimit > 0) {
      const [monthlyUpdated] = await tx
        .update(workspaceBilling)
        .set({
          monthlyGenerationsUsed: sql`${workspaceBilling.monthlyGenerationsUsed} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workspaceBilling.workspaceId, workspaceId),
            lt(workspaceBilling.monthlyGenerationsUsed, monthlyLimit)
          )
        )
        .returning({ workspaceId: workspaceBilling.workspaceId });

      if (monthlyUpdated) {
        return {
          allowed: true as const,
          source: "monthly" as const,
          code: "OK" as const,
        };
      }
    }

    // 2. Fallback: atomically decrement burst credit balance (guarded by > 0 + DB CHECK >= 0)
    const [burstUpdated] = await tx
      .update(workspaceBilling)
      .set({
        burstCreditsBalance: sql`${workspaceBilling.burstCreditsBalance} - 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(workspaceBilling.workspaceId, workspaceId),
          gt(workspaceBilling.burstCreditsBalance, 0)
        )
      )
      .returning({ workspaceId: workspaceBilling.workspaceId });

    if (burstUpdated) {
      return {
        allowed: true as const,
        source: "burst" as const,
        code: "OK" as const,
      };
    }

    return {
      allowed: false as const,
      code: "QUOTA_EXCEEDED" as const,
      reason: `Monthly content quota reached (${monthlyLimit}/${monthlyLimit}) and no burst credits remaining. Upgrade or add a Burst Credit Pack.`,
    };
  });
}

/**
 * Refunds a previously deducted content generation quota unit (e.g., if job enqueue fails).
 */
export async function refundContentGenerationQuota(
  workspaceId: string,
  source: QuotaConsumptionSource,
  dbOverride?: ParrotRankDb
): Promise<void> {
  if (!isCloudMode() || source === "self_hosted") {
    return;
  }

  const db = dbOverride ?? getDb();
  if (source === "monthly") {
    await db
      .update(workspaceBilling)
      .set({
        monthlyGenerationsUsed: sql`GREATEST(${workspaceBilling.monthlyGenerationsUsed} - 1, 0)`,
        updatedAt: new Date(),
      })
      .where(eq(workspaceBilling.workspaceId, workspaceId));
    return;
  }

  await db
    .update(workspaceBilling)
    .set({
      burstCreditsBalance: sql`${workspaceBilling.burstCreditsBalance} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(workspaceBilling.workspaceId, workspaceId));
}
