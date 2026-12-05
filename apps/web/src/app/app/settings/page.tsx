"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Shield,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  apiFetch,
  type ApiKeySummary,
  type ProviderStatus,
  type WorkspaceSummary,
} from "@/lib/api";
import { API_URL, authClient } from "@/lib/auth-client";
import {
  buildAuthRedirectUrl,
  formatAuthErrorMessage,
  formatPlanLabel,
  isFreeCloudWorkspace,
  isInactiveCloudSubscription,
  isSafeHttpUrl,
} from "@/lib/url-safety";
import { BrandLogo } from "@/components/brand-logo";
import { CopyButton } from "@/components/app/copy-button";
import { EmptyState } from "@/components/app/empty-state";
import { SettingsSkeleton } from "@/components/app/skeletons";
import { StatusBanner } from "@/components/app/status-banner";
import { UserIdentityCard } from "@/components/app/user-badge";
import { GitHubIcon, GoogleIcon } from "@/components/auth/social-icons";

export default function SettingsPage() {
  const router = useRouter();
  const { data: sessionData } = authClient.useSession();
  const currentUser = sessionData?.user ?? null;

  const [mode, setMode] = useState<string>("self_hosted");
  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeySummary[]>([]);
  const [linkedProviders, setLinkedProviders] = useState<string[]>([]);
  const [availableOAuth, setAvailableOAuth] = useState<{
    google: boolean;
    github: boolean;
  }>({ google: false, github: false });
  const [linkingProvider, setLinkingProvider] = useState<
    "google" | "github" | null
  >(null);
  const [signingOut, setSigningOut] = useState(false);
  const [loading, setLoading] = useState(true);

  const [draftKeys, setDraftKeys] = useState<Record<string, string>>({});
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const [savingProvider, setSavingProvider] = useState<string | null>(null);
  const [deletingProvider, setDeletingProvider] = useState<string | null>(null);
  const [confirmDeleteProvider, setConfirmDeleteProvider] = useState<
    string | null
  >(null);

  const [newKeyName, setNewKeyName] = useState("CLI / n8n Agent");
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [savingOffer, setSavingOffer] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(
    async (initialError: string | null = null) => {
      setLoading(true);
      setError(initialError);
    try {
      const wsRes = await apiFetch<{
        mode?: string;
        workspaces: WorkspaceSummary[];
      }>("/v1/workspaces");
      if (wsRes.mode) setMode(wsRes.mode);
      const active = wsRes.workspaces[0];
      if (!active) {
        setWorkspace(null);
        return;
      }
      setWorkspace(active);

      const [secRes, keysRes, accountsRes, authProvidersRes] = await Promise.all([
        apiFetch<{ providers: ProviderStatus[] }>(
          `/v1/workspaces/${active.id}/secrets`
        ),
        apiFetch<{ apiKeys: ApiKeySummary[] }>(
          `/v1/workspaces/${active.id}/api-keys`
        ),
        authClient.listAccounts().catch(() => ({ data: null })),
        fetch(`${API_URL}/v1/public/auth-providers`, {
          method: "GET",
          credentials: "include",
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setProviders(secRes.providers);
      setApiKeys(keysRes.apiKeys);
      if (Array.isArray(accountsRes?.data)) {
        setLinkedProviders(
          accountsRes.data.map((a: { providerId: string }) => a.providerId)
        );
      }
      if (authProvidersRes?.providers) {
        setAvailableOAuth({
          google: Boolean(authProvidersRes.providers.google),
          github: Boolean(authProvidersRes.providers.github),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load";
      if (msg.includes("Unauthorized") || msg.includes("401")) {
        router.push("/auth?next=/app/settings");
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [router]);

  const refreshSecrets = useCallback(async (workspaceId: string) => {
    const secRes = await apiFetch<{ providers: ProviderStatus[] }>(
      `/v1/workspaces/${workspaceId}/secrets`
    );
    setProviders(secRes.providers);
  }, []);

  const refreshApiKeys = useCallback(async (workspaceId: string) => {
    const keysRes = await apiFetch<{ apiKeys: ApiKeySummary[] }>(
      `/v1/workspaces/${workspaceId}/api-keys`
    );
    setApiKeys(keysRes.apiKeys);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    const wsRes = await apiFetch<{
      mode?: string;
      workspaces: WorkspaceSummary[];
    }>("/v1/workspaces");
    if (wsRes.mode) setMode(wsRes.mode);
    setWorkspace(wsRes.workspaces[0] ?? null);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errCode = params.get("error");
    const errDesc = params.get("error_description");
    const initialError =
      errCode || errDesc ? formatAuthErrorMessage(errCode, errDesc) : null;
    if (!initialError && params.get("linked") === "1") {
      setMessage("OAuth sign-in provider linked to your account.");
    }
    void loadAll(initialError);
  }, [loadAll]);

  const handleLinkProvider = useCallback(async (provider: "google" | "github") => {
    setLinkingProvider(provider);
    setError(null);
    setMessage(null);
    try {
      const origin = window.location.origin;
      const res = await authClient.linkSocial({
        provider,
        callbackURL: buildAuthRedirectUrl(origin, "/app/settings?linked=1"),
        errorCallbackURL: buildAuthRedirectUrl(origin, "/app/settings"),
      });
      if (res?.error) {
        throw new Error(
          res.error.message ?? `Failed to link ${provider} account.`
        );
      }
      if (!res?.data?.url) {
        setLinkingProvider(null);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Unable to connect ${provider}`
      );
      setLinkingProvider(null);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.push("/auth");
    } finally {
      setSigningOut(false);
    }
  }, [router]);

  useEffect(() => {
    if (!showCancelModal) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setShowCancelModal(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showCancelModal]);

  const handleSaveProvider = useCallback(
    async (providerKey: string) => {
      if (!workspace) return;
      const apiKey = draftKeys[providerKey]?.trim();
      if (!apiKey) {
        setError("Enter an API key before saving.");
        return;
      }
      setSavingProvider(providerKey);
      setError(null);
      setMessage(null);
      try {
        await apiFetch(`/v1/workspaces/${workspace.id}/secrets`, {
          method: "PUT",
          body: JSON.stringify({ provider: providerKey, apiKey }),
        });
        setDraftKeys((prev) => ({ ...prev, [providerKey]: "" }));
        setVisibleKeys((prev) => ({ ...prev, [providerKey]: false }));
        setMessage(
          `Encrypted and saved ${providerKey} key with AES-256-GCM.`
        );
        await refreshSecrets(workspace.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Save failed");
      } finally {
        setSavingProvider(null);
      }
    },
    [draftKeys, refreshSecrets, workspace]
  );

  const handleDeleteProvider = useCallback(
    async (providerKey: string) => {
      if (!workspace) return;
      setDeletingProvider(providerKey);
      setError(null);
      setMessage(null);
      try {
        await apiFetch(
          `/v1/workspaces/${workspace.id}/secrets/${providerKey}`,
          {
            method: "DELETE",
          }
        );
        setConfirmDeleteProvider(null);
        setMessage(`Removed ${providerKey} workspace key.`);
        await refreshSecrets(workspace.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Delete failed");
      } finally {
        setDeletingProvider(null);
      }
    },
    [refreshSecrets, workspace]
  );

  const handleCreateApiKey = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!workspace) return;
      const trimmedName = newKeyName.trim();
      if (!trimmedName) {
        setError("Enter a label for the new Workspace API key.");
        return;
      }
      setCreatingKey(true);
      setError(null);
      setMessage(null);
      try {
        const res = await apiFetch<{ apiKey: { token: string } }>(
          `/v1/workspaces/${workspace.id}/api-keys`,
          {
            method: "POST",
            body: JSON.stringify({ name: trimmedName }),
          }
        );
        setRevealedToken(res.apiKey.token);
        setMessage(
          `Created Workspace API key "${trimmedName}". Copy it now — it will not be shown again.`
        );
        await refreshApiKeys(workspace.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to create key");
      } finally {
        setCreatingKey(false);
      }
    },
    [newKeyName, refreshApiKeys, workspace]
  );

  const handleAcceptSaveOffer = useCallback(async () => {
    if (!workspace) return;
    setSavingOffer(true);
    setError(null);
    setMessage(null);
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
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to apply offer");
    } finally {
      setSavingOffer(false);
    }
  }, [refreshWorkspace, workspace]);

  const isFreePlan = isFreeCloudWorkspace(mode, workspace?.billing);
  const isInactivePlan = isInactiveCloudSubscription(mode, workspace?.billing);
  const hasManageablePaidPlan =
    mode === "cloud" &&
    !isFreePlan &&
    (workspace?.billing.status === "active" ||
      workspace?.billing.status === "trialing");

  const configuredCount = providers.filter((p) => p.configured).length;

  return (
    <main
      id="main-content"
      className="min-h-screen bg-teal-canvas px-4 py-6 text-ivory sm:px-6 lg:p-8"
    >
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-border bg-teal-surface/70 px-3 py-1.5 text-xs font-medium text-ivory-muted transition hover:border-lime-core/50 hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Dashboard
          </Link>
          <Link
            href="/app"
            className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
          >
            <BrandLogo size="sm" />
          </Link>
        </div>

        <div className="mt-6">
          <h1 className="text-2xl font-bold tracking-[-0.03em] text-ivory">
            BYOK Provider Keys &amp; Agent API Keys
          </h1>
          <p className="mt-1 text-sm text-ivory-muted">
            In self-hosted mode, connect at least one AI provider key below. All
            secrets are encrypted at rest with AES-256-GCM in PostgreSQL.
          </p>
        </div>

        {message ? (
          <StatusBanner
            variant="success"
            message={message}
            onDismiss={() => setMessage(null)}
            className="mt-5"
          />
        ) : null}

        {error ? (
          <StatusBanner
            variant="error"
            message={error}
            onDismiss={() => setError(null)}
            className="mt-5"
          />
        ) : null}

        {loading ? (
          <SettingsSkeleton />
        ) : (
          <>
            <section
              aria-labelledby="byok-providers-heading"
              className="mt-8 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="byok-providers-heading"
                  className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ivory-muted"
                >
                  <Shield className="h-4 w-4 text-lime-bright" aria-hidden="true" />
                  AI &amp; SERP Data Providers (BYOK)
                </h2>
                <span className="font-mono text-[11px] text-ivory-subtle">
                  {configuredCount} of {providers.length} configured
                </span>
              </div>

              {providers.map((p) => {
                const draftValue = draftKeys[p.key] ?? "";
                const isVisible = Boolean(visibleKeys[p.key]);
                const isSaving = savingProvider === p.key;
                const isDeleting = deletingProvider === p.key;
                const isConfirmingDelete = confirmDeleteProvider === p.key;
                const inputId = `provider-key-${p.key}`;

                return (
                  <div
                    key={p.key}
                    className="rounded-xl border border-teal-border bg-teal-surface/75 p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold tracking-tight text-ivory">
                            {p.label}
                          </h3>
                          {p.configured ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-lime-core/15 px-2.5 py-0.5 text-[11px] font-semibold text-lime-bright">
                              <CheckCircle2
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              {p.source === "env" ? "From .env" : p.keyPreview}
                            </span>
                          ) : (
                            <span className="rounded-full border border-teal-border bg-teal-deep px-2.5 py-0.5 text-[11px] text-ivory-subtle">
                              Not configured
                            </span>
                          )}
                          {p.docsUrl && isSafeHttpUrl(p.docsUrl) ? (
                            <a
                              href={p.docsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-ivory-muted transition hover:text-lime-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                            >
                              Get key
                              <ExternalLink
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            </a>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-ivory-muted">
                          {p.description}
                        </p>
                        {p.engines.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {p.engines.map((engine) => (
                              <span
                                key={engine}
                                className="rounded border border-teal-border/80 bg-teal-deep px-2 py-0.5 font-mono text-[10px] text-ivory-subtle"
                              >
                                {engine}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      {p.source === "workspace" ? (
                        isConfirmingDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDeleteProvider(p.key)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/50 bg-red-500/15 px-2.5 py-1.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-50"
                            >
                              {isDeleting ? (
                                <Loader2
                                  className="h-3 w-3 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : null}
                              {isDeleting ? "Removing..." : "Confirm remove"}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteProvider(null)}
                              className="rounded-lg border border-teal-border px-2.5 py-1.5 text-xs text-ivory-muted transition hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProvider(p.key)}
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-border px-2.5 py-1.5 text-xs text-ivory-muted transition hover:border-red-500/40 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        )
                      ) : null}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveProvider(p.key);
                      }}
                      className="mt-4 flex flex-col gap-2 sm:flex-row"
                    >
                      <label htmlFor={inputId} className="sr-only">
                        {p.label} API key
                      </label>
                      <div className="relative flex-1">
                        <input
                          id={inputId}
                          type={isVisible ? "text" : "password"}
                          autoComplete="off"
                          spellCheck={false}
                          placeholder={
                            p.configured
                              ? `Rotate ${p.label} API key...`
                              : `Enter ${p.label} API key...`
                          }
                          value={draftValue}
                          onChange={(e) =>
                            setDraftKeys((prev) => ({
                              ...prev,
                              [p.key]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-teal-border bg-teal-deep py-2 pl-3 pr-9 font-mono text-xs text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleKeys((prev) => ({
                              ...prev,
                              [p.key]: !prev[p.key],
                            }))
                          }
                          aria-label={
                            isVisible
                              ? `Hide ${p.label} API key`
                              : `Show ${p.label} API key`
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ivory-subtle transition hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                        >
                          {isVisible ? (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={isSaving || !draftValue.trim()}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ivory px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:bg-lime-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isSaving ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : null}
                        {isSaving
                          ? "Encrypting..."
                          : p.configured
                          ? "Update Key"
                          : "Save Key"}
                      </button>
                    </form>
                  </div>
                );
              })}
            </section>

            <section
              aria-labelledby="workspace-api-keys-heading"
              className="mt-10 rounded-xl border border-teal-border bg-teal-surface/75 p-5 sm:p-6"
            >
              <h2
                id="workspace-api-keys-heading"
                className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ivory"
              >
                <KeyRound
                  className="h-4 w-4 text-lime-bright"
                  aria-hidden="true"
                />
                Workspace API Keys (CLI, n8n &amp; Headless Agents)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ivory-muted">
                Use with{" "}
                <code className="font-mono text-lime-bright">
                  PARROTRANK_API_KEY
                </code>{" "}
                in your terminal or n8n credentials so keys never enter LLM
                context.
              </p>

              <form
                onSubmit={handleCreateApiKey}
                className="mt-4 flex flex-col gap-2 sm:flex-row"
              >
                <label htmlFor="new-api-key-name" className="sr-only">
                  Workspace API key label
                </label>
                <input
                  id="new-api-key-name"
                  type="text"
                  required
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key label (e.g. GitHub Actions CI)"
                  className="flex-1 rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
                />
                <button
                  type="submit"
                  disabled={creatingKey || !newKeyName.trim()}
                  className="bg-lime-gradient inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
                >
                  {creatingKey ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : null}
                  {creatingKey ? "Generating..." : "Generate Key"}
                </button>
              </form>

              {revealedToken ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-4 rounded-xl border border-beak-amber/50 bg-beak-amber/10 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-amber-200">
                      Copy this token now (it will not be shown again):
                    </span>
                    <div className="flex items-center gap-1.5">
                      <CopyButton
                        text={revealedToken}
                        label="Copy Token"
                        copiedLabel="Copied Token"
                        ariaLabel="Copy newly generated workspace API token"
                      />
                      <button
                        type="button"
                        onClick={() => setRevealedToken(null)}
                        aria-label="Hide revealed API token"
                        className="rounded-lg border border-beak-amber/40 p-1.5 text-amber-200 transition hover:bg-teal-deep/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 break-all rounded-lg border border-beak-amber/30 bg-teal-deep/80 px-3 py-2 font-mono text-xs select-all text-ivory">
                    {revealedToken}
                  </div>
                </div>
              ) : null}

              {apiKeys.length === 0 ? (
                <EmptyState
                  icon={<KeyRound className="h-4 w-4" />}
                  title="No workspace API keys yet"
                  description="Generate a scoped key above to authenticate the parrotrank CLI or n8n automation nodes."
                  className="mt-5 py-7"
                />
              ) : (
                <div className="mt-4 divide-y divide-teal-border/70">
                  {apiKeys.map((k) => (
                    <div
                      key={k.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-ivory">
                          {k.name ?? "Unnamed key"}
                        </span>
                      </div>
                      <span className="font-mono text-ivory-subtle">
                        {k.start ?? "pr_"}••••
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Subscription, Burst Credits & Cancellation Save Flow (Polar.sh) */}
            <section
              aria-labelledby="billing-heading"
              className="mt-8 rounded-xl border border-teal-border bg-teal-surface/75 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2
                    id="billing-heading"
                    className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ivory"
                  >
                    <CreditCard
                      className="h-4 w-4 text-lime-bright"
                      aria-hidden="true"
                    />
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
                    className="bg-lime-gradient rounded-lg px-4 py-2 text-xs font-bold text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright"
                  >
                    {isFreePlan
                      ? "Upgrade to Cloud Plan"
                      : "Upgrade / Buy Burst Pack"}
                  </Link>
                  {hasManageablePaidPlan ? (
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(true)}
                      aria-expanded={showCancelModal}
                      aria-controls="retention-offer-panel"
                      className="rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2 text-xs font-medium text-ivory-muted transition hover:border-beak-amber/50 hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                    >
                      Manage / Cancel Plan
                    </button>
                  ) : null}
                </div>
              </div>

              {showCancelModal ? (
                <div
                  id="retention-offer-panel"
                  role="region"
                  aria-labelledby="cancel-save-heading"
                  className="mt-5 rounded-xl border border-beak-amber/50 bg-teal-deep p-5"
                >
                  <div className="font-mono text-[11px] uppercase text-beak-amber">
                    Before you leave — Exclusive Retention Offer
                  </div>
                  <h3
                    id="cancel-save-heading"
                    className="mt-1 text-base font-bold text-ivory"
                  >
                    Keep your historical AI citation data &amp; get 50% off the
                    next 3 months
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-ivory-muted">
                    Stay subscribed at half price for 3 billing cycles so your
                    daily Share-of-Voice history and hosted /llms.txt stay live
                    without interruption.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={savingOffer}
                      onClick={() => void handleAcceptSaveOffer()}
                      className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
                    >
                      {savingOffer ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : null}
                      {savingOffer
                        ? "Applying 50% Off..."
                        : "Claim 50% Off × 3 Months"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(false)}
                      className="rounded-lg border border-teal-border px-3.5 py-2 text-xs text-ivory-muted transition hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : null}
            </section>

            {/* Account & Connected OAuth Sign-In */}
            {currentUser ? (
              <section
                aria-labelledby="account-signin-heading"
                className="mt-8 rounded-xl border border-teal-border bg-teal-surface/75 p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2
                      id="account-signin-heading"
                      className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ivory"
                    >
                      <UserCheck
                        className="h-4 w-4 text-lime-bright"
                        aria-hidden="true"
                      />
                      Account &amp; Connected Sign-In
                    </h2>
                    <p className="mt-1 text-xs text-ivory-muted">
                      Passwordless OAuth authentication. Link Google and GitHub
                      when both share your verified email.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-border bg-teal-deep px-3 py-1.5 text-xs font-medium text-ivory-muted transition hover:border-lime-core/50 hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    {signingOut ? "Signing out..." : "Sign out"}
                  </button>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <UserIdentityCard user={currentUser} className="p-3" />

                  <div className="flex flex-wrap items-center gap-2.5">
                    {(
                      [
                        {
                          id: "google",
                          label: "Google",
                          available: availableOAuth.google,
                          icon: <GoogleIcon className="h-4 w-4 shrink-0" />,
                        },
                        {
                          id: "github",
                          label: "GitHub",
                          available: availableOAuth.github,
                          icon: <GitHubIcon className="h-4 w-4 shrink-0" />,
                        },
                      ] as const
                    ).map((item) => {
                      const isConnected = linkedProviders.includes(item.id);
                      if (isConnected) {
                        return (
                          <span
                            key={item.id}
                            className="inline-flex items-center gap-2 rounded-lg border border-lime-core/40 bg-lime-core/10 px-3 py-2 text-xs font-semibold text-lime-bright"
                          >
                            {item.icon}
                            <span>{item.label} connected</span>
                          </span>
                        );
                      }
                      if (!item.available) {
                        return (
                          <span
                            key={item.id}
                            className="inline-flex items-center gap-2 rounded-lg border border-teal-border bg-teal-deep/70 px-3 py-2 text-xs text-ivory-subtle"
                          >
                            {item.icon}
                            <span>{item.label} unavailable</span>
                          </span>
                        );
                      }
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={linkingProvider !== null}
                          onClick={() => void handleLinkProvider(item.id)}
                          className="inline-flex items-center gap-2 rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-xs font-semibold text-ivory transition hover:border-lime-core/60 hover:text-lime-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 disabled:opacity-50"
                        >
                          {linkingProvider === item.id ? (
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            item.icon
                          )}
                          <span>
                            {linkingProvider === item.id
                              ? `Connecting ${item.label}...`
                              : `Connect ${item.label}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
