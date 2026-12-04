"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { apiFetch, type WorkspaceSummary } from "@/lib/api";
import { API_URL } from "@/lib/auth-client";
import { isAllowedRedirectUri } from "@/lib/url-safety";
import { BrandLogo } from "@/components/brand-logo";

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

  const [verifiedClient, setVerifiedClient] =
    useState<VerifiedOAuthClient | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [selectedWs, setSelectedWs] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function verifyAndLoad() {
      setLoading(true);
      setClientError(null);
      setError(null);
      setVerifiedClient(null);

      // Strictly reject missing or disallowed redirect_uri schemes before any navigation or API call.
      if (!clientId.trim() || !rawRedirectUri || !isAllowedRedirectUri(rawRedirectUri)) {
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
        const infoRes = await fetch(infoUrl, {
          method: "GET",
          credentials: "include",
        });

        if (infoRes.status === 401) {
          if (!cancelled) {
            const returnTo = encodeURIComponent(
              `/oauth/consent?${params.toString()}`
            );
            router.push(`/auth?next=${returnTo}`);
          }
          return;
        }

        const infoBody = (await infoRes.json().catch(() => null)) as {
          valid?: unknown;
          clientName?: unknown;
          redirectUri?: unknown;
          error?: unknown;
        } | null;

        if (
          !infoRes.ok ||
          !infoBody ||
          infoBody.valid !== true ||
          typeof infoBody.clientName !== "string" ||
          infoBody.clientName.trim().length === 0 ||
          typeof infoBody.redirectUri !== "string" ||
          !isAllowedRedirectUri(infoBody.redirectUri)
        ) {
          if (!cancelled) {
            setClientError(
              typeof infoBody?.error === "string"
                ? `Unverified OAuth client: ${infoBody.error}`
                : "Unverified OAuth client or unregistered redirect URI. Authorization has been blocked."
            );
            setLoading(false);
          }
          return;
        }

        if (!cancelled) {
          setVerifiedClient({
            clientName: infoBody.clientName.trim(),
            redirectUri: infoBody.redirectUri,
          });
        }

        const wsRes = await apiFetch<{ workspaces: WorkspaceSummary[] }>(
          "/v1/workspaces"
        );
        if (!cancelled) {
          setWorkspaces(wsRes.workspaces);
          if (wsRes.workspaces[0]) setSelectedWs(wsRes.workspaces[0].id);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("Unauthorized") || msg.includes("401")) {
          const returnTo = encodeURIComponent(
            `/oauth/consent?${params.toString()}`
          );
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
  }, [clientId, params, rawRedirectUri, router]);

  const canAct =
    !loading &&
    !submitting &&
    !clientError &&
    verifiedClient !== null &&
    isAllowedRedirectUri(verifiedClient.redirectUri);

  async function handleApprove() {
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
  }

  function handleDeny() {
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
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-teal-canvas bg-teal-radial px-4">
      <div className="w-full max-w-md rounded-2xl border border-teal-border bg-teal-surface/95 p-8 shadow-2xl">
        <BrandLogo size="md" />

        <div className="mt-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-lime-bright">
          <ShieldCheck className="h-4 w-4" />
          OAuth 2.1 Agent Authorization
        </div>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-ivory">
          {verifiedClient
            ? `Authorize ${verifiedClient.clientName}`
            : clientError
            ? "Authorization Blocked"
            : "Verifying OAuth Client..."}
        </h1>
        <p className="mt-1 text-sm text-ivory-muted">
          {verifiedClient
            ? "This verified client is requesting secure OAuth access to your ParrotRank workspace without exposing API keys in LLM context."
            : "Checking client registration and redirect URI safety with ParrotRank."}
        </p>

        {loading ? (
          <div className="mt-6 text-xs text-ivory-muted">
            Verifying client registration &amp; loading workspaces...
          </div>
        ) : clientError || !verifiedClient ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div>
                <div className="font-semibold text-red-200">
                  Invalid or unverified authorization request
                </div>
                <p className="mt-1 text-red-300/90">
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
                <X className="h-3.5 w-3.5" />
                Deny
              </button>
              <button
                type="button"
                disabled
                className="bg-lime-gradient inline-flex flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold text-teal-deep opacity-40"
              >
                <Check className="h-3.5 w-3.5" />
                Approve Access
              </button>
            </div>

            <div className="text-center">
              <Link
                href="/app"
                className="text-xs font-medium text-lime-bright hover:underline"
              >
                Return safely to Dashboard →
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-teal-border bg-teal-deep/60 px-3 py-2 text-[11px] text-ivory-muted">
              <span className="font-semibold text-ivory">Verified callback:</span>{" "}
              <span className="break-all font-mono text-lime-bright/90">
                {verifiedClient.redirectUri}
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-ivory-muted">
                Workspace Scope
              </label>
              <select
                value={selectedWs}
                onChange={(e) => setSelectedWs(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3 py-2.5 text-sm text-ivory outline-none focus:border-lime-core"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.slug})
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-lg border border-teal-border bg-teal-deep/80 p-3.5 text-xs text-ivory-muted">
              <div className="font-semibold text-ivory">
                Requested permissions:
              </div>
              <ul className="mt-1.5 space-y-1 font-mono text-[11px]">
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
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            ) : null}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                disabled={!canAct}
                onClick={handleDeny}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-teal-border bg-teal-deep py-2.5 text-xs font-semibold text-ivory-muted hover:text-ivory disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                Deny
              </button>
              <button
                type="button"
                disabled={!canAct}
                onClick={() => void handleApprove()}
                className="bg-lime-gradient inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold text-teal-deep hover:brightness-110 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Authorizing..." : "Approve Access"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OAuthConsentPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-teal-canvas text-xs text-ivory-muted">
          Preparing OAuth consent...
        </div>
      }
    >
      <ConsentForm />
    </Suspense>
  );
}
