"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  GitBranch,
  ShieldCheck,
  Sparkles,
  Tag,
  Zap,
} from "lucide-react";
import { PolarEmbedCheckout } from "@polar-sh/checkout/embed";
import { PLAN_LIMITS } from "@parrotrank/core/config";
import { apiFetch, type WorkspaceSummary } from "@/lib/api";
import { trackDataFastGoal } from "@/components/datafast-script";

type BillingInterval = "month" | "year";
type IcpSegment =
  | "ai_agent_builder"
  | "saas_founder"
  | "agency"
  | "developer";

const TIER_SUMMARIES: Record<"starter" | "growth" | "agency", string> = {
  starter: "For solo founders tracking one flagship product across all 4 AI engines.",
  growth: "For SaaS teams closing off-site citation gaps & shipping agentic PR fixes.",
  agency: "For SEO/AEO agencies scaling multi-client visibility & white-label reports.",
};

export function PricingClient() {
  const router = useRouter();
  const [interval, setInterval] = useState<BillingInterval>("year");
  const [icpSegment, setIcpSegment] = useState<IcpSegment>("saas_founder");
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    <>
      <section aria-labelledby="pricing-hero-heading" className="mx-auto max-w-3xl text-center">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-lime-core/40 bg-lime-core/12 px-3.5 py-1.5 text-xs font-semibold text-lime-bright">
          <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Auto-Coupon Applied: 20% Off Month 1 (Code{" "}
            <code className="font-mono font-bold">LAUNCH20</code>) · 7-Day Free Trial
          </span>
        </div>

        <h1
          id="pricing-hero-heading"
          className="heading-display mt-5 text-4xl font-bold text-ivory sm:text-5xl"
        >
          Predictable Cloud Plans — or{" "}
          <span className="text-lime-gradient">Self-Host Free Forever</span>
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-ivory-muted sm:text-base">
          Every Cloud plan bundles OpenAI, Perplexity, Anthropic, and Google AI
          Overview telemetry with zero API key setup. Billed via Polar.sh MoR
          with automatic global VAT invoicing.
        </p>

        {/* Accessible billing interval toggle + ICP role selector */}
        <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row sm:flex-wrap">
          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex items-center rounded-xl border border-teal-border bg-teal-deep p-1 text-xs shadow-inner"
          >
            <button
              type="button"
              aria-pressed={interval === "month"}
              onClick={() => setInterval("month")}
              className={`rounded-lg px-4 py-2 font-semibold transition ${
                interval === "month"
                  ? "bg-teal-surface text-ivory shadow-sm"
                  : "text-ivory-muted hover:text-ivory"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              aria-pressed={interval === "year"}
              onClick={() => setInterval("year")}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 font-bold transition ${
                interval === "year"
                  ? "bg-lime-gradient text-teal-deep shadow-sm"
                  : "text-ivory-muted hover:text-ivory"
              }`}
            >
              <span>Annual</span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                  interval === "year"
                    ? "bg-teal-deep/90 text-lime-bright"
                    : "bg-lime-core/15 text-lime-bright"
                }`}
              >
                Save up to 25%
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="pricing-icp-role"
              className="sr-only"
            >
              Your role
            </label>
            <select
              id="pricing-icp-role"
              aria-label="Your role"
              value={icpSegment}
              onChange={(e) => setIcpSegment(e.target.value as IcpSegment)}
              className="rounded-xl border border-teal-border bg-teal-deep px-3.5 py-2.5 text-xs font-medium text-ivory outline-none transition hover:border-lime-core/40 focus:border-lime-core"
            >
              <option value="saas_founder">Role: SaaS Founder</option>
              <option value="ai_agent_builder">
                Role: AI Agent Builder (OpenClaw / Claude)
              </option>
              <option value="agency">Role: SEO / AEO Agency</option>
              <option value="developer">Role: Developer / Technical Team</option>
            </select>
          </div>
        </div>
      </section>

      {notice ? (
        <div
          role="alert"
          aria-live="polite"
          className="mx-auto mt-6 max-w-3xl rounded-xl border border-beak-amber/40 bg-beak-amber/10 px-4 py-3 text-center text-xs text-amber-200"
        >
          {notice}
        </div>
      ) : null}

      {/* 3 Main Cloud Tiers */}
      <section
        aria-label="Cloud subscription plans"
        className="mt-10 grid gap-6 lg:grid-cols-3"
      >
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
                  ? "border-lime-core/70 bg-teal-surface shadow-[0_0_44px_rgba(134,239,36,0.12)]"
                  : "border-teal-border bg-teal-surface/65 hover:border-lime-core/35"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-ivory">
                    {tier.label}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-ivory-muted">
                    {summary}
                  </p>
                </div>
                {isPopular ? (
                  <span className="shrink-0 rounded-full border border-lime-core/40 bg-lime-core/20 px-2.5 py-0.5 text-[11px] font-bold text-lime-bright">
                    Most Popular
                  </span>
                ) : null}
              </div>

              <div className="mt-5 border-b border-teal-border/70 pb-5">
                <div className="flex items-baseline gap-2">
                  <span className="tabular-nums-metric text-4xl font-bold tracking-tight text-ivory">
                    ${price}
                  </span>
                  <span className="text-sm text-ivory-muted">/mo</span>
                  {interval === "year" ? (
                    <span className="tabular-nums-metric text-xs text-ivory-subtle line-through">
                      ${tier.priceMonthlyUsd}/mo
                    </span>
                  ) : null}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px]">
                  {interval === "year" ? (
                    <span className="text-lime-bright">
                      Billed ${annualTotal}/yr · Save ${annualSavings}/yr
                    </span>
                  ) : (
                    <span className="text-ivory-subtle">
                      or ${tier.priceYearlyMonthlyUsd}/mo billed annually (save $
                      {annualSavings}/yr)
                    </span>
                  )}
                </div>

                <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-teal-deep/80 px-2.5 py-1 font-mono text-[11px] text-lime-bright/95">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-lime-core" aria-hidden="true" />
                  {tier.trialDays}-day free trial · -20% month 1 auto-applied
                </div>
              </div>

              <ul className="mt-5 flex-1 space-y-2.5 text-xs text-ivory-muted sm:text-[13px]">
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-bright"
                    aria-hidden="true"
                  />
                  <span>
                    Up to <strong className="text-ivory">{tier.maxDomains}</strong>{" "}
                    tracked {tier.maxDomains === 1 ? "domain" : "domains"}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-bright"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="tabular-nums-metric text-ivory">
                      {tier.maxDailyPrompts.toLocaleString()}
                    </strong>{" "}
                    daily grounded AI prompts
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-bright"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="tabular-nums-metric text-ivory">
                      {tier.monthlyContentGenerations}
                    </strong>{" "}
                    AEO &amp; comparison page runs/mo
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-bright"
                    aria-hidden="true"
                  />
                  <span>npm CLI + Remote OAuth 2.1 MCP + n8n Node</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-bright"
                    aria-hidden="true"
                  />
                  <span>Hosted Dynamic /llms.txt &amp; @parrotrank/edge</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      tier.offsiteCitationRadar
                        ? "text-lime-bright"
                        : "text-ivory-subtle"
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    Off-Site Citation Radar:{" "}
                    <strong
                      className={
                        tier.offsiteCitationRadar
                          ? "text-ivory"
                          : "text-ivory-subtle"
                      }
                    >
                      {tier.offsiteCitationRadar ? "Included" : "Growth+"}
                    </strong>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      tier.whiteLabelReports
                        ? "text-lime-bright"
                        : "text-ivory-subtle"
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    White-Label Client Reports:{" "}
                    <strong
                      className={
                        tier.whiteLabelReports
                          ? "text-ivory"
                          : "text-ivory-subtle"
                      }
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
                className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg py-3 text-xs font-bold tracking-tight transition disabled:opacity-50 sm:text-sm ${
                  isPopular
                    ? "bg-lime-gradient text-teal-deep shadow-[0_0_24px_rgba(134,239,36,0.2)] hover:brightness-110"
                    : "border border-teal-border bg-teal-deep text-ivory hover:border-lime-core/60 hover:text-lime-bright"
                }`}
              >
                <span>
                  {busySlug === slug
                    ? "Opening Polar Checkout..."
                    : `Start ${tier.trialDays}-Day Free Trial`}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </article>
          );
        })}
      </section>

      {/* Bottom Row: Open-Source Self-Host + Burst Credit Packs + Embedded Enterprise */}
      <section
        aria-label="Self-hosted, burst credits, and embedded options"
        className="mt-8 grid gap-6 lg:grid-cols-3"
      >
        <div className="surface-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-bright">
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              Open-Source AGPLv3
            </div>
            <h3 className="mt-2 text-base font-bold text-ivory">
              Self-Host Free Forever
            </h3>
            <div className="mt-2 font-mono text-2xl font-bold text-lime-bright">
              $0 <span className="text-xs font-normal text-ivory-muted">/ forever (BYOK)</span>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-ivory-muted">
              Full dashboard, CLI, Remote MCP, and pg-boss worker in 2 Docker
              containers under 512MB RAM. Bring Your Own API Keys (AES-256-GCM
              encrypted) with zero artificial paywalls.
            </p>
          </div>
          <Link
            href="/docs/quickstart"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-lime-bright hover:underline"
          >
            Deploy with Docker Compose
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="surface-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-beak-amber">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Non-Expiring Add-On
            </div>
            <h3 className="mt-2 text-base font-bold text-ivory">
              Burst Credit Packs
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-ivory-muted">
              Running a large site migration or client launch? Add on-demand
              credits to any Cloud plan without upgrading your monthly tier.
            </p>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busySlug === "burst-25"}
              onClick={() => void startPolarCheckout("burst-25")}
              className="rounded-lg border border-teal-border bg-teal-deep px-3 py-2.5 text-center transition hover:border-lime-core/50 disabled:opacity-50"
            >
              <div className="tabular-nums-metric text-sm font-bold text-ivory">
                $25
              </div>
              <div className="font-mono text-[11px] text-ivory-muted">
                {busySlug === "burst-25" ? "Opening..." : "+25 credits"}
              </div>
            </button>
            <button
              type="button"
              disabled={busySlug === "burst-75"}
              onClick={() => void startPolarCheckout("burst-75")}
              className="relative rounded-lg border border-lime-core/45 bg-teal-deep px-3 py-2.5 text-center transition hover:border-lime-bright disabled:opacity-50"
            >
              <span className="absolute -top-2 right-2 rounded-full bg-lime-core/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-lime-bright">
                Best value
              </span>
              <div className="tabular-nums-metric text-sm font-bold text-lime-bright">
                $75
              </div>
              <div className="font-mono text-[11px] text-ivory-muted">
                {busySlug === "burst-75" ? "Opening..." : "+90 credits"}
              </div>
            </button>
          </div>
        </div>

        <div className="surface-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-bright">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Embedded Infrastructure
            </div>
            <h3 className="mt-2 text-base font-bold text-ivory">
              ParrotRank-as-a-Service
            </h3>
            <div className="mt-2 font-mono text-2xl font-bold text-ivory">
              $499+ <span className="text-xs font-normal text-ivory-muted">/ month</span>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-ivory-muted">
              Embed ParrotRank AEO monitoring, dynamic{" "}
              <code className="font-mono text-lime-bright">/llms.txt</code>, and
              AI bot telemetry directly inside your CMS, website builder, or
              agency platform.
            </p>
          </div>
          <Link
            href="/docs/api"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-lime-bright hover:underline"
          >
            Read Embedded API Docs
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
