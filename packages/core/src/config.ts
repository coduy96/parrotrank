export type ParrotRankMode = "self_hosted" | "cloud";

export type PlanTier =
  | "self_hosted"
  | "starter"
  | "growth"
  | "agency"
  | "enterprise";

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
  trialDays: number;
}

export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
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
    trialDays: 0,
  },
};

export function getParrotRankMode(
  rawValue = process.env.PARROTRANK_MODE
): ParrotRankMode {
  return rawValue === "cloud" ? "cloud" : "self_hosted";
}

export function isCloudMode(rawValue = process.env.PARROTRANK_MODE): boolean {
  return getParrotRankMode(rawValue) === "cloud";
}

export function getPlanLimits(tier: PlanTier): PlanLimits {
  return PLAN_LIMITS[tier];
}
