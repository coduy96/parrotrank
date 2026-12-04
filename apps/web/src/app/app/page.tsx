"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Bot,
  KeyRound,
  LogOut,
  Play,
  Plus,
  Settings,
  Sparkles,
} from "lucide-react";
import {
  apiFetch,
  type ProjectRecord,
  type WorkspaceSummary,
} from "@/lib/api";
import { API_URL, authClient } from "@/lib/auth-client";
import {
  formatPlanLabel,
  isFreeCloudWorkspace,
  isInactiveCloudSubscription,
} from "@/lib/url-safety";
import { BrandLogo } from "@/components/brand-logo";

export default function DashboardPage() {
  const router = useRouter();
  const [mode, setMode] = useState<string>("self_hosted");
  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [brandName, setBrandName] = useState("");
  const [creating, setCreating] = useState(false);
  const [sweepStatus, setSweepStatus] = useState<string | null>(null);

  async function loadDashboard() {
    setLoading(true);
    setError(null);
    try {
      const wsRes = await apiFetch<{
        mode: string;
        workspaces: WorkspaceSummary[];
      }>("/v1/workspaces");
      setMode(wsRes.mode);
      const active = wsRes.workspaces[0] ?? null;
      setWorkspace(active);
      if (active) {
        const projRes = await apiFetch<{ projects: ProjectRecord[] }>(
          `/v1/workspaces/${active.id}/projects`
        );
        setProjects(projRes.projects);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load";
      if (msg.includes("Unauthorized") || msg.includes("401")) {
        router.push("/auth");
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, []);

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!workspace) return;
    setCreating(true);
    setError(null);
    try {
      await apiFetch(`/v1/workspaces/${workspace.id}/projects`, {
        method: "POST",
        body: JSON.stringify({
          name,
          domain,
          brandName: brandName || name,
        }),
      });
      setName("");
      setDomain("");
      setBrandName("");
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setCreating(false);
    }
  }

  async function handleTriggerSweep(projectId: string) {
    setSweepStatus(null);
    try {
      const res = await apiFetch<{ workflowRun?: { id: string } }>(
        `/v1/projects/${projectId}/jobs/sweep`,
        { method: "POST" }
      );
      setSweepStatus(
        `Queued visibility sweep (run ${res.workflowRun?.id?.slice(0, 8) ?? "ok"})`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to queue sweep");
    }
  }

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/auth");
  }

  const isFreePlan = isFreeCloudWorkspace(mode, workspace?.billing);
  const isInactivePlan = isInactiveCloudSubscription(mode, workspace?.billing);

  return (
    <div className="flex min-h-screen bg-teal-canvas text-ivory">
      <aside className="flex w-64 flex-col border-r border-teal-border/80 bg-teal-deep p-4">
        <div className="px-2 py-1">
          <Link href="/app">
            <BrandLogo size="sm" />
          </Link>
          <div className="mt-2 truncate font-mono text-[11px] text-ivory-subtle">
            {workspace?.name ?? "Loading workspace..."}
          </div>
        </div>

        <nav className="mt-6 flex-1 space-y-1 text-sm">
          <Link
            href="/app"
            className="flex items-center gap-2.5 rounded-lg bg-teal-surface px-3 py-2 font-semibold tracking-tight text-ivory ring-1 ring-teal-border"
          >
            <Activity className="h-4 w-4 text-lime-bright" />
            Projects &amp; Visibility
          </Link>
          <Link
            href="/app/settings"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium text-ivory-muted transition hover:bg-teal-surface/70 hover:text-ivory"
          >
            <KeyRound className="h-4 w-4" />
            BYOK &amp; Agent Keys
          </Link>
        </nav>

        <div className="space-y-2 border-t border-teal-border/80 pt-4">
          <div className="rounded-lg border border-teal-border bg-teal-surface/70 px-3 py-2 font-mono text-[11px] text-ivory-muted">
            Mode: <span className="text-lime-bright">{mode}</span>
            <br />
            Plan:{" "}
            <span
              className={
                isFreePlan || isInactivePlan ? "text-beak-amber" : "text-ivory"
              }
            >
              {formatPlanLabel(workspace?.billing.planTier)}
            </span>
            {mode === "cloud" && workspace?.billing.status ? (
              <>
                <br />
                Status:{" "}
                <span className="text-ivory">{workspace.billing.status}</span>
              </>
            ) : null}
            {isFreePlan || isInactivePlan ? (
              <Link
                href="/pricing"
                className="mt-2 inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-lime-bright hover:underline"
              >
                Upgrade plan
                <ArrowRight className="h-3 w-3" />
              </Link>
            ) : null}
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-ivory-muted transition hover:bg-teal-surface hover:text-ivory"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-8">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-[-0.03em] text-ivory">
                AI Search Visibility Projects
              </h1>
              <p className="mt-1 text-sm text-ivory-muted">
                Add a domain to track daily ChatGPT/Perplexity/Claude citations,
                serve dynamic{" "}
                <code className="font-mono text-lime-bright">/llms.txt</code>,
                and log AI crawler traffic.
              </p>
            </div>
            <Link
              href="/app/settings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-border bg-teal-surface px-3.5 py-2 text-xs font-semibold text-ivory hover:border-lime-core/50"
            >
              <Settings className="h-3.5 w-3.5 text-lime-core" />
              Configure BYOK Keys
            </Link>
          </div>

          {isFreePlan || isInactivePlan ? (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-beak-amber/40 bg-beak-amber/10 px-5 py-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-beak-amber">
                  <Sparkles className="h-3.5 w-3.5" />
                  {isFreePlan
                    ? "Free Plan — Upgrade to enable live AI tracking"
                    : `Subscription ${workspace?.billing.status ?? "inactive"} — Upgrade to resume live AI tracking`}
                </div>
                <p className="mt-1 text-xs text-ivory-muted">
                  Run Technical AEO Audits and configure Hosted{" "}
                  <code className="font-mono text-ivory">/llms.txt</code> right
                  away. Upgrade to a Cloud plan (7-day trial, 20% off with{" "}
                  <code className="font-mono text-lime-bright">LAUNCH20</code>)
                  to unlock daily multi-LLM sweeps, Citation Radar, and AI
                  comparison pages.
                </p>
              </div>
              <Link
                href="/pricing"
                className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110"
              >
                Upgrade Plan
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : null}

          {error ? (
            <div className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          ) : null}

          {sweepStatus ? (
            <div className="mt-6 rounded-lg border border-lime-core/40 bg-lime-core/10 px-4 py-3 text-sm text-lime-bright">
              {sweepStatus}
            </div>
          ) : null}

          <form
            onSubmit={handleCreateProject}
            className="mt-8 rounded-xl border border-teal-border bg-teal-surface/75 p-5"
          >
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold tracking-tight text-ivory">
              <Plus className="h-4 w-4 text-lime-bright" />
              Add Tracked Domain
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="Project name (e.g. Acme Cloud)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
              />
              <input
                type="text"
                required
                placeholder="Domain (e.g. acme.io)"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
              />
              <input
                type="text"
                placeholder="Brand name (optional)"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="bg-lime-gradient mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110 disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Project"}
            </button>
          </form>

          <section className="mt-8 space-y-4">
            {loading ? (
              <div className="rounded-xl border border-teal-border bg-teal-surface/50 p-8 text-center text-sm text-ivory-muted">
                Loading workspace projects...
              </div>
            ) : projects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-teal-border p-10 text-center text-sm text-ivory-muted">
                No projects yet. Create your first tracked domain above to
                generate its hosted{" "}
                <code className="font-mono text-lime-bright">/llms.txt</code>{" "}
                and edge bot ingest token.
              </div>
            ) : (
              projects.map((proj) => (
                <div
                  key={proj.id}
                  className="rounded-xl border border-teal-border bg-teal-surface/75 p-5 transition hover:border-lime-core/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold tracking-tight text-ivory">
                        {proj.name}{" "}
                        <span className="ml-2 font-mono text-xs font-normal text-ivory-muted">
                          {proj.domain}
                        </span>
                      </h2>
                      <div className="mt-2 flex flex-wrap gap-3 font-mono text-xs text-ivory-muted">
                        <a
                          href={`${API_URL}/h/${proj.slug}/llms.txt`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-lime-bright hover:underline"
                        >
                          Hosted /llms.txt →
                        </a>
                        <span>Slug: {proj.slug}</span>
                        <span className="inline-flex items-center gap-1">
                          <Bot className="h-3.5 w-3.5 text-beak-amber" />
                          Edge token ready
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/app/projects/${proj.id}`}
                        className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110"
                      >
                        Visibility &amp; Radar →
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleTriggerSweep(proj.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-lime-core/45 bg-lime-core/10 px-3 py-1.5 text-xs font-semibold text-lime-bright transition hover:bg-lime-core/20"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Queue Sweep
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
