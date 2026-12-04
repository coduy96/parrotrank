"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  GitPullRequest,
  Sparkles,
  X,
} from "lucide-react";
import {
  apiFetch,
  type ActionQueueRecord,
  type ProjectRecord,
} from "@/lib/api";
import { isSafeHttpUrl } from "@/lib/url-safety";

interface Props {
  project: ProjectRecord;
  actions: ActionQueueRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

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
  const [filter, setFilter] = useState<string>("all");
  const [expandedId, setExpandedId] = useState<string | null>(
    actions[0]?.id ?? null
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!competitorName.trim()) return;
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
        `Queued AEO ${pageType} page targeting ${competitorName}. Draft will pause here for approval.`
      );
      setTimeout(() => void onRefresh(), 1800);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function handleApprove(actionId: string) {
    setBusyId(actionId);
    try {
      await apiFetch(`/v1/projects/${project.id}/actions/${actionId}/approve`, {
        method: "POST",
      });
      onNotify("Action approved — executing GitHub PR / export workflow.");
      setTimeout(() => void onRefresh(), 1800);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(actionId: string) {
    setBusyId(actionId);
    try {
      await apiFetch(`/v1/projects/${project.id}/actions/${actionId}/reject`, {
        method: "POST",
      });
      onNotify("Action rejected.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Reject failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopy(action: ActionQueueRecord) {
    const content =
      (typeof action.payload.markdownContent === "string" &&
        action.payload.markdownContent) ||
      (typeof action.payload.unifiedDiff === "string" &&
        action.payload.unifiedDiff) ||
      "";
    if (!content) return;
    await navigator.clipboard.writeText(content).catch(() => {});
    setCopiedId(action.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  const filtered = actions.filter((a) =>
    filter === "all" ? true : a.status === filter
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
            <Sparkles className="h-4 w-4 text-lime-bright" />
            Generate High-Citation Comparison / Alternative Page
          </div>
          <span className="font-mono text-[11px] text-ivory-subtle">
            Uses Brand Memory + Top Citations · Pauses in Approval Queue
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            value={competitorName}
            onChange={(e) => setCompetitorName(e.target.value)}
            placeholder="Competitor (e.g. RankSpot)"
            className="rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
          />
          <input
            type="text"
            value={competitorDomain}
            onChange={(e) => setCompetitorDomain(e.target.value)}
            placeholder="Domain (optional, e.g. rankspot.ai)"
            className="rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
          />
          <select
            value={pageType}
            onChange={(e) =>
              setPageType(e.target.value as "comparison" | "alternative")
            }
            className="rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-xs text-ivory outline-none focus:border-lime-core"
          >
            <option value="comparison">Brand vs Competitor (.mdx)</option>
            <option value="alternative">Best Competitor Alternative (.mdx)</option>
          </select>
          <button
            type="submit"
            disabled={generating}
            className="bg-lime-gradient rounded-lg px-4 py-2 text-xs font-bold tracking-tight text-teal-deep transition hover:brightness-110 disabled:opacity-50"
          >
            {generating ? "Generating..." : "Generate Draft → Queue"}
          </button>
        </div>

        {project.competitors.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-ivory-subtle">Quick pick:</span>
            {project.competitors.map((comp) => (
              <button
                key={comp.name}
                type="button"
                onClick={() => {
                  setCompetitorName(comp.name);
                  setCompetitorDomain(comp.domain);
                }}
                className="rounded-full border border-teal-border bg-teal-deep px-2.5 py-0.5 font-mono text-[11px] text-ivory-muted hover:border-lime-core/50 hover:text-lime-bright"
              >
                {comp.name}
              </button>
            ))}
          </div>
        ) : null}
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "all", label: `All (${actions.length})` },
          {
            id: "pending_approval",
            label: `Pending Approval (${actions.filter((a) => a.status === "pending_approval").length})`,
          },
          {
            id: "completed",
            label: `Completed (${actions.filter((a) => a.status === "completed").length})`,
          },
          {
            id: "rejected",
            label: `Rejected (${actions.filter((a) => a.status === "rejected").length})`,
          },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              filter === f.id
                ? "bg-lime-gradient font-bold text-teal-deep"
                : "border border-teal-border bg-teal-surface text-ivory-muted hover:text-ivory"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Queue List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-teal-border p-10 text-center text-sm text-ivory-muted">
          No queued actions matching this filter. Generate a Comparison Page
          above or run a Technical Audit to populate patch drafts.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((action) => {
            const isExpanded = expandedId === action.id;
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

            return (
              <div
                key={action.id}
                className="overflow-hidden rounded-xl border border-teal-border bg-teal-surface/75"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 p-5">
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
                        {action.status.replace("_", " ")}
                      </span>
                      <span className="rounded border border-teal-border bg-teal-deep px-2 py-0.5 font-mono text-[11px] text-ivory-muted">
                        {action.actionType}
                      </span>
                      {filePath ? (
                        <span className="font-mono text-[11px] text-lime-bright">
                          {filePath}
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-ivory">
                      {action.title}
                    </h3>
                    <p className="mt-1 text-xs text-ivory-muted">
                      {action.summary}
                    </p>
                    {executionNote ? (
                      <p className="mt-2 font-mono text-[11px] text-lime-bright/90">
                        ✓ {executionNote}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {previewText ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : action.id)
                          }
                          className="rounded-lg border border-teal-border bg-teal-deep px-3 py-1.5 text-xs font-medium text-ivory-muted hover:text-ivory"
                        >
                          {isExpanded ? "Hide Preview" : "Preview"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(action)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-border bg-teal-deep px-2.5 py-1.5 text-xs text-ivory-muted hover:text-ivory"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {copiedId === action.id ? "Copied" : "Copy"}
                        </button>
                      </>
                    ) : null}

                    {action.githubPrUrl && isSafeHttpUrl(action.githubPrUrl) ? (
                      <a
                        href={action.githubPrUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-lime-core/15 px-3 py-1.5 text-xs font-semibold text-lime-bright hover:bg-lime-core/25"
                      >
                        <GitPullRequest className="h-3.5 w-3.5" />
                        View PR
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}

                    {action.status === "pending_approval" ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === action.id}
                          onClick={() => void handleApprove(action.id)}
                          className="bg-lime-gradient inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-teal-deep hover:brightness-110 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve &amp; Ship
                        </button>
                        <button
                          type="button"
                          disabled={busyId === action.id}
                          onClick={() => void handleReject(action.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                {isExpanded && previewText ? (
                  <pre className="max-h-96 overflow-auto border-t border-teal-border bg-teal-deep/90 p-4 font-mono text-xs leading-relaxed text-ivory">
                    {previewText}
                  </pre>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
