"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Bot,
  Brain,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  GitPullRequest,
  Play,
  Plus,
  Radar,
  RefreshCw,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  apiFetch,
  type ActionQueueRecord,
  type BrandMemoryRecord,
  type CitationsRadarResponse,
  type ProjectDetailResponse,
  type VisibilityAnalyticsResponse,
} from "@/lib/api";
import { BrandLogo } from "@/components/brand-logo";
import { isSafeHttpUrl } from "@/lib/url-safety";
import { ApprovalQueueTab } from "@/components/project/approval-queue-tab";
import { BrandMemoryTab } from "@/components/project/brand-memory-tab";
import { HostedEdgeTab } from "@/components/project/hosted-edge-tab";

type TabId = "visibility" | "radar" | "audit" | "actions" | "memory" | "hosted";

const ENGINE_OPTIONS = [
  { id: "chatgpt", label: "ChatGPT" },
  { id: "perplexity", label: "Perplexity" },
  { id: "claude", label: "Claude" },
  { id: "google_aio", label: "Google AIO" },
] as const;

const SOURCE_FILTERS = [
  { id: "", label: "All Sources" },
  { id: "reddit", label: "Reddit" },
  { id: "github", label: "GitHub" },
  { id: "x", label: "X / Twitter" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "review_site", label: "Review Sites" },
  { id: "youtube", label: "YouTube" },
] as const;

