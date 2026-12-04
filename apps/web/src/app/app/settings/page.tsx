"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, CreditCard, KeyRound, Shield, Trash2 } from "lucide-react";
import {
  apiFetch,
  type ApiKeySummary,
  type ProviderStatus,
  type WorkspaceSummary,
} from "@/lib/api";
import {
  formatPlanLabel,
  isFreeCloudWorkspace,
  isInactiveCloudSubscription,
} from "@/lib/url-safety";
import { BrandLogo } from "@/components/brand-logo";

export default function SettingsPage() {
  const router = useRouter();
  const [mode, setMode] = useState<string>("self_hosted");
  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeySummary[]>([]);
  const [draftKeys, setDraftKeys] = useState<Record<string, string>>({});
  const [newKeyName, setNewKeyName] = useState("CLI / n8n Agent");
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [savingOffer, setSavingOffer] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    setError(null);
    try {
      const wsRes = await apiFetch<{
        mode?: string;
        workspaces: WorkspaceSummary[];
      }>("/v1/workspaces");
      if (wsRes.mode) setMode(wsRes.mode);
      const active = wsRes.workspaces[0];
      if (!active) return;
      setWorkspace(active);

      const [secRes, keysRes] = await Promise.all([
        apiFetch<{ providers: ProviderStatus[] }>(
          `/v1/workspaces/${active.id}/secrets`
        ),
        apiFetch<{ apiKeys: ApiKeySummary[] }>(
          `/v1/workspaces/${active.id}/api-keys`
        ),
      ]);
      setProviders(secRes.providers);
      setApiKeys(keysRes.apiKeys);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load";
      if (msg.includes("Unauthorized") || msg.includes("401")) {
        router.push("/auth");
        return;
      }
      setError(msg);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleSaveProvider(providerKey: string) {
    if (!workspace) return;
    const apiKey = draftKeys[providerKey]?.trim();
    if (!apiKey) return;
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/v1/workspaces/${workspace.id}/secrets`, {
        method: "PUT",
        body: JSON.stringify({ provider: providerKey, apiKey }),
      });
      setDraftKeys((prev) => ({ ...prev, [providerKey]: "" }));
      setMessage(`Encrypted and saved ${providerKey} key with AES-256-GCM.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function handleDeleteProvider(providerKey: string) {
    if (!workspace) return;
    setError(null);
    try {
      await apiFetch(`/v1/workspaces/${workspace.id}/secrets/${providerKey}`, {
        method: "DELETE",
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleCreateApiKey(e: React.FormEvent) {
    e.preventDefault();
    if (!workspace) return;
    setError(null);
    try {
      const res = await apiFetch<{ apiKey: { token: string } }>(
        `/v1/workspaces/${workspace.id}/api-keys`,
        {
          method: "POST",
          body: JSON.stringify({ name: newKeyName }),
        }
      );
      setRevealedToken(res.apiKey.token);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create key");
    }
  }

  async function handleAcceptSaveOffer() {
    if (!workspace) return;
    setSavingOffer(true);
    setError(null);
    try {
      const res = await apiFetch<{ offer: string; discountCode: string }>(
        `/v1/workspaces/${workspace.id}/billing/save-offer`,
        {
          method: "POST",
          body: JSON.stringify({ reason: "dashboard_retention_modal" }),
        }
      );
      setShowCancelModal(false);
      setMessage(
        `Retention offer activated: ${res.offer} (code ${res.discountCode}).`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to apply offer");
    } finally {
      setSavingOffer(false);
    }
  }

  const isFreePlan = isFreeCloudWorkspace(mode, workspace?.billing);
  const isInactivePlan = isInactiveCloudSubscription(mode, workspace?.billing);
  const hasManageablePaidPlan =
    mode === "cloud" &&
    !isFreePlan &&
    (workspace?.billing.status === "active" ||
      workspace?.billing.status === "trialing");

  return (
    <div className="min-h-screen bg-teal-canvas p-8 text-ivory">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ivory-muted hover:text-ivory"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <BrandLogo size="sm" />
        </div>

        <h1 className="mt-6 text-2xl font-bold tracking-[-0.03em] text-ivory">
          BYOK Provider Keys &amp; Agent API Keys
        </h1>
        <p className="mt-1 text-sm text-ivory-muted">
          In self-hosted mode, connect at least one AI provider key below. All
          secrets are encrypted at rest with AES-256-GCM in PostgreSQL.
        </p>

        {message ? (
          <div className="mt-4 rounded-lg border border-lime-core/40 bg-lime-core/10 px-4 py-3 text-sm text-lime-bright">
            {message}
          </div>
        ) : null}

        {error ? (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        ) : null}

        <section className="mt-8 space-y-4">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ivory-muted">
            <Shield className="h-4 w-4 text-lime-bright" />
            AI &amp; SERP Data Providers (BYOK)
          </h2>

          {providers.map((p) => (
            <div
              key={p.key}
              className="rounded-xl border border-teal-border bg-teal-surface/75 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold tracking-tight text-ivory">
                      {p.label}
                    </h3>
                    {p.configured ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-lime-core/15 px-2.5 py-0.5 text-[11px] font-semibold text-lime-bright">
                        <CheckCircle2 className="h-3 w-3" />
                        {p.source === "env" ? "From .env" : p.keyPreview}
                      </span>
                    ) : (
                      <span className="rounded-full bg-teal-deep px-2.5 py-0.5 text-[11px] text-ivory-subtle">
                        Not configured
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-ivory-muted">
                    {p.description}
                  </p>
                </div>
                {p.source === "workspace" ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteProvider(p.key)}
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-border px-2.5 py-1.5 text-xs text-ivory-muted hover:border-red-500/40 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                ) : null}
              </div>

              <div className="mt-4 flex gap-2">
                <input
                  type="password"
                  placeholder={`Enter ${p.label} API key...`}
                  value={draftKeys[p.key] ?? ""}
                  onChange={(e) =>
                    setDraftKeys((prev) => ({
                      ...prev,
                      [p.key]: e.target.value,
                    }))
                  }
                  className="flex-1 rounded-lg border border-teal-border bg-teal-deep px-3 py-2 font-mono text-xs text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
                />
                <button
                  type="button"
                  onClick={() => handleSaveProvider(p.key)}
                  className="rounded-lg bg-ivory px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:bg-lime-bright"
                >
                  Save Key
                </button>
              </div>
            </div>
          ))}
        </section>

        <section className="mt-10 rounded-xl border border-teal-border bg-teal-surface/75 p-6">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ivory">
            <KeyRound className="h-4 w-4 text-lime-bright" />
            Workspace API Keys (CLI, n8n &amp; Headless Agents)
          </h2>
          <p className="mt-1 text-xs text-ivory-muted">
            Use with{" "}
            <code className="font-mono text-lime-bright">
              PARROTRANK_API_KEY
            </code>{" "}
            in your terminal or n8n credentials so keys never enter LLM context.
          </p>

          <form onSubmit={handleCreateApiKey} className="mt-4 flex gap-2">
            <input
              type="text"
              required
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              className="flex-1 rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory outline-none focus:border-lime-core"
            />
            <button
              type="submit"
              className="bg-lime-gradient rounded-lg px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110"
            >
              Generate Key
            </button>
          </form>

          {revealedToken ? (
            <div className="mt-4 rounded-lg border border-beak-amber/50 bg-beak-amber/10 p-3 font-mono text-xs text-amber-200">
              Copy this token now (it will not be shown again):
              <div className="mt-1 break-all select-all text-ivory">
                {revealedToken}
              </div>
            </div>
          ) : null}

          <div className="mt-4 divide-y divide-teal-border/70">
            {apiKeys.map((k) => (
              <div
                key={k.id}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <span className="font-medium text-ivory">{k.name}</span>
                <span className="font-mono text-ivory-subtle">
                  {k.start}••••
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Subscription, Burst Credits & Cancellation Save Flow (Polar.sh) */}
        <section className="mt-8 rounded-xl border border-teal-border bg-teal-surface/75 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ivory">
                <CreditCard className="h-4 w-4 text-lime-bright" />
                Subscription &amp; Burst Credits (Polar.sh)
              </h2>
              <p className="mt-1 text-xs text-ivory-muted">
                Active Plan:{" "}
                <span
                  className={`font-mono font-semibold ${
                    isFreePlan || isInactivePlan
                      ? "text-beak-amber"
                      : "text-lime-bright"
                  }`}
                >
                  {formatPlanLabel(workspace?.billing.planTier)}
                </span>{" "}
                · Status:{" "}
                <span className="font-mono text-ivory">
                  {workspace?.billing.status ?? "active"}
                </span>{" "}
                · Burst Credits:{" "}
                <span className="font-mono text-beak-amber">
                  {workspace?.billing.burstCreditsBalance ?? 0}
                </span>
              </p>
              {isFreePlan ? (
                <div className="mt-2 inline-flex items-center rounded-full border border-beak-amber/40 bg-beak-amber/10 px-2.5 py-0.5 text-[11px] font-semibold text-beak-amber">
                  Free Plan — Upgrade to enable live AI tracking
                </div>
              ) : isInactivePlan ? (
                <div className="mt-2 inline-flex items-center rounded-full border border-beak-amber/40 bg-beak-amber/10 px-2.5 py-0.5 text-[11px] font-semibold text-beak-amber">
                  Subscription inactive — Upgrade to resume live AI tracking
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/pricing"
                className="bg-lime-gradient rounded-lg px-4 py-2 text-xs font-bold text-teal-deep hover:brightness-110"
              >
                {isFreePlan
                  ? "Upgrade to Cloud Plan"
                  : "Upgrade / Buy Burst Pack"}
              </Link>
              {hasManageablePaidPlan ? (
                <button
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                  className="rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2 text-xs font-medium text-ivory-muted hover:border-beak-amber/50 hover:text-ivory"
                >
                  Manage / Cancel Plan
                </button>
              ) : null}
            </div>
          </div>

          {showCancelModal ? (
            <div className="mt-5 rounded-xl border border-beak-amber/50 bg-teal-deep p-5">
              <div className="font-mono text-[11px] uppercase text-beak-amber">
                Before you leave — Exclusive Retention Offer
              </div>
              <h3 className="mt-1 text-base font-bold text-ivory">
                Keep your historical AI citation data &amp; get 50% off the next 3 months
              </h3>
              <p className="mt-1 text-xs text-ivory-muted">
                Stay subscribed at half price for 3 billing cycles so your daily
                Share-of-Voice history and hosted /llms.txt stay live without interruption.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={savingOffer}
                  onClick={() => void handleAcceptSaveOffer()}
                  className="bg-lime-gradient rounded-lg px-4 py-2 text-xs font-bold text-teal-deep hover:brightness-110 disabled:opacity-50"
                >
                  {savingOffer
                    ? "Applying 50% Off..."
                    : "Claim 50% Off × 3 Months"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  className="rounded-lg border border-teal-border px-3.5 py-2 text-xs text-ivory-muted hover:text-ivory"
                >
                  Close
                </button>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
