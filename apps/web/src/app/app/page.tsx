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
  Terminal,
  X,
} from "lucide-react";
import {
  apiFetch,
  type ProjectRecord,
  type WorkspaceSummary,
} from "@/lib/api";
import { AGENT_INTEGRATIONS } from "@/lib/agents-content";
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
  const [setupTab, setSetupTab] = useState<"classic" | "agentic">("classic");
  const [agenticModeRequested, setAgenticModeRequested] = useState(false);
  const [setupOverrideOpen, setSetupOverrideOpen] = useState<boolean | null>(
    null
  );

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
    const modeParam = new URLSearchParams(window.location.search).get("mode");
    if (modeParam === "agentic") {
      setSetupTab("agentic");
      setAgenticModeRequested(true);
      setSetupOverrideOpen(true);
    } else if (modeParam === "classic") {
      setSetupTab("classic");
      setAgenticModeRequested(false);
      setSetupOverrideOpen(true);
    }
  }, []);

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
  const setupExpanded =
    setupOverrideOpen ?? (projects.length === 0 || agenticModeRequested);
  const normalizedApiUrl = API_URL.replace(/\/+$/, "");
  const mcpAddCommand = `claude mcp add --transport http parrotrank ${normalizedApiUrl}/mcp`;
  const cliAuthCommand =
    normalizedApiUrl === "https://parrotrank.com"
      ? "npm install -g parrotrank && parrotrank auth login"
      : `npm install -g parrotrank && parrotrank auth login --api-url ${normalizedApiUrl}`;

  const planSummaryCard = loading ? (
    <WorkspaceBadgeSkeleton />
  ) : (
    <div className="rounded-lg border border-white/[0.08] bg-surface/70 px-3 py-2.5 font-mono text-[11px] text-ink-muted">
      <div className="flex items-center justify-between gap-2">
        <span>Mode</span>
        <span className="text-ink">{mode}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span>Plan</span>
        <span
          className={
            isFreePlan || isInactivePlan ? "text-signal-amber" : "text-ink"
          }
        >
          {formatPlanLabel(workspace?.billing.planTier)}
        </span>
      </div>
      {mode === "cloud" && workspace?.billing.status ? (
        <div className="mt-1 flex items-center justify-between gap-2">
          <span>Status</span>
          <span className="text-ink">{workspace.billing.status}</span>
        </div>
      ) : null}
      {isFreePlan || isInactivePlan ? (
        <Link
          href="/pricing"
          className="mt-2.5 inline-flex items-center gap-1 font-sans text-[11px] font-medium text-ink hover:underline"
        >
          Upgrade plan
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink lg:flex-row">
      {/* Mobile & Tablet Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-recessed/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <Link href="/app" className="rounded-md">
            <BrandLogo size="sm" />
          </Link>
          <div className="flex items-center gap-2">
            {!loading && workspace ? (
              <span className="max-w-[140px] truncate rounded-full border border-white/[0.08] bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-muted">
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
              className="inline-flex items-center justify-center rounded-lg border border-white/[0.09] bg-surface p-2 text-ink-muted transition hover:border-white/25 hover:text-ink"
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
            className="mt-3 space-y-3 border-t border-white/[0.07] pt-3"
          >
            {workspace ? (
              <div className="truncate font-mono text-[11px] text-ink-subtle">
                Workspace: <span className="text-ink">{workspace.name}</span>
              </div>
            ) : null}
            <nav aria-label="Workspace navigation" className="space-y-1 text-sm">
              <Link
                href="/app"
                aria-current="page"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg border border-primary/35 bg-primary/[0.08] px-3 py-2 font-medium tracking-tight text-ink"
              >
                <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
                Projects &amp; Visibility
              </Link>
              <Link
                href="/app/settings"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium text-ink-muted transition hover:bg-surface/70 hover:text-ink"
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
              className="flex w-full items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-xs text-ink-muted transition hover:bg-surface hover:text-ink disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        ) : null}
      </header>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-white/[0.07] lg:bg-recessed lg:p-4">
        <div className="px-2 py-1">
          <Link href="/app" className="inline-block rounded-md">
            <BrandLogo size="sm" />
          </Link>
          <div className="mt-2 min-h-[16px] truncate font-mono text-[11px] text-ink-subtle">
            {loading ? (
              <span className="inline-block h-3 w-32 animate-pulse rounded bg-elevated align-middle" />
            ) : (
              workspace?.name ?? "No workspace selected"
            )}
          </div>
        </div>

        <nav aria-label="Workspace navigation" className="mt-6 flex-1 space-y-1 text-sm">
          <Link
            href="/app"
            aria-current="page"
            className="flex items-center gap-2.5 rounded-lg border border-primary/35 bg-primary/[0.08] px-3 py-2 font-medium tracking-tight text-ink"
          >
            <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
            Projects &amp; Visibility
          </Link>
          <Link
            href="/app/settings"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium text-ink-muted transition hover:bg-surface/70 hover:text-ink"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            BYOK &amp; Agent Keys
          </Link>
        </nav>

        <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
          {planSummaryCard}
          {currentUser ? <UserIdentityCard user={currentUser} /> : null}
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-ink-muted transition hover:bg-surface hover:text-ink disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>

      <main id="main-content" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink">
                  AI Search Visibility Projects
                </h1>
                {!loading ? (
                  <span className="rounded-full border border-white/[0.08] bg-surface px-2.5 py-0.5 font-mono text-[11px] text-ink-muted">
                    {projects.length}{" "}
                    {projects.length === 1 ? "domain" : "domains"}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-ink-muted">
                Add a domain to track daily ChatGPT/Perplexity/Claude citations,
                serve dynamic{" "}
                <code className="font-mono text-ink">/llms.txt</code>,
                and log AI crawler traffic.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void loadDashboard({ silent: true })}
                disabled={loading || refreshing}
                aria-label="Refresh projects"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-surface px-3 py-2 text-xs font-medium text-ink-muted transition hover:border-white/25 hover:text-ink disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-ink" : ""}`}
                  aria-hidden="true"
                />
                Refresh
              </button>
              <Link
                href="/app/settings"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-surface px-3.5 py-2 text-xs font-medium text-ink transition hover:border-white/25"
              >
                <Settings className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                Configure BYOK Keys
              </Link>
            </div>
          </div>

          {!loading && (isFreePlan || isInactivePlan) ? (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-signal-amber/30 bg-signal-amber/[0.06] px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-signal-amber">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {isFreePlan
                    ? "Free Plan — Upgrade to enable live AI tracking"
                    : `Subscription ${workspace?.billing.status ?? "inactive"} — Upgrade to resume live AI tracking`}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Run Technical AEO Audits and configure Hosted{" "}
                  <code className="font-mono text-ink">/llms.txt</code> right
                  away. Upgrade to a Cloud plan (7-day trial, 20% off with{" "}
                  <code className="font-mono text-ink">LAUNCH20</code>)
                  to unlock daily multi-LLM sweeps, Citation Radar, and AI
                  comparison pages.
                </p>
              </div>
              <Link
                href="/pricing"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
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
            className="mt-8 rounded-xl border border-white/[0.08] bg-surface/75 p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium tracking-tight text-ink">
                <Plus className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                Add Tracked Domain
              </div>
              <span className="font-mono text-[11px] text-ink-subtle">
                Generates hosted /llms.txt + edge ingest token
              </span>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="project-name"
                  className="mb-1.5 block text-xs font-medium text-ink-muted"
                >
                  Project name <span className="text-ink">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="project-name"
                  type="text"
                  required
                  placeholder="e.g. Acme Cloud"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.09] bg-recessed px-3 py-2 text-sm text-ink placeholder:text-ink-subtle outline-none transition focus:border-primary/60"
                />
              </div>
              <div>
                <label
                  htmlFor="project-domain"
                  className="mb-1.5 block text-xs font-medium text-ink-muted"
                >
                  Domain <span className="text-ink">*</span>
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
                  className={`w-full rounded-lg border bg-recessed px-3 py-2 text-sm text-ink placeholder:text-ink-subtle outline-none transition ${
                    domainError
                      ? "border-signal-red/60 focus:border-signal-red"
                      : "border-white/[0.09] focus:border-primary/60"
                  }`}
                />
                {domainError ? (
                  <p
                    id="project-domain-error"
                    role="alert"
                    className="mt-1 text-[11px] text-signal-red"
                  >
                    {domainError}
                  </p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="project-brand"
                  className="mb-1.5 block text-xs font-medium text-ink-muted"
                >
                  Brand name{" "}
                  <span className="font-normal text-ink-subtle">(optional)</span>
                </label>
                <input
                  id="project-brand"
                  type="text"
                  placeholder="Defaults to project name"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.09] bg-recessed px-3 py-2 text-sm text-ink placeholder:text-ink-subtle outline-none transition focus:border-primary/60"
                />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={creating || loading || !workspace}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {creating ? "Creating..." : "Create Project"}
              </button>
              <span className="text-[11px] text-ink-subtle">
                Pasting a full URL like <code className="font-mono">https://acme.io</code> is auto-cleaned.
              </span>
            </div>
          </form>

          {!loading ? (
            <section
              aria-label="Setup mode helper"
              className="mt-6 min-w-0 rounded-xl border border-white/[0.08] bg-surface/65 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Setup Mode
                  </span>
                  <div
                    role="tablist"
                    aria-label="Onboarding setup mode"
                    className="inline-flex rounded-lg border border-white/[0.08] bg-recessed p-0.5"
                  >
                    <button
                      id="setup-tab-classic"
                      type="button"
                      role="tab"
                      aria-selected={setupTab === "classic"}
                      aria-controls="setup-panel-classic"
                      onClick={() => {
                        setSetupTab("classic");
                        setSetupOverrideOpen(true);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                        setupTab === "classic"
                          ? "bg-primary/15 text-primary"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      <Globe className="h-3 w-3" aria-hidden="true" />
                      Classic Web Setup
                    </button>
                    <button
                      id="setup-tab-agentic"
                      type="button"
                      role="tab"
                      aria-selected={setupTab === "agentic"}
                      aria-controls="setup-panel-agentic"
                      onClick={() => {
                        setSetupTab("agentic");
                        setSetupOverrideOpen(true);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                        setupTab === "agentic"
                          ? "bg-primary/15 text-primary"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      <Terminal className="h-3 w-3" aria-hidden="true" />
                      Agentic Setup
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSetupOverrideOpen(!setupExpanded)}
                  aria-expanded={setupExpanded}
                  className="rounded-md border border-white/[0.08] bg-recessed px-2.5 py-1 font-mono text-[11px] text-ink-muted transition hover:border-white/20 hover:text-ink"
                >
                  {setupExpanded ? "Collapse" : "Show guide"}
                </button>
              </div>

              {setupExpanded ? (
                setupTab === "classic" ? (
                  <div
                    id="setup-panel-classic"
                    role="tabpanel"
                    aria-labelledby="setup-tab-classic"
                    className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-recessed px-4 py-3"
                  >
                    <p className="text-xs leading-relaxed text-ink-muted">
                      <span className="font-medium text-ink">
                        Classic Web Setup:
                      </span>{" "}
                      Add a domain above, run Technical AEO Audit &amp; daily
                      sweeps visually, and review queued comparison page PRs
                      directly inside each project dashboard.
                    </p>
                    <button
                      type="button"
                      onClick={() => nameInputRef.current?.focus()}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:border-primary/40 hover:text-primary"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Focus domain form
                    </button>
                  </div>
                ) : (
                  <div
                    id="setup-panel-agentic"
                    role="tabpanel"
                    aria-labelledby="setup-tab-agentic"
                    className="mt-3.5 space-y-3 rounded-lg border border-white/[0.07] bg-recessed p-4"
                  >
                    <p className="text-xs leading-relaxed text-ink-muted">
                      Connect Claude Code, ChatGPT, Cursor, OpenClaw, Codex, or
                      n8n via OAuth 2.1 PKCE (<code className="font-mono text-ink">chmod 600</code> local token store — raw keys never enter LLM context). Any generated PR pauses here in{" "}
                      <code className="font-mono text-ink">/app</code> for human approval.
                    </p>
                    <div className="grid gap-2.5 lg:grid-cols-2">
                      <div className="min-w-0 rounded-lg border border-white/[0.08] bg-canvas p-3">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            Remote Streamable HTTP MCP
                          </span>
                          <CopyButton
                            text={mcpAddCommand}
                            label="Copy"
                            copiedLabel="Copied"
                            ariaLabel="Copy Remote MCP add command"
                            size="xs"
                          />
                        </div>
                        <code className="block max-w-full overflow-x-auto whitespace-nowrap font-mono text-[11px] text-ink">
                          {mcpAddCommand}
                        </code>
                      </div>
                      <div className="min-w-0 rounded-lg border border-white/[0.08] bg-canvas p-3">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            npm CLI + SKILL.md (OAuth PKCE)
                          </span>
                          <CopyButton
                            text={cliAuthCommand}
                            label="Copy"
                            copiedLabel="Copied"
                            ariaLabel="Copy ParrotRank CLI login command"
                            size="xs"
                          />
                        </div>
                        <code className="block max-w-full overflow-x-auto whitespace-nowrap font-mono text-[11px] text-ink">
                          {cliAuthCommand}
                        </code>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                      <span className="font-mono text-ink-subtle">Guides:</span>
                      {AGENT_INTEGRATIONS.map((agent) => (
                        <Link
                          key={agent.slug}
                          href={`/agents/${agent.slug}`}
                          className="rounded-md border border-white/[0.08] bg-surface px-2.5 py-1 text-ink-muted transition hover:border-primary/40 hover:text-primary"
                        >
                          {agent.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )
              ) : null}
            </section>
          ) : null}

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
                    <code className="font-mono text-ink">/llms.txt</code>
                    , daily AI visibility monitor, and zero-latency edge bot
                    ingest token.
                  </>
                }
                action={
                  <button
                    type="button"
                    onClick={() => nameInputRef.current?.focus()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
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
                    className="rounded-xl border border-white/[0.08] bg-surface/75 p-5 transition hover:border-white/[0.16]"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                          <h2 className="truncate text-base font-semibold tracking-tight text-ink">
                            {proj.name}
                          </h2>
                          <span className="break-all font-mono text-xs font-normal text-ink-muted">
                            {proj.domain}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-xs text-ink-muted">
                          <a
                            href={hostedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-ink hover:underline"
                          >
                            Hosted /llms.txt
                            <ExternalLink className="h-3 w-3 text-ink-subtle" aria-hidden="true" />
                          </a>
                          <CopyButton
                            text={hostedUrl}
                            label="Copy URL"
                            copiedLabel="Copied URL"
                            ariaLabel={`Copy hosted llms.txt URL for ${proj.name}`}
                          />
                          <span className="truncate">Slug: {proj.slug}</span>
                          <span className="inline-flex items-center gap-1 text-ink-muted">
                            <Bot
                              className="h-3.5 w-3.5 shrink-0 text-signal-emerald"
                              aria-hidden="true"
                            />
                            Edge token ready
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/app/projects/${proj.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
                        >
                          Visibility &amp; Radar
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          disabled={isSweeping}
                          onClick={() => void handleTriggerSweep(proj.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-recessed px-3 py-2 text-xs font-medium text-ink transition hover:border-white/25 disabled:opacity-50"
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