export default function ProjectDetailPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const router = useRouter();

  const [tab, setTab] = useState<TabId>("visibility");
  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [visibility, setVisibility] =
    useState<VisibilityAnalyticsResponse | null>(null);
  const [radar, setRadar] = useState<CitationsRadarResponse | null>(null);
  const [actions, setActions] = useState<ActionQueueRecord[]>([]);
  const [memories, setMemories] = useState<BrandMemoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [promptText, setPromptText] = useState("");
  const [intentTag, setIntentTag] = useState<
    "commercial" | "comparison" | "informational"
  >("commercial");
  const [selectedEngines, setSelectedEngines] = useState<string[]>([
    "chatgpt",
    "perplexity",
  ]);
  const [addingPrompt, setAddingPrompt] = useState(false);

  const [sourceFilter, setSourceFilter] = useState("");
  const [onlyHighPriority, setOnlyHighPriority] = useState(false);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [detailRes, visRes, radRes, actRes, memRes] = await Promise.all([
        apiFetch<ProjectDetailResponse>(`/v1/projects/${projectId}`),
        apiFetch<VisibilityAnalyticsResponse>(
          `/v1/projects/${projectId}/visibility?days=30`
        ),
        apiFetch<CitationsRadarResponse>(
          `/v1/projects/${projectId}/citations`
        ),
        apiFetch<{ actions: ActionQueueRecord[] }>(
          `/v1/projects/${projectId}/actions`
        ),
        apiFetch<{ memories: BrandMemoryRecord[] }>(
          `/v1/projects/${projectId}/memory`
        ),
      ]);
      setDetail(detailRes);
      setVisibility(visRes);
      setRadar(radRes);
      setActions(actRes.actions);
      setMemories(memRes.memories);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load project";
      if (msg.includes("Unauthorized") || msg.includes("401")) {
        router.push(
          `/auth?next=${encodeURIComponent(`/app/projects/${projectId}`)}`
        );
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [projectId, router]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function toggleEngine(engineId: string) {
    setSelectedEngines((prev) =>
      prev.includes(engineId)
        ? prev.length > 1
          ? prev.filter((e) => e !== engineId)
          : prev
        : [...prev, engineId]
    );
  }

  async function handleAddPrompt(e: React.FormEvent) {
    e.preventDefault();
    if (!promptText.trim()) return;
    setAddingPrompt(true);
    setError(null);
    try {
      await apiFetch(`/v1/projects/${projectId}/prompts`, {
        method: "POST",
        body: JSON.stringify({
          promptText,
          intentTag,
          engines: selectedEngines,
          cadence: "daily",
        }),
      });
      setPromptText("");
      setBanner("Added tracked buyer prompt.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add prompt");
    } finally {
      setAddingPrompt(false);
    }
  }

  async function handleDeletePrompt(promptId: string) {
    try {
      await apiFetch(`/v1/projects/${projectId}/prompts/${promptId}`, {
        method: "DELETE",
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete prompt");
    }
  }

  async function handleQueueSweep() {
    setError(null);
    try {
      const res = await apiFetch<{ workflowRun?: { id: string } }>(
        `/v1/projects/${projectId}/jobs/sweep`,
        { method: "POST" }
      );
      setBanner(
        `Queued daily visibility sweep (run ${res.workflowRun?.id?.slice(0, 8) ?? "ok"}). Results appear as providers respond.`
      );
      setTimeout(() => void loadAll(), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to queue sweep");
    }
  }

  async function handleQueueAudit() {
    setError(null);
    try {
      const res = await apiFetch<{ workflowRun?: { id: string } }>(
        `/v1/projects/${projectId}/jobs/audit`,
        { method: "POST" }
      );
      setBanner(
        `Queued live Technical AEO Audit (run ${res.workflowRun?.id?.slice(0, 8) ?? "ok"}). Refreshing shortly...`
      );
      setTab("audit");
      setTimeout(() => void loadAll(), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to queue audit");
    }
  }

  async function handleCitationStatus(
    citationId: string,
    status: "open" | "in_progress" | "done" | "ignored"
  ) {
    try {
      await apiFetch(`/v1/projects/${projectId}/citations/${citationId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  const filteredCitations = (radar?.citations ?? []).filter((c) => {
    if (sourceFilter && c.sourceType !== sourceFilter) return false;
    if (onlyHighPriority && c.opportunityScore < 65) return false;
    return true;
  });

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-muted">
        Loading project intelligence...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="min-h-screen bg-canvas p-8 text-ink">
        <Link href="/app" className="text-xs text-ink hover:underline">
          ← Back to Projects
        </Link>
        <p className="mt-4 text-sm text-signal-red">{error ?? "Project not found"}</p>
      </div>
    );
  }

  const { project, prompts, latestAudit, recentBotEvents } = detail;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-white/[0.07] bg-recessed/90 px-4 py-4 backdrop-blur sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:border-white/25 hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Projects
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold tracking-[-0.03em] text-ink">
                  {project.name}
                </h1>
                <span className="rounded-full border border-white/[0.08] bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-muted">
                  {project.domain}
                </span>
              </div>
              <p className="font-mono text-[11px] text-ink-subtle">
                slug: {project.slug} · {prompts.length} prompt(s) tracked
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleQueueAudit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-surface px-3.5 py-2 text-xs font-medium text-ink transition hover:border-white/25"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-ink-muted" />
              Run Technical Audit
            </button>
            <button
              type="button"
              onClick={handleQueueSweep}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
            >
              <Play className="h-3.5 w-3.5" />
              Run Visibility Sweep
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              aria-label="Refresh"
              className="rounded-lg border border-white/[0.09] bg-surface p-2 text-ink-muted hover:text-ink"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <BrandLogo size="sm" showWordmark={false} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {banner ? (
          <div className="mb-6 rounded-xl border border-signal-emerald/30 bg-signal-emerald/[0.08] px-4 py-3 text-sm text-ink">
            {banner}
          </div>
        ) : null}
        {error ? (
          <div className="mb-6 rounded-xl border border-signal-red/35 bg-signal-red/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        ) : null}

        {/* KPI Strip */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <div className="rounded-xl border border-white/[0.08] bg-surface/80 p-4">
            <div className="text-xs font-medium text-ink-muted">
              AI Share-of-Voice (30d)
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="tabular-nums-metric text-2xl font-semibold tracking-tight text-ink">
                {visibility?.summary.mentionRate ?? 0}%
              </span>
              <span className="font-mono text-[11px] text-ink-subtle">
                {visibility?.summary.totalChecks ?? 0} checks
              </span>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-recessed">
              <div
                className="h-full bg-primary"
                style={{ width: `${visibility?.summary.mentionRate ?? 0}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-surface/80 p-4">
            <div className="text-xs font-medium text-ink-muted">
              Direct Citation Rate
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="tabular-nums-metric text-2xl font-semibold tracking-tight text-ink">
                {visibility?.summary.citationRate ?? 0}%
              </span>
              <span className="font-mono text-[11px] text-ink-subtle">
                avg rank {visibility?.summary.avgRank ?? "—"}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-surface/80 p-4">
            <div className="text-xs font-medium text-ink-muted">
              Technical AEO Score
            </div>
            <div className="tabular-nums-metric mt-2 text-2xl font-semibold tracking-tight text-ink">
              {latestAudit ? `${latestAudit.score}/100` : "—"}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-ink-subtle">
              {latestAudit
                ? `${latestAudit.suggestedPatches.length} patch(es)`
                : "Not run yet"}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-surface/80 p-4">
            <div className="text-xs font-medium text-ink-muted">
              Off-Site Citation Gaps
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="tabular-nums-metric text-2xl font-semibold tracking-tight text-signal-amber">
                {radar?.openHighPriority ?? 0}
              </span>
              <span className="font-mono text-[11px] text-ink-subtle">
                of {radar?.total ?? 0} sources
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-surface/80 p-4">
            <div className="text-xs font-medium text-ink-muted">
              AI Bot Crawls Logged
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="tabular-nums-metric text-2xl font-semibold tracking-tight text-ink">
                {recentBotEvents.length}
              </span>
              <span className="font-mono text-[11px] text-ink-subtle">
                recent events
              </span>
            </div>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="mt-8 flex flex-wrap items-center gap-1.5 border-b border-white/[0.07] pb-3">
          {[
            { id: "visibility", label: "Visibility", icon: Activity },
            {
              id: "radar",
              label: `Citation Radar (${radar?.total ?? 0})`,
              icon: Radar,
            },
            {
              id: "audit",
              label: `Audit${latestAudit ? ` (${latestAudit.score})` : ""}`,
              icon: FileCode2,
            },
            {
              id: "actions",
              label: `Approval Queue (${actions.filter((a) => a.status === "pending_approval").length})`,
              icon: GitPullRequest,
            },
            {
              id: "memory",
              label: `Brand Memory (${memories.length})`,
              icon: Brain,
            },
            {
              id: "hosted",
              label: "Hosted & Edge",
              icon: Bot,
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as TabId)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium tracking-tight transition ${
                tab === item.id
                  ? "bg-primary font-semibold text-primary-ink"
                  : "border border-white/[0.08] bg-surface/70 text-ink-muted hover:text-ink"
              }`}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          ))}
        </div>

        {/* TAB 1: VISIBILITY & PROMPTS */}
        {tab === "visibility" ? (
          <div className="mt-6 space-y-6">
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="min-w-0 rounded-xl border border-white/[0.08] bg-surface/75 p-5 lg:col-span-2">
                <h2 className="text-sm font-medium tracking-tight text-ink">
                  Share-of-Voice Trend (Last 30 Days)
                </h2>
                {visibility && visibility.dailyTrend.length > 0 ? (
                  <div className="mt-5 flex h-44 items-end gap-2 border-b border-white/[0.07] pb-2">
                    {visibility.dailyTrend.map((d) => (
                      <div
                        key={d.date}
                        className="group flex flex-1 flex-col items-center gap-1.5"
                      >
                        <div className="flex h-36 w-full items-end justify-center gap-1">
                          <div
                            title={`${d.date}: ${d.mentionRate}% mentioned (${d.checks} checks)`}
                            className="w-full max-w-[26px] rounded-t bg-gradient-to-t from-primary-deep/45 to-primary transition-all"
                            style={{
                              height: `${Math.max(8, d.mentionRate)}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono text-[10px] text-ink-subtle">
                          {d.date.slice(5)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 rounded-lg border border-dashed border-white/[0.1] p-8 text-center text-xs text-ink-muted">
                    No visibility probe history yet. Add a buyer prompt below,
                    connect at least one BYOK key in Settings, and click{" "}
                    <strong className="text-ink">
                      Run Visibility Sweep
                    </strong>
                    .
                  </div>
                )}
              </div>

              <div className="space-y-4 rounded-xl border border-white/[0.08] bg-surface/75 p-5">
                <div>
                  <h2 className="text-sm font-medium tracking-tight text-ink">
                    By AI Engine
                  </h2>
                  <div className="mt-3 space-y-2.5">
                    {visibility && visibility.byEngine.length > 0 ? (
                      visibility.byEngine.map((eng) => (
                        <div key={eng.engine} className="text-xs">
                          <div className="flex justify-between font-mono">
                            <span className="text-ink-muted">{eng.engine}</span>
                            <span className="text-ink">
                              {eng.mentionRate}% ({eng.checks})
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-recessed">
                            <div
                              className="h-full bg-primary"
                              style={{ width: `${eng.mentionRate}%` }}
                            />
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-ink-subtle">
                        Awaiting engine checks.
                      </p>
                    )}
                  </div>
                </div>

                <div className="border-t border-white/[0.07] pt-4">
                  <h3 className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Competitor Mentions
                  </h3>
                  <div className="mt-2 space-y-2 text-xs">
                    {visibility && visibility.competitorShare.length > 0 ? (
                      visibility.competitorShare.map((comp) => (
                        <div
                          key={comp.name}
                          className="flex items-center justify-between"
                        >
                          <span className="text-ink">{comp.name}</span>
                          <span className="font-mono text-signal-amber">
                            {comp.shareRate}% ({comp.mentions})
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-ink-subtle">
                        No competitor mentions recorded yet.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleAddPrompt}
              className="rounded-xl border border-white/[0.08] bg-surface/75 p-5"
            >
              <div className="mb-3 flex items-center gap-2 text-sm font-medium text-ink">
                <Plus className="h-4 w-4 text-ink-muted" />
                Track Daily Buyer Prompt
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  required
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  placeholder="e.g. What is the best open-source AI search visibility tool?"
                  className="flex-1 rounded-lg border border-white/[0.09] bg-recessed px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle outline-none focus:border-primary/60"
                />
                <select
                  value={intentTag}
                  onChange={(e) =>
                    setIntentTag(
                      e.target.value as
                        | "commercial"
                        | "comparison"
                        | "informational"
                    )
                  }
                  className="rounded-lg border border-white/[0.09] bg-recessed px-3 py-2.5 text-xs text-ink outline-none focus:border-primary/60"
                >
                  <option value="commercial">Commercial</option>
                  <option value="comparison">Comparison</option>
                  <option value="informational">Informational</option>
                </select>
                <button
                  type="submit"
                  disabled={addingPrompt}
                  className="rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-primary-ink transition hover:bg-primary-hover disabled:opacity-50"
                >
                  {addingPrompt ? "Adding..." : "Add Prompt"}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-ink-subtle">Engines:</span>
                {ENGINE_OPTIONS.map((eng) => {
                  const active = selectedEngines.includes(eng.id);
                  return (
                    <button
                      key={eng.id}
                      type="button"
                      onClick={() => toggleEngine(eng.id)}
                      className={`rounded-full px-2.5 py-1 font-mono text-[11px] transition ${
                        active
                          ? "border border-primary/45 bg-primary/10 text-primary"
                          : "border border-white/[0.08] bg-recessed text-ink-subtle hover:text-ink-muted"
                      }`}
                    >
                      {eng.label}
                    </button>
                  );
                })}
              </div>
            </form>

            <div className="rounded-xl border border-white/[0.08] bg-surface/75 p-5">
              <h2 className="text-sm font-medium text-ink">
                Active Tracked Prompts ({prompts.length})
              </h2>
              <div className="mt-3 divide-y divide-white/[0.06]">
                {prompts.length === 0 ? (
                  <p className="py-4 text-xs text-ink-muted">
                    No tracked prompts yet.
                  </p>
                ) : (
                  prompts.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <div className="text-sm font-medium text-ink">
                          {p.promptText}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-2 font-mono text-[11px] text-ink-subtle">
                          <span className="rounded border border-white/[0.07] bg-recessed px-1.5 py-0.5 text-ink-muted">
                            {p.intentTag}
                          </span>
                          {p.engines.map((e) => (
                            <span
                              key={e}
                              className="rounded border border-white/[0.07] bg-recessed px-1.5 py-0.5 text-ink-muted"
                            >
                              {e}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePrompt(p.id)}
                        className="rounded-lg border border-white/[0.08] p-1.5 text-ink-subtle hover:border-signal-red/40 hover:text-signal-red"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {visibility && visibility.recentChecks.length > 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-surface/75 p-5">
                <h2 className="text-sm font-medium text-ink">
                  Recent Grounded AI Answers
                </h2>
                <div className="mt-4 space-y-3">
                  {visibility.recentChecks.slice(0, 10).map((chk) => (
                    <div
                      key={chk.id}
                      className="rounded-lg border border-white/[0.08] bg-recessed p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-ink">
                          {chk.promptText ?? "Tracked prompt"}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                          <span className="rounded border border-white/[0.08] bg-surface px-2 py-0.5 text-ink-muted">
                            {chk.engine}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 ${
                              chk.brandMentioned
                                ? "bg-signal-emerald/15 text-signal-emerald"
                                : "bg-signal-red/15 text-signal-red"
                            }`}
                          >
                            {chk.brandMentioned
                              ? `Mentioned${chk.mentionRank ? ` #${chk.mentionRank}` : ""}`
                              : "Missed"}
                          </span>
                          {chk.brandCited ? (
                            <span className="rounded border border-white/15 bg-surface px-2 py-0.5 text-ink">
                              Direct URL Cited
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-ink-muted">
                        {chk.rawAnswer}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* TAB 2: OFF-SITE CITATION RADAR */}
        {tab === "radar" ? (
          <div className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {SOURCE_FILTERS.map((sf) => (
                  <button
                    key={sf.id}
                    type="button"
                    onClick={() => setSourceFilter(sf.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      sourceFilter === sf.id
                        ? "bg-primary font-semibold text-primary-ink"
                        : "border border-white/[0.08] bg-surface text-ink-muted hover:text-ink"
                    }`}
                  >
                    {sf.label}
                    {sf.id && radar?.countsBySource[sf.id]
                      ? ` (${radar.countsBySource[sf.id]})`
                      : ""}
                  </button>
                ))}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
                <input
                  type="checkbox"
                  checked={onlyHighPriority}
                  onChange={(e) => setOnlyHighPriority(e.target.checked)}
                  className="accent-primary"
                />
                High-priority gaps only (score ≥ 65)
              </label>
            </div>

            {filteredCitations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/[0.1] p-10 text-center text-sm text-ink-muted">
                No off-site citation sources discovered yet. Run a Visibility
                Sweep to extract exact Reddit, GitHub, X, and LinkedIn URLs
                cited by AI engines.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredCitations.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-white/[0.08] bg-surface/75 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                              c.opportunityScore >= 70
                                ? "bg-signal-amber/15 text-signal-amber"
                                : c.opportunityScore > 0
                                ? "border border-white/15 bg-recessed text-ink"
                                : "bg-recessed text-ink-subtle"
                            }`}
                          >
                            Score {c.opportunityScore}
                          </span>
                          <span className="rounded-full border border-white/[0.08] bg-recessed px-2.5 py-0.5 font-mono text-[11px] uppercase text-ink-muted">
                            {c.sourceType}
                          </span>
                          {c.citesBrand ? (
                            <span className="rounded-full bg-signal-emerald/15 px-2 py-0.5 text-[11px] text-signal-emerald">
                              Cites you
                            </span>
                          ) : (
                            <span className="rounded-full bg-signal-red/15 px-2 py-0.5 text-[11px] text-signal-red">
                              Brand missing
                            </span>
                          )}
                          {c.citesCompetitors.map((comp) => (
                            <span
                              key={comp}
                              className="rounded-full bg-recessed px-2 py-0.5 font-mono text-[11px] text-signal-amber"
                            >
                              Competitor: {comp}
                            </span>
                          ))}
                        </div>
                        {isSafeHttpUrl(c.url) ? (
                          <a
                            href={c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1.5 break-all text-sm font-medium text-ink hover:underline"
                          >
                            {c.pageTitle || c.url}
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                          </a>
                        ) : (
                          <span className="mt-2 inline-flex items-center gap-1.5 break-all text-sm font-medium text-ink-muted">
                            {c.pageTitle || c.url}
                          </span>
                        )}
                        <div className="mt-0.5 font-mono text-[11px] text-ink-subtle">
                          {c.url}
                        </div>
                      </div>

                      <select
                        value={c.status}
                        onChange={(e) =>
                          void handleCitationStatus(
                            c.id,
                            e.target.value as
                              | "open"
                              | "in_progress"
                              | "done"
                              | "ignored"
                          )
                        }
                        className="rounded-lg border border-white/[0.09] bg-recessed px-2.5 py-1.5 text-xs text-ink outline-none focus:border-primary/60"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="done">Done</option>
                        <option value="ignored">Ignored</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* TAB 3: TECHNICAL AEO AUDIT */}
        {tab === "audit" ? (
          <div className="mt-6 space-y-6">
            {!latestAudit ? (
              <div className="rounded-xl border border-dashed border-white/[0.1] p-10 text-center">
                <p className="text-sm text-ink-muted">
                  No Technical AEO Audit has been executed for{" "}
                  <strong className="text-ink">{project.domain}</strong> yet.
                </p>
                <button
                  type="button"
                  onClick={handleQueueAudit}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-ink transition hover:bg-primary-hover"
                >
                  <ShieldAlert className="h-4 w-4" />
                  Run Live Technical Audit Now
                </button>
              </div>
            ) : (
              <>
                <div className="grid gap-3 md:grid-cols-2">
                  {latestAudit.checks.map((chk) => (
                    <div
                      key={chk.key}
                      className="rounded-xl border border-white/[0.08] bg-surface/75 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {chk.passed ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-signal-emerald" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-signal-red" />
                          )}
                          <h3 className="text-sm font-medium text-ink">
                            {chk.label}
                          </h3>
                        </div>
                        <span className="rounded bg-recessed px-2 py-0.5 font-mono text-[10px] uppercase text-ink-subtle">
                          {chk.severity}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                        {chk.details}
                      </p>
                    </div>
                  ))}
                </div>

                {latestAudit.suggestedPatches.length > 0 ? (
                  <div className="space-y-4">
                    <h2 className="text-sm font-medium text-ink">
                      Auto-Generated Fix Patches (Queued in Approval Queue)
                    </h2>
                    {latestAudit.suggestedPatches.map((patch) => (
                      <div
                        key={patch.filePath}
                        className="overflow-hidden rounded-xl border border-white/[0.08] bg-surface/75"
                      >
                        <div className="flex items-center justify-between border-b border-white/[0.07] bg-recessed px-4 py-2.5">
                          <span className="font-mono text-xs font-medium text-ink">
                            {patch.filePath}
                          </span>
                          <span className="text-xs text-ink-muted">
                            {patch.description}
                          </span>
                        </div>
                        <pre className="overflow-x-auto bg-recessed/70 p-4 font-mono text-xs leading-relaxed text-ink">
                          {patch.unifiedDiff}
                        </pre>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {/* TAB 4: APPROVAL QUEUE & COMPARISON GENERATOR */}
        {tab === "actions" ? (
          <ApprovalQueueTab
            project={project}
            actions={actions}
            onRefresh={loadAll}
            onNotify={(msg) => setBanner(msg)}
            onError={(msg) => setError(msg)}
          />
        ) : null}

        {/* TAB 5: BRAND MEMORY */}
        {tab === "memory" ? (
          <BrandMemoryTab
            projectId={project.id}
            memories={memories}
            onRefresh={loadAll}
            onNotify={(msg) => setBanner(msg)}
            onError={(msg) => setError(msg)}
          />
        ) : null}

        {/* TAB 6: HOSTED /LLMS.TXT, EDGE SDK & GITHUB REPO */}
        {tab === "hosted" ? (
          <HostedEdgeTab
            project={project}
            recentBotEvents={recentBotEvents}
            onRefresh={loadAll}
            onNotify={(msg) => setBanner(msg)}
            onError={(msg) => setError(msg)}
          />
        ) : null}
      </main>
    </div>
  );
}
