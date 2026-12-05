"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { PolarEmbedCheckout } from "@polar-sh/checkout/embed";
import { PLAN_LIMITS } from "@parrotrank/core/config";
import { apiFetch, type WorkspaceSummary } from "@/lib/api";
import { trackDataFastGoal } from "@/components/datafast-script";

export type BillingInterval = "month" | "year";
export type IcpSegment =
  | "ai_agent_builder"
  | "saas_founder"
  | "agency"
  | "developer";

const TIER_SUMMARIES: Record<"starter" | "growth" | "agency", string> = {
  starter:
    "For solo founders tracking one flagship product across all 4 AI engines.",
  growth:
    "For SaaS teams closing off-site citation gaps & shipping agentic PR fixes.",
  agency:
    "For SEO/AEO agencies scaling multi-client visibility & white-label reports.",
};

interface CloudPricingGridProps {
  showRoleSelector?: boolean;
  defaultInterval?: BillingInterval;
  defaultIcpSegment?: IcpSegment;
  onCheckoutSlugStart?: (slug: string) => void;
}

export function CloudPricingGrid({
  showRoleSelector = false,
  defaultInterval = "year",
  defaultIcpSegment = "saas_founder",
}: CloudPricingGridProps) {
  const router = useRouter();
  const [interval, setInterval] = useState<BillingInterval>(defaultInterval);
  const [icpSegment, setIcpSegment] = useState<IcpSegment>(defaultIcpSegment);
  const [hasCustomizedRole, setHasCustomizedRole] = useState(false);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!hasCustomizedRole) {
      setIcpSegment(defaultIcpSegment);
    }
  }, [defaultIcpSegment, hasCustomizedRole]);

  const cloudTiers = [PLAN_LIMITS.starter, PLAN_LIMITS.growth, PLAN_LIMITS.agency];

  async function startPolarCheckout(slug: string) {
    setBusySlug(slug);
    setNotice(null);
    trackDataFastGoal("pricing_checkout_click", { slug, icpSegment });

    try {
      const wsRes = await apiFetch<{ workspaces: WorkspaceSummary[] }>(
        "/v1/workspaces"
      );
      const workspaceId = wsRes.workspaces[0]?.id;
      if (!workspaceId) {
        router.push("/auth?next=/pricing");
        return;
      }

      const checkoutRes = await apiFetch<{
        checkout: { id: string; url: string };
      }>(`/v1/workspaces/${workspaceId}/billing/checkout`, {
        method: "POST",
        body: JSON.stringify({ slug, icpSegment }),
      });

      const embed = await PolarEmbedCheckout.create(checkoutRes.checkout.url, {
        theme: "dark",
      });
      embed.addEventListener("success", () => {
        trackDataFastGoal("polar_checkout_success", { slug });
        router.push("/app/settings?checkout=success");
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Checkout failed";
      if (msg.includes("Unauthorized") || msg.includes("401")) {
        router.push("/auth?next=/pricing");
        return;
      }
      setNotice(msg);
    } finally {
      setBusySlug(null);
    }
  }

  return (
    <div>
      {/* Billing Interval Toggle + Optional Role Selector */}
      <div className="flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
        <div
          role="group"
          aria-label="Billing interval"
          className="inline-flex items-center rounded-xl border border-white/[0.09] bg-recessed p-1 text-xs"
        >
          <button
            type="button"
            aria-pressed={interval === "month"}
            onClick={() => setInterval("month")}
            className={`rounded-lg px-4 py-2 font-medium transition ${
              interval === "month"
                ? "bg-surface text-ink"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={interval === "year"}
            onClick={() => setInterval("year")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 font-medium transition ${
              interval === "year"
                ? "bg-primary text-primary-ink font-semibold"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <span>Annual</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                interval === "year"
                  ? "bg-primary-ink/15 text-primary-ink"
                  : "border border-white/[0.08] bg-surface text-ink-muted"
              }`}
            >
              -25%
            </span>
          </button>
        </div>

        {showRoleSelector ? (
          <div>
            <label htmlFor="pricing-icp-role" className="sr-only">
              Your role
            </label>
            <select
              id="pricing-icp-role"
              aria-label="Your role"
              value={icpSegment}
              onChange={(e) => {
                setHasCustomizedRole(true);
                setIcpSegment(e.target.value as IcpSegment);
              }}
              className="rounded-xl border border-white/[0.09] bg-recessed px-3.5 py-2.5 text-xs font-medium text-ink outline-none transition hover:border-white/20 focus:border-primary/60"
            >
              <option value="saas_founder">Role: SaaS Founder</option>
              <option value="ai_agent_builder">
                Role: AI Agent Builder (OpenClaw / Claude)
              </option>
              <option value="agency">Role: SEO / AEO Agency</option>
              <option value="developer">Role: Developer / Technical Team</option>
            </select>
          </div>
        ) : null}
      </div>

      {notice ? (
        <div
          role="alert"
          aria-live="polite"
          className="mx-auto mt-6 max-w-3xl rounded-xl border border-signal-amber/35 bg-signal-amber/10 px-4 py-3 text-center text-xs text-amber-200"
        >
          {notice}
        </div>
      ) : null}

      {/* 3 Main Cloud Tiers */}
      <div className="mt-8 grid gap-5 lg:grid-cols-3">
        {cloudTiers.map((tier) => {
          const slug = `${tier.tier}-${interval === "year" ? "yearly" : "monthly"}`;
          const price =
            interval === "year"
              ? tier.priceYearlyMonthlyUsd
              : tier.priceMonthlyUsd;
          const annualTotal = tier.priceYearlyMonthlyUsd * 12;
          const annualSavings =
            (tier.priceMonthlyUsd - tier.priceYearlyMonthlyUsd) * 12;
          const isPopular = tier.tier === "growth";
          const summary =
            TIER_SUMMARIES[tier.tier as "starter" | "growth" | "agency"];

          return (
            <article
              key={tier.tier}
              className={`relative flex flex-col rounded-2xl border p-6 transition sm:p-7 ${
                isPopular
                  ? "border-primary/45 bg-surface shadow-[0_24px_80px_-28px_rgba(130,232,56,0.14)]"
                  : "border-white/[0.08] bg-recessed/90 hover:border-white/[0.16]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold tracking-tight text-ink">
                    {tier.label}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                    {summary}
                  </p>
                </div>
                {isPopular ? (
                  <span className="shrink-0 rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-primary">
                    Recommended
                  </span>
                ) : null}
              </div>

              <div className="mt-6 border-b border-white/[0.07] pb-5">
                <div className="flex items-baseline gap-2">
                  <span className="tabular-nums-metric text-4xl font-semibold tracking-tight text-ink">
                    ${price}
                  </span>
                  <span className="text-sm text-ink-subtle">/mo</span>
                  {interval === "year" ? (
                    <span className="tabular-nums-metric text-xs text-ink-subtle line-through">
                      ${tier.priceMonthlyUsd}
                    </span>
                  ) : null}
                </div>

                <div className="mt-2 font-mono text-[11px] text-ink-muted">
                  {interval === "year"
                    ? `Billed $${annualTotal}/yr · Save $${annualSavings}/yr`
                    : `or $${tier.priceYearlyMonthlyUsd}/mo billed annually (save $${annualSavings}/yr)`}
                </div>

                <div className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink-muted">
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0 text-signal-emerald"
                    aria-hidden="true"
                  />
                  <span>
                    {tier.trialDays}-day trial · LAUNCH20 (-20%)
                  </span>
                </div>
              </div>

              <ul className="mt-5 flex-1 space-y-2.5 text-xs text-ink-muted sm:text-[13px]">
                <li className="flex items-start gap-2.5">
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      isPopular ? "text-primary" : "text-ink"
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    Up to <strong className="font-medium text-ink">{tier.maxDomains}</strong>{" "}
                    tracked {tier.maxDomains === 1 ? "domain" : "domains"}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      isPopular ? "text-primary" : "text-ink"
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="tabular-nums-metric font-medium text-ink">
                      {tier.maxDailyPrompts.toLocaleString()}
                    </strong>{" "}
                    daily grounded AI prompts
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      isPopular ? "text-primary" : "text-ink"
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="tabular-nums-metric font-medium text-ink">
                      {tier.monthlyContentGenerations}
                    </strong>{" "}
                    AEO &amp; comparison page runs/mo
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      isPopular ? "text-primary" : "text-ink"
                    }`}
                    aria-hidden="true"
                  />
                  <span>npm CLI + Remote OAuth 2.1 MCP + n8n Node</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      isPopular ? "text-primary" : "text-ink"
                    }`}
                    aria-hidden="true"
                  />
                  <span>Hosted Dynamic /llms.txt &amp; @parrotrank/edge</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      tier.offsiteCitationRadar
                        ? isPopular
                          ? "text-primary"
                          : "text-ink"
                        : "text-ink-subtle/50"
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    Off-Site Citation Radar:{" "}
                    <strong
                      className={`font-medium ${
                        tier.offsiteCitationRadar ? "text-ink" : "text-ink-subtle"
                      }`}
                    >
                      {tier.offsiteCitationRadar ? "Included" : "Growth+"}
                    </strong>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      tier.whiteLabelReports
                        ? isPopular
                          ? "text-primary"
                          : "text-ink"
                        : "text-ink-subtle/50"
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    White-Label Client Reports:{" "}
                    <strong
                      className={`font-medium ${
                        tier.whiteLabelReports ? "text-ink" : "text-ink-subtle"
                      }`}
                    >
                      {tier.whiteLabelReports ? "Included" : "Agency"}
                    </strong>
                  </span>
                </li>
              </ul>

              <button
                type="button"
                disabled={busySlug === slug}
                onClick={() => void startPolarCheckout(slug)}
                className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold tracking-tight transition disabled:opacity-50 sm:text-sm ${
                  isPopular
                    ? "bg-primary text-primary-ink hover:bg-primary-hover"
                    : "border border-white/[0.1] bg-surface text-ink hover:border-primary/40 hover:bg-elevated"
                }`}
              >
                <span>
                  {busySlug === slug
                    ? "Opening Checkout..."
                    : `Start ${tier.trialDays}-Day Free Trial`}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </article>
          );
        })}
      </div>

      {/* Guarantee & MoR Trust Strip */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-center font-mono text-[11px] text-ink-subtle">
        <span>All 4 LLM &amp; SERP providers bundled</span>
        <span aria-hidden="true">·</span>
        <span>Cancel anytime in 1 click</span>
        <span aria-hidden="true">·</span>
        <span>Automatic global VAT invoicing via Polar.sh MoR</span>
      </div>
    </div>
  );
}
