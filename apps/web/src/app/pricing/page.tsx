"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Sparkles, Tag, Zap } from "lucide-react";
import { PolarEmbedCheckout } from "@polar-sh/checkout/embed";
import { PLAN_LIMITS } from "@parrotrank/core/config";
import { MarketingHeader } from "@/components/marketing-header";
import { apiFetch, type WorkspaceSummary } from "@/lib/api";
import { trackDataFastGoal } from "@/components/datafast-script";

export default function PricingPage() {
  const router = useRouter();
  const [interval, setInterval] = useState<"month" | "year">("year");
  const [icpSegment, setIcpSegment] = useState<
    "ai_agent_builder" | "saas_founder" | "agency" | "developer"
  >("saas_founder");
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
    <div className="min-h-screen bg-teal-canvas bg-teal-radial text-ivory">
      <MarketingHeader />

      <main className="mx-auto max-w-6xl px-6 py-14">
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-lime-core/40 bg-lime-core/15 px-3.5 py-1 text-xs font-semibold text-lime-bright">
            <Tag className="h-3.5 w-3.5" />
            Auto-Coupon Applied: 20% Off Month 1 (Code LAUNCH20) · 7-Day Free Trial
          </div>
          <h1 className="mt-5 text-4xl font-bold tracking-[-0.035em] text-ivory sm:text-5xl">
            Predictable Cloud Plans — or Self-Host Free Forever
          </h1>
          <p className="mt-3 text-sm text-ivory-muted">
            Every Cloud tier bundles OpenAI, Perplexity, Anthropic, and Google AI
            Overview data with zero API key headaches. Powered by Polar.sh MoR
            (global VAT handled automatically).
          </p>

          {/* Interval Toggle + ICP selector */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
            <div className="inline-flex rounded-xl border border-teal-border bg-teal-deep p-1 text-xs">
              <button
                type="button"
                onClick={() => setInterval("month")}
                className={`rounded-lg px-4 py-2 font-semibold transition ${
                  interval === "month"
                    ? "bg-teal-surface text-ivory"
                    : "text-ivory-muted hover:text-ivory"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setInterval("year")}
                className={`rounded-lg px-4 py-2 font-bold transition ${
                  interval === "year"
                    ? "bg-lime-gradient text-teal-deep"
                    : "text-ivory-muted hover:text-ivory"
                }`}
              >
                Annual (Save 25%)
              </button>
            </div>

            <select
              aria-label="Your role"
              value={icpSegment}
              onChange={(e) =>
                setIcpSegment(
                  e.target.value as
                    | "ai_agent_builder"
                    | "saas_founder"
                    | "agency"
                    | "developer"
                )
              }
              className="rounded-xl border border-teal-border bg-teal-deep px-3.5 py-2.5 text-xs text-ivory outline-none focus:border-lime-core"
            >
              <option value="saas_founder">Role: SaaS Founder</option>
              <option value="ai_agent_builder">Role: AI Agent Builder (OpenClaw / Claude)</option>
              <option value="agency">Role: SEO / AEO Agency</option>
              <option value="developer">Role: Developer / Technical Team</option>
            </select>
          </div>
        </div>

        {notice ? (
          <div className="mx-auto mt-6 max-w-3xl rounded-xl border border-beak-amber/40 bg-beak-amber/10 px-4 py-3 text-center text-xs text-amber-200">
            {notice}
          </div>
        ) : null}

        {/* 3 Main Cloud Tiers */}
        <section className="mt-10 grid gap-6 md:grid-cols-3">
          {cloudTiers.map((tier) => {
            const slug = `${tier.tier}-${interval === "year" ? "yearly" : "monthly"}`;
            const price =
              interval === "year"
                ? tier.priceYearlyMonthlyUsd
                : tier.priceMonthlyUsd;
            const isPopular = tier.tier === "growth";

            return (
              <div
                key={tier.tier}
                className={`flex flex-col rounded-2xl border p-6 ${
                  isPopular
                    ? "border-lime-core/70 bg-teal-surface shadow-[0_0_40px_rgba(134,239,36,0.1)]"
                    : "border-teal-border bg-teal-surface/65"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold tracking-tight text-ivory">
                    {tier.label}
                  </h2>
                  {isPopular ? (
                    <span className="rounded-full bg-lime-core/20 px-2.5 py-0.5 text-[11px] font-bold text-lime-bright">
                      Most Popular
                    </span>
                  ) : null}
                </div>

                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight text-ivory">
                    ${price}
                  </span>
                  <span className="text-sm text-ivory-muted">/mo</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-lime-bright/90">
                  7-day free trial · -20% first month auto-applied
                </div>

                <ul className="mt-6 flex-1 space-y-2.5 text-xs text-ivory-muted">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" />
                    Up to <strong className="text-ivory">{tier.maxDomains}</strong> domain(s)
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" />
                    <strong className="text-ivory">{tier.maxDailyPrompts}</strong> daily AI prompts
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" />
                    <strong className="text-ivory">{tier.monthlyContentGenerations}</strong> AEO comparison runs/mo
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" />
                    npm CLI + Remote OAuth 2.1 MCP + n8n Node
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" />
                    Hosted Dynamic /llms.txt &amp; @parrotrank/edge
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" />
                    Off-Site Citation Radar:{" "}
                    <strong className="text-ivory">
                      {tier.offsiteCitationRadar ? "Included" : "Growth+"}
                    </strong>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-lime-bright" />
                    White-label Reports:{" "}
                    <strong className="text-ivory">
                      {tier.whiteLabelReports ? "Included" : "Agency"}
                    </strong>
                  </li>
                </ul>

                <button
                  type="button"
                  disabled={busySlug === slug}
                  onClick={() => void startPolarCheckout(slug)}
                  className={`mt-6 w-full rounded-lg py-2.5 text-xs font-bold tracking-tight transition disabled:opacity-50 ${
                    isPopular
                      ? "bg-lime-gradient text-teal-deep hover:brightness-110"
                      : "border border-teal-border bg-teal-deep text-ivory hover:border-lime-core/60 hover:text-lime-bright"
                  }`}
                >
                  {busySlug === slug
                    ? "Opening Polar Checkout..."
                    : `Start 7-Day Free Trial`}
                </button>
              </div>
            );
          })}
        </section>

        {/* Bottom Row: Open-Source Self-Host + Burst Credit Packs + Embedded Enterprise */}
        <section className="mt-8 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-teal-border bg-teal-surface/55 p-6">
            <h3 className="font-bold text-ivory">Open-Source Self-Host (AGPLv3)</h3>
            <div className="mt-2 text-2xl font-bold text-lime-bright">$0 / forever</div>
            <p className="mt-2 text-xs text-ivory-muted">
              Full dashboard, CLI, MCP, and pg-boss worker in 2 Docker containers
              under 512MB RAM. Bring Your Own API Keys (BYOK).
            </p>
            <Link
              href="/docs/quickstart"
              className="mt-4 inline-block text-xs font-semibold text-lime-bright hover:underline"
            >
              Deploy with Docker Compose →
            </Link>
          </div>

          <div className="rounded-2xl border border-teal-border bg-teal-surface/55 p-6">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-beak-amber">
              <Zap className="h-3.5 w-3.5" />
              Optional Burst Credit Packs
            </div>
            <h3 className="mt-1 font-bold text-ivory">Extra Campaign Runs</h3>
            <p className="mt-1 text-xs text-ivory-muted">
              Running a large migration or client launch? Add non-expiring burst
              credits on top of any subscription.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={busySlug === "burst-25"}
                onClick={() => void startPolarCheckout("burst-25")}
                className="flex-1 rounded-lg border border-teal-border bg-teal-deep py-2 text-xs font-semibold text-ivory hover:border-lime-core/50"
              >
                $25 (+25 runs)
              </button>
              <button
                type="button"
                disabled={busySlug === "burst-75"}
                onClick={() => void startPolarCheckout("burst-75")}
                className="flex-1 rounded-lg border border-teal-border bg-teal-deep py-2 text-xs font-semibold text-ivory hover:border-lime-core/50"
              >
                $75 (+90 runs)
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-teal-border bg-teal-surface/55 p-6">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-lime-bright">
              <Sparkles className="h-3.5 w-3.5" />
              Near-Zero Churn Infrastructure
            </div>
            <h3 className="mt-1 font-bold text-ivory">ParrotRank-as-a-Service</h3>
            <div className="mt-1 text-2xl font-bold text-ivory">$499+/mo</div>
            <p className="mt-1 text-xs text-ivory-muted">
              Embed ParrotRank AEO monitoring &amp; dynamic /llms.txt directly
              inside your CMS, website builder, or agency platform.
            </p>
            <Link
              href="/docs/api"
              className="mt-4 inline-block text-xs font-semibold text-lime-bright hover:underline"
            >
              Read Embedded API Docs →
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
