"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GitPullRequest,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  apiFetch,
  type ActionQueueRecord,
  type ProjectRecord,
} from "@/lib/api";
import { isSafeHttpUrl } from "@/lib/url-safety";
import { CopyButton } from "@/components/app/copy-button";
import { EmptyState } from "@/components/app/empty-state";

interface Props {
  project: ProjectRecord;
  actions: ActionQueueRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

type QueueFilter = "all" | "pending_approval" | "completed" | "rejected" | "failed";

export function ApprovalQueueTab({
  project,
  actions,
  onRefresh,
  onNotify,
  onError,
}: Props) {
  const [competitorName, setCompetitorName] = useState(
    project.competitors[0]?.name ?? ""
  );
  const [competitorDomain, setCompetitorDomain] = useState(
    project.competitors[0]?.domain ?? ""
  );
  const [pageType, setPageType] = useState<"comparison" | "alternative">(
    "comparison"
  );
  const [generating, setGenerating] = useState(false);
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(
    actions[0]?.id ?? null
  );
  const [busyAction, setBusyAction] = useState<{
    id: string;
    kind: "approve" | "reject";
  } | null>(null);

  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      activeTimers.forEach((timer) => clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  const scheduleRefresh = useCallback(
    (delayMs = 1800) => {
      const timer = setTimeout(() => {
        timersRef.current.delete(timer);
        void onRefresh();
      }, delayMs);
      timersRef.current.add(timer);
    },
    [onRefresh]
  );

  const handleGenerate = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!competitorName.trim()) {
        onError("Enter a competitor name to generate a comparison draft.");
        return;
      }
      setGenerating(true);
      try {
        await apiFetch(`/v1/projects/${project.id}/jobs/comparison`, {
          method: "POST",
          body: JSON.stringify({
            competitorName: competitorName.trim(),
            competitorDomain: competitorDomain.trim() || undefined,
            pageType,
          }),
        });
        onNotify(
          `Queued AEO ${pageType} page targeting ${competitorName.trim()}. Draft will pause here for approval.`
        );
        scheduleRefresh(1800);
      } catch (err) {
        onError(err instanceof Error ? err.message : "Generation failed");
      } finally {
        setGenerating(false);
      }
    },
    [
      competitorDomain,
      competitorName,
      onError,
      onNotify,
      pageType,
      project.id,
      scheduleRefresh,
    ]
  );

  const handleApprove = useCallback(
    async (actionId: string) => {
      setBusyAction({ id: actionId, kind: "approve" });
      try {
        await apiFetch(
          `/v1/projects/${project.id}/actions/${actionId}/approve`,
          {
            method: "POST",
          }
        );
        onNotify("Action approved — executing GitHub PR / export workflow.");
        scheduleRefresh(1800);
      } catch (err) {
        onError(err instanceof Error ? err.message : "Approve failed");
      } finally {
        setBusyAction(null);
      }
    },
    [onError, onNotify, project.id, scheduleRefresh]
  );

  const handleReject = useCallback(
    async (actionId: string) => {
      setBusyAction({ id: actionId, kind: "reject" });
      try {
        await apiFetch(
          `/v1/projects/${project.id}/actions/${actionId}/reject`,
          {
            method: "POST",
          }
        );
        onNotify("Action rejected.");
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : "Reject failed");
      } finally {
        setBusyAction(null);
      }
    },
    [onError, onNotify, onRefresh, project.id]
  );

  const counts = useMemo(() => {
    const totals = {
      all: actions.length,
      pending_approval: 0,
      completed: 0,
      rejected: 0,
      failed: 0,
    };
    for (const action of actions) {
      if (action.status === "pending_approval") totals.pending_approval += 1;
      else if (action.status === "completed") totals.completed += 1;
      else if (action.status === "rejected") totals.rejected += 1;
      else if (action.status === "failed") totals.failed += 1;
    }
    return totals;
  }, [actions]);

  const filterTabs = useMemo(() => {
    const base: Array<{ id: QueueFilter; label: string }> = [
      { id: "all", label: `All (${counts.all})` },
      {
        id: "pending_approval",
        label: `Pending Approval (${counts.pending_approval})`,
      },
      { id: "completed", label: `Completed (${counts.completed})` },
      { id: "rejected", label: `Rejected (${counts.rejected})` },
    ];
    if (counts.failed > 0) {
      base.push({ id: "failed", label: `Failed (${counts.failed})` });
    }
    return base;
  }, [counts]);

  const effectiveFilter: QueueFilter =
    filter === "failed" && counts.failed === 0 ? "all" : filter;

  const filtered = useMemo(
    () =>
      effectiveFilter === "all"
        ? actions
        : actions.filter((a) => a.status === effectiveFilter),
    [actions, effectiveFilter]
  );

  const handleFilterKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const nextIndex =
        (currentIndex + delta + filterTabs.length) % filterTabs.length;
      const nextTab = filterTabs[nextIndex];
      if (nextTab) {
        setFilter(nextTab.id);
        document.getElementById(`queue-filter-${nextTab.id}`)?.focus();
      }
    },
    [filterTabs]
  );

  return (
    <div className="mt-6 space-y-6">
      {/* Comparison Page Generator */}
      <form
        onSubmit={handleGenerate}
        className="rounded-xl border border-teal-border bg-teal-surface/75 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ivory">
            <Sparkles
              className="h-4 w-4 shrink-0 text-lime-bright"
              aria-hidden="true"
            />
            Generate High-Citation Comparison / Alternative Page
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-lime-core/30 bg-lime-core/10 px-2.5 py-0.5 font-mono text-[11px] text-lime-bright">
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
            Human approval required · Never auto-merges
          </span>
        </div>

        <p className="mt-1 text-xs text-ivory-muted">
          Uses your Brand Memory and top off-site citations to generate an MDX
          draft that pauses in the Approval Queue below.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="queue-competitor-name"
              className="mb-1 block text-[11px] font-medium text-ivory-muted"
            >
              Competitor name
            </label>
            <input
              id="queue-competitor-name"
              type="text"
              required
              value={competitorName}
              onChange={(e) => setCompetitorName(e.target.value)}
              placeholder="e.g. RankSpot"
              className="w-full rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
            />
          </div>
          <div>
            <label
              htmlFor="queue-competitor-domain"
              className="mb-1 block text-[11px] font-medium text-ivory-muted"
            >
              Competitor domain{" "}
              <span className="font-normal text-ivory-subtle">(optional)</span>
            </label>
            <input
              id="queue-competitor-domain"
              type="text"
              value={competitorDomain}
              onChange={(e) => setCompetitorDomain(e.target.value)}
              placeholder="e.g. rankspot.ai"
              className="w-full rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
            />
          </div>
          <div>
            <label
              htmlFor="queue-page-type"
              className="mb-1 block text-[11px] font-medium text-ivory-muted"
            >
              Template format
            </label>
            <select
              id="queue-page-type"
              value={pageType}
              onChange={(e) =>
                setPageType(e.target.value as "comparison" | "alternative")
              }
              className="w-full rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-xs text-ivory outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
            >
              <option value="comparison">Brand vs Competitor (.mdx)</option>
              <option value="alternative">
                Best Competitor Alternative (.mdx)
              </option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={generating || !competitorName.trim()}
              className="bg-lime-gradient inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
            >
              {generating ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              {generating ? "Generating..." : "Generate Draft → Queue"}
            </button>
          </div>
        </div>

        {project.competitors.length > 0 ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-ivory-subtle">Quick pick:</span>
            {project.competitors.map((comp) => (
              <button
                key={comp.name}
                type="button"
                onClick={() => {
                  setCompetitorName(comp.name);
                  setCompetitorDomain(comp.domain);
                }}
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 ${
                  competitorName === comp.name
                    ? "border-lime-core/60 bg-lime-core/15 text-lime-bright"
                    : "border-teal-border bg-teal-deep text-ivory-muted hover:border-lime-core/50 hover:text-lime-bright"
                }`}
              >
                {comp.name}
              </button>
            ))}
          </div>
        ) : null}
      </form>

      {/* Filter Bar */}
      <div
        role="tablist"
        aria-label="Filter approval queue by status"
        className="flex flex-wrap gap-2"
      >
        {filterTabs.map((f, index) => {
          const selected = effectiveFilter === f.id;
          return (
            <button
              key={f.id}
              id={`queue-filter-${f.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="approval-queue-list"
              tabIndex={selected ? 0 : -1}
              onClick={() => setFilter(f.id)}
              onKeyDown={(e) => handleFilterKeyDown(e, index)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 ${
                selected
                  ? "bg-lime-gradient font-bold text-teal-deep"
                  : "border border-teal-border bg-teal-surface text-ivory-muted hover:text-ivory"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Queue List */}
      <div
        id="approval-queue-list"
        role="tabpanel"
        aria-labelledby={`queue-filter-${effectiveFilter}`}
      >
        {filtered.length === 0 ? (
          <EmptyState
            icon={<GitPullRequest className="h-5 w-5" />}
            title={
              actions.length === 0
                ? "Approval Queue is empty"
                : "No actions match this filter"
            }
            description={
              actions.length === 0
                ? "Generate a Comparison Page draft above or run a Technical AEO Audit to queue human-reviewed GitHub PR patches."
                : "Switch back to All to review other queued, completed, or rejected drafts."
            }
            action={
              actions.length > 0 && effectiveFilter !== "all" ? (
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="rounded-lg border border-teal-border bg-teal-surface px-3.5 py-2 text-xs font-semibold text-ivory transition hover:border-lime-core/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                >
                  Show all actions ({actions.length})
                </button>
              ) : null
            }
          />
        ) : (
          <div className="space-y-4">
            {filtered.map((action) => {
              const isExpanded = expandedId === action.id;
              const isBusy = busyAction?.id === action.id;
              const filePath =
                typeof action.payload.filePath === "string"
                  ? action.payload.filePath
                  : null;
              const previewText =
                (typeof action.payload.markdownContent === "string" &&
                  action.payload.markdownContent) ||
                (typeof action.payload.unifiedDiff === "string" &&
                  action.payload.unifiedDiff) ||
                null;
              const executionNote =
                typeof action.payload.executionNote === "string"
                  ? action.payload.executionNote
                  : null;
              const previewPanelId = `action-preview-${action.id}`;
              const previewLineCount = previewText
                ? previewText.split("\n").length
                : 0;

              return (
                <article
                  key={action.id}
                  className="overflow-hidden rounded-xl border border-teal-border bg-teal-surface/75"
                >
                  <div className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            action.status === "pending_approval"
                              ? "bg-beak-amber/20 text-beak-amber"
                              : action.status === "completed"
                              ? "bg-lime-core/15 text-lime-bright"
                              : action.status === "failed"
                              ? "bg-red-500/20 text-red-300"
                              : "bg-teal-deep text-ivory-subtle"
                          }`}
                        >
                          {action.status.replaceAll("_", " ")}
                        </span>
                        <span className="rounded border border-teal-border bg-teal-deep px-2 py-0.5 font-mono text-[11px] text-ivory-muted">
                          {action.actionType}
                        </span>
                        {filePath ? (
                          <span className="break-all font-mono text-[11px] text-lime-bright">
                            {filePath}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="mt-2 break-words text-sm font-semibold text-ivory">
                        {action.title}
                      </h3>
                      <p className="mt-1 break-words text-xs leading-relaxed text-ivory-muted">
                        {action.summary}
                      </p>
                      {executionNote ? (
                        <p className="mt-2 break-words font-mono text-[11px] text-lime-bright/90">
                          ✓ {executionNote}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {previewText ? (
                        <>
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={previewPanelId}
                            onClick={() =>
                              setExpandedId(isExpanded ? null : action.id)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-border bg-teal-deep px-3 py-1.5 text-xs font-medium text-ivory-muted transition hover:border-lime-core/50 hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                          >
                            {isExpanded ? (
                              <ChevronUp
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronDown
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            {isExpanded ? "Hide Preview" : "Preview"}
                          </button>
                          <CopyButton
                            text={previewText}
                            label="Copy"
                            copiedLabel="Copied"
                            ariaLabel={`Copy draft content for ${action.title}`}
                          />
                        </>
                      ) : null}

                      {action.githubPrUrl &&
                      isSafeHttpUrl(action.githubPrUrl) ? (
                        <a
                          href={action.githubPrUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-lime-core/15 px-3 py-1.5 text-xs font-semibold text-lime-bright transition hover:bg-lime-core/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                        >
                          <GitPullRequest
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          View PR
                          <ExternalLink
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                        </a>
                      ) : null}

                      {action.status === "pending_approval" ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleApprove(action.id)}
                            className="bg-lime-gradient inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
                          >
                            {isBusy && busyAction?.kind === "approve" ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Check
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            {isBusy && busyAction?.kind === "approve"
                              ? "Approving..."
                              : "Approve & Ship"}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReject(action.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-50"
                          >
                            {isBusy && busyAction?.kind === "reject" ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isBusy && busyAction?.kind === "reject"
                              ? "Rejecting..."
                              : "Reject"}
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {isExpanded && previewText ? (
                    <div
                      id={previewPanelId}
                      className="border-t border-teal-border bg-teal-deep/90"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-border/70 px-4 py-2 font-mono text-[11px] text-ivory-subtle">
                        <span className="truncate">
                          {filePath ?? "Draft preview"}
                        </span>
                        <span>{previewLineCount} lines</span>
                      </div>
                      <pre className="max-h-96 overflow-auto p-4 font-mono text-xs leading-relaxed text-ivory">
                        {previewText}
                      </pre>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
