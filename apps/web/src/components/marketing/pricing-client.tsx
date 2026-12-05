"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, GitBranch, Sparkles, Tag, Zap } from "lucide-react";
import { PolarEmbedCheckout } from "@polar-sh/checkout/embed";
import { apiFetch, type WorkspaceSummary } from "@/lib/api";
import { trackDataFastGoal } from "@/components/datafast-script";
import { CloudPricingGrid } from "@/components/marketing/cloud-pricing-grid";

export function PricingClient() {
  const router = useRouter();
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function startBurstCheckout(slug: string) {
    setBusySlug(slug);
    setNotice(null);
    trackDataFastGoal("pricing_checkout_click", { slug });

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
        body: JSON.stringify({ slug }),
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
      <section
        aria-labelledby="pricing-hero-heading"
        className="mx-auto max-w-3xl text-center"
      >
        <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/[0.1] bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-muted">
          <Tag className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>
            Auto-Coupon Applied: 20% Off Month 1 (
            <code className="font-mono font-semibold text-ink">LAUNCH20</code>) ·
            7-Day Free Trial
          </span>
        </div>

        <h1
          id="pricing-hero-heading"
          className="heading-display text-display-gradient mt-5 text-4xl font-semibold sm:text-5xl"
        >
          Predictable Cloud Plans — or Self-Host Free Forever.
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
          Every Cloud plan bundles OpenAI, Perplexity, Anthropic, and Google AI
          Overview telemetry with zero API key setup. Billed via Polar.sh MoR
          with automatic global VAT invoicing.
        </p>
      </section>

      <div className="mt-8">
        <CloudPricingGrid showRoleSelector />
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

      {/* Bottom Row: Open-Source Self-Host + Burst Credit Packs + Embedded Enterprise */}
      <section
        aria-label="Self-hosted, burst credits, and embedded options"
        className="mt-10 grid gap-5 lg:grid-cols-3"
      >
        <div className="surface-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
              <GitBranch className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              Open-Source AGPLv3
            </div>
            <h2 className="mt-2 text-base font-semibold text-ink">
              Self-Host Free Forever
            </h2>
            <div className="mt-2 font-mono text-2xl font-semibold text-ink">
              $0{" "}
              <span className="text-xs font-normal text-ink-muted">
                / forever (BYOK)
              </span>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-ink-muted">
              Full dashboard, CLI, Remote MCP, and pg-boss worker in 2 Docker
              containers. Bring Your Own API Keys (AES-256-GCM encrypted) with
              zero artificial paywalls.
            </p>
          </div>
          <Link
            href="/docs/quickstart"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-primary transition hover:text-primary-hover"
          >
            Deploy with Docker Compose
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="surface-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
              <Zap className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              Non-Expiring Add-On
            </div>
            <h2 className="mt-2 text-base font-semibold text-ink">
              Burst Credit Packs
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              Running a large site migration or client launch? Add on-demand
              credits to any Cloud plan without upgrading your monthly tier.
            </p>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busySlug === "burst-25"}
              onClick={() => void startBurstCheckout("burst-25")}
              className="rounded-xl border border-white/[0.08] bg-recessed px-3 py-2.5 text-center transition hover:border-white/25 disabled:opacity-50"
            >
              <div className="tabular-nums-metric text-sm font-semibold text-ink">
                $25
              </div>
              <div className="font-mono text-[11px] text-ink-muted">
                {busySlug === "burst-25" ? "Opening..." : "+25 credits"}
              </div>
            </button>
            <button
              type="button"
              disabled={busySlug === "burst-75"}
              onClick={() => void startBurstCheckout("burst-75")}
              className="relative rounded-xl border border-primary/40 bg-recessed px-3 py-2.5 text-center transition hover:border-primary/70 disabled:opacity-50"
            >
              <span className="absolute -top-2 right-2 rounded-full border border-primary/35 bg-surface px-1.5 py-0.5 font-mono text-[9px] font-medium text-primary">
                Best value
              </span>
              <div className="tabular-nums-metric text-sm font-semibold text-ink">
                $75
              </div>
              <div className="font-mono text-[11px] text-ink-muted">
                {busySlug === "burst-75" ? "Opening..." : "+90 credits"}
              </div>
            </button>
          </div>
        </div>

        <div className="surface-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
              <Sparkles className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              Embedded Infrastructure
            </div>
            <h2 className="mt-2 text-base font-semibold text-ink">
              ParrotRank-as-a-Service
            </h2>
            <div className="mt-2 font-mono text-2xl font-semibold text-ink">
              $499+{" "}
              <span className="text-xs font-normal text-ink-muted">
                / month
              </span>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-ink-muted">
              Embed ParrotRank AEO monitoring, dynamic{" "}
              <code className="font-mono text-ink">/llms.txt</code>, and AI bot
              telemetry directly inside your CMS, website builder, or agency
              platform.
            </p>
          </div>
          <Link
            href="/docs/api"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-primary transition hover:text-primary-hover"
          >
            Read Embedded API Docs
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
