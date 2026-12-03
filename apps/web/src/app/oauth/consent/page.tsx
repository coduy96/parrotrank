"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ShieldCheck, X } from "lucide-react";
import { apiFetch, type WorkspaceSummary } from "@/lib/api";
import { BrandLogo } from "@/components/brand-logo";

function ConsentForm() {
  const router = useRouter();
  const params = useSearchParams();

  const clientId = params.get("client_id") ?? "";
  const clientName = params.get("client_name") ?? "AI Agent Client";
  const redirectUri = params.get("redirect_uri") ?? "";
  const codeChallenge = params.get("code_challenge") ?? "";
  const state = params.get("state") ?? "";
  const scope = params.get("scope") ?? "read write mcp";

  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [selectedWs, setSelectedWs] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ workspaces: WorkspaceSummary[] }>("/v1/workspaces")
      .then((res) => {
        setWorkspaces(res.workspaces);
        if (res.workspaces[0]) setSelectedWs(res.workspaces[0].id);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("Unauthorized") || msg.includes("401")) {
          const returnTo = encodeURIComponent(
            `/oauth/consent?${params.toString()}`
          );
          router.push(`/auth?next=${returnTo}`);
          return;
        }
        setError(msg || "Unable to verify session");
      })
      .finally(() => setLoading(false));
  }, [params, router]);

  async function handleApprove() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ redirectUrl: string }>("/oauth/approve", {
        method: "POST",
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
          state: state || undefined,
          scope,
          workspace_id: selectedWs || undefined,
        }),
      });
      window.location.href = res.redirectUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authorization failed");
      setSubmitting(false);
    }
  }

  function handleDeny() {
    if (redirectUri) {
      const target = new URL(redirectUri);
      target.searchParams.set("error", "access_denied");
      if (state) target.searchParams.set("state", state);
      window.location.href = target.toString();
    } else {
      router.push("/app");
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
          Authorize {clientName}
        </h1>
        <p className="mt-1 text-sm text-ivory-muted">
          This client is requesting secure OAuth access to your ParrotRank
          workspace without exposing API keys in LLM context.
        </p>

        {loading ? (
          <div className="mt-6 text-xs text-ivory-muted">
            Loading workspaces...
          </div>
        ) : (
          <div className="mt-6 space-y-4">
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
              <div className="font-semibold text-ivory">Requested permissions:</div>
              <ul className="mt-1.5 space-y-1 font-mono text-[11px]">
                <li>• Read AI visibility, Share-of-Voice &amp; off-site citation gaps</li>
                <li>• Run technical AEO audits &amp; manage Brand Memory</li>
                <li>• Queue comparison drafts in Approval Queue (human approval required for PRs)</li>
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
                onClick={handleDeny}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-teal-border bg-teal-deep py-2.5 text-xs font-semibold text-ivory-muted hover:text-ivory"
              >
                <X className="h-3.5 w-3.5" />
                Deny
              </button>
              <button
                type="button"
                disabled={submitting || !clientId || !redirectUri}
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
