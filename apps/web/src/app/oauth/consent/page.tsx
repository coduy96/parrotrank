"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { apiFetch, type WorkspaceSummary } from "@/lib/api";
import { API_URL } from "@/lib/auth-client";
import { isAllowedRedirectUri } from "@/lib/url-safety";
import { BrandLogo } from "@/components/brand-logo";
import { OAuthConsentSkeleton } from "@/components/app/skeletons";
import { StatusBanner } from "@/components/app/status-banner";

interface VerifiedOAuthClient {
  clientName: string;
  redirectUri: string;
}

function ConsentForm() {
  const router = useRouter();
  const params = useSearchParams();

  const clientId = params.get("client_id") ?? "";
  const rawRedirectUri = params.get("redirect_uri") ?? "";
  const codeChallenge = params.get("code_challenge") ?? "";
  const state = params.get("state") ?? "";
  const scope = params.get("scope") ?? "read write mcp";
  const queryString = params.toString();

  const [verifiedClient, setVerifiedClient] =
    useState<VerifiedOAuthClient | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [selectedWs, setSelectedWs] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scopes = useMemo(
    () =>
      scope
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [scope]
  );

  useEffect(() => {
    let cancelled = false;

    async function verifyAndLoad() {
      setLoading(true);
      setClientError(null);
      setError(null);
      setVerifiedClient(null);

      // Strictly reject missing or disallowed redirect_uri schemes before any navigation or API call.
      if (
        !clientId.trim() ||
        !rawRedirectUri ||
        !isAllowedRedirectUri(rawRedirectUri)
      ) {
        if (!cancelled) {
          setClientError(
            "Invalid OAuth authorization request: missing client_id or disallowed redirect_uri scheme."
          );
          setLoading(false);
        }
        return;
      }

      try {
        const infoUrl = `${API_URL}/oauth/client-info?client_id=${encodeURIComponent(
          clientId
        )}&redirect_uri=${encodeURIComponent(rawRedirectUri)}`;

        // Fetch client verification and user workspaces in parallel to avoid a client waterfall.
        const [infoRes, wsRes] = await Promise.all([
          fetch(infoUrl, {
            method: "GET",
            credentials: "include",
          }),
          fetch(`${API_URL}/v1/workspaces`, {
            method: "GET",
            credentials: "include",
          }),
        ]);

        if (cancelled) return;

        if (infoRes.status === 401) {
          const returnTo = encodeURIComponent(`/oauth/consent?${queryString}`);
          router.push(`/auth?next=${returnTo}`);
          return;
        }

        const infoBody = (await infoRes.json().catch(() => null)) as {
          valid?: unknown;
          clientName?: unknown;
          redirectUri?: unknown;
          error?: unknown;
        } | null;

        if (cancelled) return;

        // Always block invalid/unregistered clients BEFORE checking session auth or enabling actions.
        if (
          !infoRes.ok ||
          !infoBody ||
          infoBody.valid !== true ||
          typeof infoBody.clientName !== "string" ||
          infoBody.clientName.trim().length === 0 ||
          typeof infoBody.redirectUri !== "string" ||
          !isAllowedRedirectUri(infoBody.redirectUri)
        ) {
          setClientError(
            typeof infoBody?.error === "string"
              ? `Unverified OAuth client: ${infoBody.error}`
              : "Unverified OAuth client or unregistered redirect URI. Authorization has been blocked."
          );
          setLoading(false);
          return;
        }

        if (wsRes.status === 401) {
          const returnTo = encodeURIComponent(`/oauth/consent?${queryString}`);
          router.push(`/auth?next=${returnTo}`);
          return;
        }

        if (!wsRes.ok) {
          const wsErr = (await wsRes
            .json()
            .catch(() => ({ error: wsRes.statusText }))) as {
            error?: unknown;
          };
          throw new Error(
            typeof wsErr.error === "string"
              ? wsErr.error
              : `Unable to load workspaces (${wsRes.status})`
          );
        }

        const wsBody = (await wsRes.json()) as {
          workspaces: WorkspaceSummary[];
        };

        if (!cancelled) {
          setVerifiedClient({
            clientName: infoBody.clientName.trim(),
            redirectUri: infoBody.redirectUri,
          });
          setWorkspaces(wsBody.workspaces);
          if (wsBody.workspaces[0]) setSelectedWs(wsBody.workspaces[0].id);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("Unauthorized") || msg.includes("401")) {
          const returnTo = encodeURIComponent(`/oauth/consent?${queryString}`);
          router.push(`/auth?next=${returnTo}`);
          return;
        }
        setClientError(
          msg || "Unable to verify OAuth client registration with server."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void verifyAndLoad();
    return () => {
      cancelled = true;
    };
  }, [clientId, queryString, rawRedirectUri, router]);

  const canAct =
    !loading &&
    !submitting &&
    !clientError &&
    verifiedClient !== null &&
    isAllowedRedirectUri(verifiedClient.redirectUri);

  const handleApprove = useCallback(async () => {
    if (!verifiedClient || !isAllowedRedirectUri(verifiedClient.redirectUri)) {
      setError("Cannot approve: OAuth client or redirect URI is not verified.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ redirectUrl: string }>("/oauth/approve", {
        method: "POST",
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: verifiedClient.redirectUri,
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
          state: state || undefined,
          scope,
          workspace_id: selectedWs || undefined,
        }),
      });
      if (!res.redirectUrl || !isAllowedRedirectUri(res.redirectUrl)) {
        throw new Error(
          "Blocked unsafe redirect URL returned by authorization server."
        );
      }
      window.location.href = res.redirectUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authorization failed");
      setSubmitting(false);
    }
  }, [clientId, codeChallenge, scope, selectedWs, state, verifiedClient]);

  const handleDeny = useCallback(() => {
    if (!verifiedClient || !isAllowedRedirectUri(verifiedClient.redirectUri)) {
      setError("Cannot redirect: OAuth redirect URI is not verified.");
      return;
    }
    try {
      const target = new URL(verifiedClient.redirectUri);
      target.searchParams.set("error", "access_denied");
      if (state) target.searchParams.set("state", state);
      const finalUrl = target.toString();
      if (!isAllowedRedirectUri(finalUrl)) {
        setError("Blocked unsafe redirect URI on deny.");
        return;
      }
      window.location.href = finalUrl;
    } catch {
      setError("Blocked invalid redirect URI on deny.");
    }
  }, [state, verifiedClient]);

  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center bg-teal-canvas bg-teal-radial px-4 py-8 text-ivory"
    >
      <div className="w-full max-w-md rounded-2xl border border-teal-border bg-teal-surface/95 p-6 shadow-2xl sm:p-8">
        <BrandLogo size="md" />

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-lime-bright">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            OAuth 2.1 Agent Authorization
          </div>
          {codeChallenge ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-lime-core/35 bg-lime-core/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-lime-bright">
              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
              PKCE S256
            </span>
          ) : null}
        </div>

        <h1 className="mt-2 text-xl font-bold tracking-[-0.03em] text-ivory">
          {verifiedClient
            ? `Authorize ${verifiedClient.clientName}`
            : clientError
            ? "Authorization Blocked"
            : "Verifying OAuth Client"}
        </h1>
        <p className="mt-1 text-sm text-ivory-muted">
          {verifiedClient
            ? "This verified client is requesting secure OAuth access to your ParrotRank workspace without exposing API keys in LLM context."
            : "Checking client registration and redirect URI safety with ParrotRank."}
        </p>

        {loading ? (
          <OAuthConsentSkeleton />
        ) : clientError || !verifiedClient ? (
          <div className="mt-6 space-y-4">
            <div
              role="alert"
              aria-live="assertive"
              className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-200"
            >
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="font-semibold text-red-200">
                  Invalid or unverified authorization request
                </div>
                <p className="mt-1 break-words leading-relaxed text-red-300/90">
                  {clientError ??
                    "This client could not be verified. Both Approve and Deny redirects are disabled for your safety."}
                </p>
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled
                className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-lg border border-teal-border bg-teal-deep py-2.5 text-xs font-semibold text-ivory-subtle opacity-50"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Deny
              </button>
              <button
                type="button"
                disabled
                className="bg-lime-gradient inline-flex flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold text-teal-deep opacity-40"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Approve Access
              </button>
            </div>

            <div className="text-center">
              <Link
                href="/app"
                className="text-xs font-medium text-lime-bright hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
              >
                Return safely to Dashboard →
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-teal-border bg-teal-deep/60 px-3.5 py-2.5 text-[11px] text-ivory-muted">
              <div className="font-semibold text-ivory">Verified callback</div>
              <div className="mt-0.5 break-all font-mono text-lime-bright/90">
                {verifiedClient.redirectUri}
              </div>
            </div>

            <div>
              <label
                htmlFor="oauth-workspace"
                className="block text-xs font-medium text-ivory-muted"
              >
                Workspace Scope
              </label>
              {workspaces.length === 0 ? (
                <div className="mt-1.5 rounded-lg border border-beak-amber/40 bg-beak-amber/10 px-3 py-2 text-xs text-amber-200">
                  No workspaces found for your account.{" "}
                  <Link href="/app" className="font-semibold underline">
                    Open Dashboard
                  </Link>{" "}
                  to initialize your workspace first.
                </div>
              ) : (
                <select
                  id="oauth-workspace"
                  value={selectedWs}
                  onChange={(e) => setSelectedWs(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3 py-2.5 text-sm text-ivory outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name} ({ws.slug})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="rounded-xl border border-teal-border bg-teal-deep/80 p-3.5 text-xs text-ivory-muted">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ivory">
                  Requested permissions
                </span>
                {scopes.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {scopes.map((s) => (
                      <span
                        key={s}
                        className="rounded border border-teal-border bg-teal-surface px-1.5 py-0.5 font-mono text-[10px] text-lime-bright"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
              <ul className="mt-2 space-y-1.5 font-mono text-[11px] leading-relaxed">
                <li>
                  • Read AI visibility, Share-of-Voice &amp; off-site citation
                  gaps
                </li>
                <li>• Run technical AEO audits &amp; manage Brand Memory</li>
                <li>
                  • Queue comparison drafts in Approval Queue (human approval
                  required for PRs)
                </li>
              </ul>
            </div>

            {error ? (
              <StatusBanner
                variant="error"
                message={error}
                onDismiss={() => setError(null)}
              />
            ) : null}

            <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:gap-3">
              <button
                type="button"
                disabled={!canAct}
                onClick={handleDeny}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-teal-border bg-teal-deep py-2.5 text-xs font-semibold text-ivory-muted transition hover:border-ivory-subtle hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Deny
              </button>
              <button
                type="button"
                disabled={!canAct || workspaces.length === 0}
                onClick={() => void handleApprove()}
                className="bg-lime-gradient inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {submitting ? "Authorizing..." : "Approve Access"}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default function OAuthConsentPage() {
  return (
    <Suspense
      fallback={
        <main
          id="main-content"
          className="flex min-h-screen items-center justify-center bg-teal-canvas bg-teal-radial px-4 py-8 text-ivory"
        >
          <div className="w-full max-w-md rounded-2xl border border-teal-border bg-teal-surface/95 p-6 shadow-2xl sm:p-8">
            <BrandLogo size="md" />
            <OAuthConsentSkeleton />
          </div>
        </main>
      }
    >
      <ConsentForm />
    </Suspense>
  );
}
