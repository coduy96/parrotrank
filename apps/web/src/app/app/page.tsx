"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Bot,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  Menu,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  X,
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
import { CopyButton } from "@/components/app/copy-button";
import { EmptyState } from "@/components/app/empty-state";
import {
  ProjectCardSkeletonList,
  WorkspaceBadgeSkeleton,
} from "@/components/app/skeletons";
import { StatusBanner } from "@/components/app/status-banner";
import { UserIdentityCard } from "@/components/app/user-badge";

function normalizeDomain(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  const withoutScheme = trimmed.replace(/^https?:\/\//, "");
  const hostOnly = withoutScheme.split(/[/?#]/, 1)[0] ?? "";
  return hostOnly.replace(/:\d+$/, "").replace(/\.$/, "");
}

const DOMAIN_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export default function DashboardPage() {
  const router = useRouter();
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const { data: sessionData } = authClient.useSession();
  const currentUser = sessionData?.user ?? null;

  const [mode, setMode] = useState<string>("self_hosted");
  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [brandName, setBrandName] = useState("");
  const [domainError, setDomainError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [sweepingId, setSweepingId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [sweepStatus, setSweepStatus] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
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
        } else {
          setProjects([]);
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
        setRefreshing(false);
      }
    },
    [router]
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileMenuOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const handleCreateProject = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!workspace) return;

      const trimmedName = name.trim();
      const cleanedDomain = normalizeDomain(domain);
      if (!trimmedName) {
        setError("Please enter a project name.");
        return;
      }
      if (!DOMAIN_PATTERN.test(cleanedDomain)) {
        setDomainError("Enter a valid domain such as acme.io or docs.acme.io.");
        return;
      }

      setDomainError(null);
      setCreating(true);
      setError(null);
      try {
        const res = await apiFetch<{ project?: ProjectRecord }>(
          `/v1/workspaces/${workspace.id}/projects`,
          {
            method: "POST",
            body: JSON.stringify({
              name: trimmedName,
              domain: cleanedDomain,
              brandName: brandName.trim() || trimmedName,
            }),
          }
        );
        setName("");
        setDomain("");
        setBrandName("");
        if (res.project) {
          const created = res.project;
          setProjects((prev) => [
            created,
            ...prev.filter((p) => p.id !== created.id),
          ]);
          setSweepStatus(
            `Created project "${created.name}" (${created.domain}) with hosted /llms.txt ready.`
          );
        } else {
          const projRes = await apiFetch<{ projects: ProjectRecord[] }>(
            `/v1/workspaces/${workspace.id}/projects`
          );
          setProjects(projRes.projects);
          setSweepStatus(`Created project "${trimmedName}" (${cleanedDomain}).`);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to create project"
        );
      } finally {
        setCreating(false);
      }
    },
    [brandName, domain, name, workspace]
  );

  const handleTriggerSweep = useCallback(async (projectId: string) => {
    setSweepStatus(null);
    setError(null);
    setSweepingId(projectId);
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
    } finally {
      setSweepingId(null);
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

  const isFreePlan = isFreeCloudWorkspace(mode, workspace?.billing);
  const isInactivePlan = isInactiveCloudSubscription(mode, workspace?.billing);

  const planSummaryCard = loading ? (
    <WorkspaceBadgeSkeleton />
  ) : (
    <div className="rounded-lg border border-teal-border bg-teal-surface/70 px-3 py-2.5 font-mono text-[11px] text-ivory-muted">
      <div className="flex items-center justify-between gap-2">
        <span>Mode</span>
        <span className="text-lime-bright">{mode}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span>Plan</span>
        <span
          className={
            isFreePlan || isInactivePlan ? "text-beak-amber" : "text-ivory"
          }
        >
          {formatPlanLabel(workspace?.billing.planTier)}
        </span>
      </div>
      {mode === "cloud" && workspace?.billing.status ? (
        <div className="mt-1 flex items-center justify-between gap-2">
          <span>Status</span>
          <span className="text-ivory">{workspace.billing.status}</span>
        </div>
      ) : null}
      {isFreePlan || isInactivePlan ? (
        <Link
          href="/pricing"
          className="mt-2.5 inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-lime-bright hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
        >
          Upgrade plan
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-teal-canvas text-ivory lg:flex-row">
      {/* Mobile & Tablet Top Bar */}
      <header className="sticky top-0 z-30 border-b border-teal-border/80 bg-teal-deep/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/app"
            className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
          >
            <BrandLogo size="sm" />
          </Link>
          <div className="flex items-center gap-2">
            {!loading && workspace ? (
              <span className="max-w-[140px] truncate rounded-full border border-teal-border bg-teal-surface px-2.5 py-1 font-mono text-[11px] text-ivory-muted">
                {formatPlanLabel(workspace.billing.planTier)}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-workspace-nav"
              aria-label={
                mobileMenuOpen ? "Close workspace menu" : "Open workspace menu"
              }
              className="inline-flex items-center justify-center rounded-lg border border-teal-border bg-teal-surface p-2 text-ivory-muted transition hover:border-lime-core/50 hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div
            id="mobile-workspace-nav"
            className="mt-3 space-y-3 border-t border-teal-border/80 pt-3"
          >
            {workspace ? (
              <div className="truncate font-mono text-[11px] text-ivory-subtle">
                Workspace: <span className="text-ivory">{workspace.name}</span>
              </div>
            ) : null}
            <nav aria-label="Workspace navigation" className="space-y-1 text-sm">
              <Link
                href="/app"
                aria-current="page"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg bg-teal-surface px-3 py-2 font-semibold tracking-tight text-ivory ring-1 ring-teal-border"
              >
                <Activity className="h-4 w-4 text-lime-bright" aria-hidden="true" />
                Projects &amp; Visibility
              </Link>
              <Link
                href="/app/settings"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium text-ivory-muted transition hover:bg-teal-surface/70 hover:text-ivory"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                BYOK &amp; Agent Keys
              </Link>
            </nav>
            {planSummaryCard}
            {currentUser ? <UserIdentityCard user={currentUser} /> : null}
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="flex w-full items-center gap-2 rounded-lg border border-teal-border px-3 py-2 text-xs text-ivory-muted transition hover:bg-teal-surface hover:text-ivory disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        ) : null}
      </header>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-teal-border/80 lg:bg-teal-deep lg:p-4">
        <div className="px-2 py-1">
          <Link
            href="/app"
            className="inline-block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
          >
            <BrandLogo size="sm" />
          </Link>
          <div className="mt-2 min-h-[16px] truncate font-mono text-[11px] text-ivory-subtle">
            {loading ? (
              <span className="inline-block h-3 w-32 animate-pulse rounded bg-teal-elevated align-middle" />
            ) : (
              workspace?.name ?? "No workspace selected"
            )}
          </div>
        </div>

        <nav aria-label="Workspace navigation" className="mt-6 flex-1 space-y-1 text-sm">
          <Link
            href="/app"
            aria-current="page"
            className="flex items-center gap-2.5 rounded-lg bg-teal-surface px-3 py-2 font-semibold tracking-tight text-ivory ring-1 ring-teal-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
          >
            <Activity className="h-4 w-4 text-lime-bright" aria-hidden="true" />
            Projects &amp; Visibility
          </Link>
          <Link
            href="/app/settings"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium text-ivory-muted transition hover:bg-teal-surface/70 hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            BYOK &amp; Agent Keys
          </Link>
        </nav>

        <div className="space-y-2.5 border-t border-teal-border/80 pt-4">
          {planSummaryCard}
          {currentUser ? <UserIdentityCard user={currentUser} /> : null}
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-ivory-muted transition hover:bg-teal-surface hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>

      <main id="main-content" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-[-0.03em] text-ivory">
                  AI Search Visibility Projects
                </h1>
                {!loading ? (
                  <span className="rounded-full border border-teal-border bg-teal-surface px-2.5 py-0.5 font-mono text-[11px] text-ivory-muted">
                    {projects.length}{" "}
                    {projects.length === 1 ? "domain" : "domains"}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-ivory-muted">
                Add a domain to track daily ChatGPT/Perplexity/Claude citations,
                serve dynamic{" "}
                <code className="font-mono text-lime-bright">/llms.txt</code>,
                and log AI crawler traffic.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void loadDashboard({ silent: true })}
                disabled={loading || refreshing}
                aria-label="Refresh projects"
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-border bg-teal-surface px-3 py-2 text-xs font-medium text-ivory-muted transition hover:border-lime-core/50 hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-lime-bright" : ""}`}
                  aria-hidden="true"
                />
                Refresh
              </button>
              <Link
                href="/app/settings"
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-border bg-teal-surface px-3.5 py-2 text-xs font-semibold text-ivory transition hover:border-lime-core/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
              >
                <Settings className="h-3.5 w-3.5 text-lime-core" aria-hidden="true" />
                Configure BYOK Keys
              </Link>
            </div>
          </div>

          {!loading && (isFreePlan || isInactivePlan) ? (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-beak-amber/40 bg-beak-amber/10 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-beak-amber">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {isFreePlan
                    ? "Free Plan — Upgrade to enable live AI tracking"
                    : `Subscription ${workspace?.billing.status ?? "inactive"} — Upgrade to resume live AI tracking`}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ivory-muted">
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
                className="bg-lime-gradient inline-flex shrink-0 items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright"
              >
                Upgrade Plan
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : null}

          {error ? (
            <StatusBanner
              variant="error"
              message={error}
              onDismiss={() => setError(null)}
              className="mt-6"
            />
          ) : null}

          {sweepStatus ? (
            <StatusBanner
              variant="success"
              message={sweepStatus}
              onDismiss={() => setSweepStatus(null)}
              className="mt-6"
            />
          ) : null}

          <form
            onSubmit={handleCreateProject}
            noValidate
            className="mt-8 rounded-xl border border-teal-border bg-teal-surface/75 p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ivory">
                <Plus className="h-4 w-4 text-lime-bright" aria-hidden="true" />
                Add Tracked Domain
              </div>
              <span className="font-mono text-[11px] text-ivory-subtle">
                Generates hosted /llms.txt + edge ingest token
              </span>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="project-name"
                  className="mb-1.5 block text-xs font-medium text-ivory-muted"
                >
                  Project name <span className="text-lime-bright">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="project-name"
                  type="text"
                  required
                  placeholder="e.g. Acme Cloud"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
                />
              </div>
              <div>
                <label
                  htmlFor="project-domain"
                  className="mb-1.5 block text-xs font-medium text-ivory-muted"
                >
                  Domain <span className="text-lime-bright">*</span>
                </label>
                <input
                  id="project-domain"
                  type="text"
                  required
                  inputMode="url"
                  placeholder="e.g. acme.io"
                  value={domain}
                  aria-invalid={domainError ? true : undefined}
                  aria-describedby={domainError ? "project-domain-error" : undefined}
                  onChange={(e) => {
                    setDomain(e.target.value);
                    if (domainError) setDomainError(null);
                  }}
                  className={`w-full rounded-lg border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:ring-1 ${
                    domainError
                      ? "border-red-500/70 focus:border-red-400 focus:ring-red-400/50"
                      : "border-teal-border focus:border-lime-core focus:ring-lime-core/50"
                  }`}
                />
                {domainError ? (
                  <p
                    id="project-domain-error"
                    role="alert"
                    className="mt-1 text-[11px] text-red-300"
                  >
                    {domainError}
                  </p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="project-brand"
                  className="mb-1.5 block text-xs font-medium text-ivory-muted"
                >
                  Brand name{" "}
                  <span className="font-normal text-ivory-subtle">(optional)</span>
                </label>
                <input
                  id="project-brand"
                  type="text"
                  placeholder="Defaults to project name"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
                />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={creating || loading || !workspace}
                className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {creating ? "Creating..." : "Create Project"}
              </button>
              <span className="text-[11px] text-ivory-subtle">
                Pasting a full URL like <code className="font-mono">https://acme.io</code> is auto-cleaned.
              </span>
            </div>
          </form>

          <section aria-label="Tracked projects" className="mt-8 space-y-4">
            {loading ? (
              <ProjectCardSkeletonList count={3} />
            ) : projects.length === 0 ? (
              <EmptyState
                icon={<Globe className="h-5 w-5" />}
                title="No tracked domains yet"
                description={
                  <>
                    Create your first tracked domain above to generate its
                    hosted{" "}
                    <code className="font-mono text-lime-bright">/llms.txt</code>
                    , daily AI visibility monitor, and zero-latency edge bot
                    ingest token.
                  </>
                }
                action={
                  <button
                    type="button"
                    onClick={() => nameInputRef.current?.focus()}
                    className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add your first domain
                  </button>
                }
              />
            ) : (
              projects.map((proj) => {
                const hostedUrl = `${API_URL}/h/${proj.slug}/llms.txt`;
                const isSweeping = sweepingId === proj.id;
                return (
                  <article
                    key={proj.id}
                    className="rounded-xl border border-teal-border bg-teal-surface/75 p-5 transition hover:border-lime-core/40"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                          <h2 className="truncate text-base font-semibold tracking-tight text-ivory">
                            {proj.name}
                          </h2>
                          <span className="break-all font-mono text-xs font-normal text-ivory-muted">
                            {proj.domain}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-xs text-ivory-muted">
                          <a
                            href={hostedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-lime-bright hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                          >
                            Hosted /llms.txt
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                          <CopyButton
                            text={hostedUrl}
                            label="Copy URL"
                            copiedLabel="Copied URL"
                            ariaLabel={`Copy hosted llms.txt URL for ${proj.name}`}
                          />
                          <span className="truncate">Slug: {proj.slug}</span>
                          <span className="inline-flex items-center gap-1 text-ivory-muted">
                            <Bot
                              className="h-3.5 w-3.5 shrink-0 text-beak-amber"
                              aria-hidden="true"
                            />
                            Edge token ready
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/app/projects/${proj.id}`}
                          className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright"
                        >
                          Visibility &amp; Radar
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          disabled={isSweeping}
                          onClick={() => void handleTriggerSweep(proj.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-lime-core/45 bg-lime-core/10 px-3 py-2 text-xs font-semibold text-lime-bright transition hover:bg-lime-core/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 disabled:opacity-50"
                        >
                          {isSweeping ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {isSweeping ? "Queuing..." : "Queue Sweep"}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
