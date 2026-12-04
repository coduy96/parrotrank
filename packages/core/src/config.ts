export type ParrotRankMode = "self_hosted" | "cloud";

export type PlanTier =
  | "free"
  | "self_hosted"
  | "starter"
  | "growth"
  | "agency"
  | "enterprise";

/**
 * ParrotRank internal AI cost unit convention (matches existing visibility_checks.cost_microcents):
 * 1 USD = 100,000 units ($0.00001 per unit; e.g. $0.0035 = 350, $0.01 = 1,000, $15.00 = 1,500,000).
 * Keeps all realistic per-request and daily cap values safely within PostgreSQL 32-bit INTEGER range.
 */
export const MICROCENTS_PER_USD = 100_000;
export const DEFAULT_CLOUD_DAILY_SPEND_CAP_USD = 15;

export function usdToMicrocents(usd: number): number {
  if (!Number.isFinite(usd) || usd <= 0) return 0;
  return Math.round(usd * MICROCENTS_PER_USD);
}

export function microcentsToUsd(microcents: number): number {
  if (!Number.isFinite(microcents) || microcents <= 0) return 0;
  return microcents / MICROCENTS_PER_USD;
}

export interface PlanLimits {
  tier: PlanTier;
  label: string;
  priceMonthlyUsd: number;
  priceYearlyMonthlyUsd: number;
  maxDomains: number;
  maxDailyPrompts: number;
  monthlyContentGenerations: number;
  offsiteCitationRadar: boolean;
  autonomousWorkflows: boolean;
  whiteLabelReports: boolean;
  platformAiEnabled: boolean;
  trialDays: number;
}

export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  free: {
    tier: "free",
    label: "Free",
    priceMonthlyUsd: 0,
    priceYearlyMonthlyUsd: 0,
    maxDomains: 1,
    maxDailyPrompts: 0,
    monthlyContentGenerations: 0,
    offsiteCitationRadar: false,
    autonomousWorkflows: false,
    whiteLabelReports: false,
    platformAiEnabled: false,
    trialDays: 0,
  },
  self_hosted: {
    tier: "self_hosted",
    label: "Open-Source Self-Host (BYOK)",
    priceMonthlyUsd: 0,
    priceYearlyMonthlyUsd: 0,
    maxDomains: 9999,
    maxDailyPrompts: 9999,
    monthlyContentGenerations: 9999,
    offsiteCitationRadar: true,
    autonomousWorkflows: true,
    whiteLabelReports: true,
    platformAiEnabled: false,
    trialDays: 0,
  },
  starter: {
    tier: "starter",
    label: "Starter",
    priceMonthlyUsd: 39,
    priceYearlyMonthlyUsd: 29,
    maxDomains: 1,
    maxDailyPrompts: 50,
    monthlyContentGenerations: 10,
    offsiteCitationRadar: false,
    autonomousWorkflows: false,
    whiteLabelReports: false,
    platformAiEnabled: true,
    trialDays: 7,
  },
  growth: {
    tier: "growth",
    label: "Growth (Agentic Autopilot)",
    priceMonthlyUsd: 99,
    priceYearlyMonthlyUsd: 79,
    maxDomains: 5,
    maxDailyPrompts: 250,
    monthlyContentGenerations: 40,
    offsiteCitationRadar: true,
    autonomousWorkflows: true,
    whiteLabelReports: false,
    platformAiEnabled: true,
    trialDays: 7,
  },
  agency: {
    tier: "agency",
    label: "Agency / Scale",
    priceMonthlyUsd: 249,
    priceYearlyMonthlyUsd: 199,
    maxDomains: 20,
    maxDailyPrompts: 1000,
    monthlyContentGenerations: 150,
    offsiteCitationRadar: true,
    autonomousWorkflows: true,
    whiteLabelReports: true,
    platformAiEnabled: true,
    trialDays: 7,
  },
  enterprise: {
    tier: "enterprise",
    label: "ParrotRank-as-a-Service",
    priceMonthlyUsd: 499,
    priceYearlyMonthlyUsd: 449,
    maxDomains: 100,
    maxDailyPrompts: 5000,
    monthlyContentGenerations: 500,
    offsiteCitationRadar: true,
    autonomousWorkflows: true,
    whiteLabelReports: true,
    platformAiEnabled: true,
    trialDays: 0,
  },
};

export const WORKSPACE_DAILY_SPEND_CAP_USD: Record<PlanTier, number> = {
  free: 0,
  self_hosted: 0,
  starter: 2,
  growth: 5,
  agency: 15,
  enterprise: 50,
};

export function getParrotRankMode(
  rawValue = process.env.PARROTRANK_MODE,
  nodeEnv = process.env.NODE_ENV
): ParrotRankMode {
  if (rawValue === undefined || rawValue.trim() === "") {
    return "self_hosted";
  }
  const normalized = rawValue.trim();
  if (normalized === "cloud") return "cloud";
  if (normalized === "self_hosted") return "self_hosted";

  const msg = `Invalid PARROTRANK_MODE="${rawValue}". Expected exact "cloud" or "self_hosted".`;
  if (nodeEnv === "production") {
    throw new Error(msg);
  }
  console.warn(`[parrotrank/core] ${msg} Falling back to "self_hosted" in non-production.`);
  return "self_hosted";
}

export function isCloudMode(
  rawValue = process.env.PARROTRANK_MODE,
  nodeEnv = process.env.NODE_ENV
): boolean {
  return getParrotRankMode(rawValue, nodeEnv) === "cloud";
}

export function getPlanLimits(tier: PlanTier): PlanLimits {
  return PLAN_LIMITS[tier] ?? PLAN_LIMITS.free;
}

/**
 * Global cloud platform trailing-24h AI spend cap in ParrotRank cost_microcents units
 * (1 USD = 100,000 units). Reads CLOUD_DAILY_SPEND_CAP_USD (default: $15/day = 1,500,000).
 * Set CLOUD_DAILY_SPEND_CAP_USD=0 as an immediate emergency kill switch.
 */
export function getCloudDailySpendCapMicrocents(
  env: Record<string, string | undefined> = process.env
): number {
  const raw = env.CLOUD_DAILY_SPEND_CAP_USD?.trim();
  if (!raw) {
    return usdToMicrocents(DEFAULT_CLOUD_DAILY_SPEND_CAP_USD);
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return usdToMicrocents(DEFAULT_CLOUD_DAILY_SPEND_CAP_USD);
  }
  return usdToMicrocents(parsed);
}

/**
 * Per-workspace trailing-24h AI spend cap in ParrotRank cost_microcents units
 * (1 USD = 100,000 units). Enforced in cloud mode.
 */
export function getWorkspaceDailySpendCapMicrocents(
  planTier: PlanTier
): number {
  if (planTier === "self_hosted") {
    return Number.MAX_SAFE_INTEGER;
  }
  const usd = WORKSPACE_DAILY_SPEND_CAP_USD[planTier] ?? 0;
  return usdToMicrocents(usd);
}
