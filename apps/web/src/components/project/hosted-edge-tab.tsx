"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bot,
  ExternalLink,
  GitBranch,
  Globe,
  Loader2,
  RotateCcw,
} from "lucide-react";
import {
  apiFetch,
  type BotEventRecord,
  type ProjectRecord,
} from "@/lib/api";
import { API_URL } from "@/lib/auth-client";
import { CopyButton } from "@/components/app/copy-button";
import { EmptyState } from "@/components/app/empty-state";

interface Props {
  project: ProjectRecord;
  recentBotEvents: BotEventRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

type SdkMode = "nextjs" | "cloudflare" | "nocode";

const SDK_OPTIONS: ReadonlyArray<{ id: SdkMode; label: string }> = [
  { id: "nextjs", label: "Next.js (@parrotrank/edge)" },
  { id: "cloudflare", label: "Cloudflare Worker" },
  { id: "nocode", label: "Webflow / WordPress" },
];

const GITHUB_REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function formatShortTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function HostedEdgeTab({
  project,
  recentBotEvents,
  onRefresh,
  onNotify,
  onError,
}: Props) {
  const serverLlms = project.llmsTxtContent ?? "";
  const serverRepo = project.githubRepo ?? "";

  const [llmsDraft, setLlmsDraft] = useState(serverLlms);
  const [savingLlms, setSavingLlms] = useState(false);
  const [githubRepo, setGithubRepo] = useState(serverRepo);
  const [repoValidationError, setRepoValidationError] = useState<string | null>(
    null
  );
  const [savingRepo, setSavingRepo] = useState(false);
  const [sdkMode, setSdkMode] = useState<SdkMode>("nextjs");

  useEffect(() => {
    setLlmsDraft(project.llmsTxtContent ?? "");
  }, [project.id, project.llmsTxtContent]);

  useEffect(() => {
    setGithubRepo(project.githubRepo ?? "");
    setRepoValidationError(null);
  }, [project.id, project.githubRepo]);

  const isLlmsDirty = llmsDraft !== serverLlms;
  const isRepoDirty = githubRepo.trim() !== serverRepo;
  const hostedUrl = `${API_URL}/h/${project.slug}/llms.txt`;

  const snippets = useMemo(
    () => ({
      nextjs: `// middleware.ts (or proxy.ts)
import { createParrotRankNextMiddleware } from "@parrotrank/edge";

export const middleware = createParrotRankNextMiddleware({
  projectSlug: "${project.slug}",
  ingestToken: "${project.edgeIngestToken}",
  apiBaseUrl: "${API_URL}",
});

export const config = {
  matcher: ["/llms.txt", "/llms-full.txt", "/((?!_next/static|_next/image|favicon.ico).*)"],
};`,
      cloudflare: `// worker.ts
import { withParrotRankCloudflareWorker } from "@parrotrank/edge";

export default withParrotRankCloudflareWorker(
  {
    projectSlug: "${project.slug}",
    ingestToken: "${project.edgeIngestToken}",
    apiBaseUrl: "${API_URL}",
  },
  (request) => fetch(request)
);`,
      nocode: `<!-- 1. Track AI referrals from ChatGPT, Perplexity & Claude (Webflow / WordPress / Framer) -->
<script defer src="${API_URL}/p.js" data-project="${project.slug}"></script>

<!-- 2. Redirect /llms.txt -> ${API_URL}/h/${project.slug}/llms.txt -->`,
    }),
    [project.edgeIngestToken, project.slug]
  );

  const activeSnippet = snippets[sdkMode];

  const botCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ev of recentBotEvents) {
      counts[ev.botOrSource] = (counts[ev.botOrSource] ?? 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [recentBotEvents]);

  const handleSaveLlms = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setSavingLlms(true);
      try {
        await apiFetch(`/v1/projects/${project.id}`, {
          method: "PATCH",
          body: JSON.stringify({ llmsTxtContent: llmsDraft }),
        });
        onNotify("Published live hosted /llms.txt update.");
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : "Failed to save llms.txt");
      } finally {
        setSavingLlms(false);
      }
    },
    [llmsDraft, onError, onNotify, onRefresh, project.id]
  );

  const handleSaveGithubRepo = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = githubRepo.trim();
      if (trimmed && !GITHUB_REPO_PATTERN.test(trimmed)) {
        setRepoValidationError(
          "Use owner/repository format (e.g. parrotrank/website)."
        );
        return;
      }
      setRepoValidationError(null);
      setSavingRepo(true);
      try {
        await apiFetch(`/v1/projects/${project.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            githubRepo: trimmed || null,
          }),
        });
        onNotify(
          "Updated GitHub repository target for Approval Queue Auto-PRs."
        );
        await onRefresh();
      } catch (err) {
        onError(
          err instanceof Error ? err.message : "Invalid owner/repo format"
        );
      } finally {
        setSavingRepo(false);
      }
    },
    [githubRepo, onError, onNotify, onRefresh, project.id]
  );

  const handleSdkTabKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const nextIndex =
        (currentIndex + delta + SDK_OPTIONS.length) % SDK_OPTIONS.length;
      const nextOpt = SDK_OPTIONS[nextIndex];
      if (nextOpt) {
        setSdkMode(nextOpt.id);
        document.getElementById(`edge-sdk-tab-${nextOpt.id}`)?.focus();
      }
    },
    []
  );

  return (
    <div className="mt-6 space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Hosted /llms.txt Live Editor */}
        <form
          onSubmit={handleSaveLlms}
          className="flex flex-col rounded-xl border border-teal-border bg-teal-surface/75 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ivory">
                <Globe
                  className="h-4 w-4 text-lime-bright"
                  aria-hidden="true"
                />
                Hosted Dynamic /llms.txt
              </h2>
              {isLlmsDirty ? (
                <span className="rounded-full bg-beak-amber/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-beak-amber">
                  Unsaved
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <CopyButton
                text={hostedUrl}
                label="Copy URL"
                copiedLabel="Copied"
                ariaLabel="Copy live hosted llms.txt URL"
              />
              <a
                href={hostedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-lime-bright hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
              >
                Open Live URL
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          <label htmlFor="hosted-llms-editor" className="sr-only">
            Hosted /llms.txt markdown content
          </label>
          <textarea
            id="hosted-llms-editor"
            rows={11}
            spellCheck={false}
            value={llmsDraft}
            onChange={(e) => setLlmsDraft(e.target.value)}
            className="mt-3 w-full flex-1 rounded-lg border border-teal-border bg-teal-deep p-3 font-mono text-xs leading-relaxed text-ivory outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={savingLlms || !isLlmsDirty}
                className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
              >
                {savingLlms ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
                {savingLlms ? "Publishing..." : "Publish Hosted /llms.txt"}
              </button>
              {isLlmsDirty ? (
                <button
                  type="button"
                  onClick={() => setLlmsDraft(serverLlms)}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-border px-3 py-2 text-xs font-medium text-ivory-muted transition hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </button>
              ) : null}
            </div>
            <span className="font-mono text-[11px] text-ivory-subtle">
              {llmsDraft.split("\n").length} lines · {llmsDraft.length} chars
            </span>
          </div>
        </form>

        {/* GitHub Auto-PR Target + AI Bot Crawl Telemetry */}
        <div className="space-y-6">
          <form
            onSubmit={handleSaveGithubRepo}
            noValidate
            className="rounded-xl border border-teal-border bg-teal-surface/75 p-5"
          >
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ivory">
              <GitBranch
                className="h-4 w-4 text-lime-bright"
                aria-hidden="true"
              />
              GitHub Auto-PR Target Repository
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ivory-muted">
              Approved Comparison Pages and AEO Audit patches open Pull Requests
              against this repository (never auto-merged).
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label htmlFor="github-target-repo" className="sr-only">
                GitHub repository in owner/repository format
              </label>
              <input
                id="github-target-repo"
                type="text"
                value={githubRepo}
                aria-invalid={repoValidationError ? true : undefined}
                aria-describedby={
                  repoValidationError ? "github-repo-error" : undefined
                }
                onChange={(e) => {
                  setGithubRepo(e.target.value);
                  if (repoValidationError) setRepoValidationError(null);
                }}
                placeholder="owner/repository (e.g. parrotrank/website)"
                className={`flex-1 rounded-lg border bg-teal-deep px-3 py-2 font-mono text-xs text-ivory placeholder:text-ivory-subtle outline-none transition focus:ring-1 ${
                  repoValidationError
                    ? "border-red-500/70 focus:border-red-400 focus:ring-red-400/50"
                    : "border-teal-border focus:border-lime-core focus:ring-lime-core/50"
                }`}
              />
              <button
                type="submit"
                disabled={savingRepo || !isRepoDirty}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ivory px-4 py-2 text-xs font-bold text-teal-deep transition hover:bg-lime-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
              >
                {savingRepo ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
                {savingRepo ? "Saving..." : "Save Repo"}
              </button>
            </div>
            {repoValidationError ? (
              <p
                id="github-repo-error"
                role="alert"
                className="mt-1.5 text-[11px] text-red-300"
              >
                {repoValidationError}
              </p>
            ) : null}
          </form>

          <div className="rounded-xl border border-teal-border bg-teal-surface/75 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ivory">
                Live AI Bot Crawl &amp; Referral Analytics
              </h2>
              <span className="font-mono text-[11px] text-ivory-subtle">
                {recentBotEvents.length}{" "}
                {recentBotEvents.length === 1 ? "event" : "events"}
              </span>
            </div>
            {botCounts.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {botCounts.map(([bot, total]) => (
                  <span
                    key={bot}
                    className="rounded-full border border-lime-core/40 bg-lime-core/10 px-2.5 py-0.5 font-mono text-[11px] text-lime-bright"
                  >
                    {bot}: {total}
                  </span>
                ))}
              </div>
            ) : null}
            <div
              aria-label="Recent AI bot crawl events"
              className="mt-3 max-h-56 divide-y divide-teal-border/70 overflow-y-auto"
            >
              {recentBotEvents.length === 0 ? (
                <EmptyState
                  icon={<Bot className="h-4 w-4" />}
                  title="No AI bot events yet"
                  description={
                    <>
                      Install{" "}
                      <code className="font-mono text-lime-bright">
                        @parrotrank/edge
                      </code>{" "}
                      below to capture GPTBot, PerplexityBot &amp; ClaudeBot
                      crawls with 0ms latency.
                    </>
                  }
                  className="py-6"
                />
              ) : (
                recentBotEvents.map((ev) => {
                  const status = ev.statusCode ?? 200;
                  const statusColor =
                    status >= 400
                      ? "text-red-300"
                      : status >= 300
                      ? "text-beak-amber"
                      : "text-lime-bright";
                  const formattedTime = formatShortTimestamp(ev.createdAt);
                  return (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-mono font-semibold text-lime-bright">
                          {ev.botOrSource}
                        </span>
                        <span
                          title={ev.path}
                          className="ml-2 inline-block max-w-full truncate align-bottom font-mono text-ivory-muted"
                        >
                          {ev.path}
                        </span>
                      </div>
                      <div className="shrink-0 font-mono text-[11px] text-ivory-subtle">
                        <span>{ev.eventType}</span> ·{" "}
                        <span className={statusColor}>{status}</span>
                        {formattedTime ? (
                          <span className="ml-1.5 hidden sm:inline">
                            · {formattedTime}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Zero-Friction Multi-Mode Edge Integration Snippets */}
      <div className="rounded-xl border border-teal-border bg-teal-surface/75 p-5">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h2 className="text-sm font-semibold text-ivory">
              Zero-Friction Site Integration (2-Minute Setup)
            </h2>
            <p className="mt-0.5 text-xs text-ivory-muted">
              Serve hosted{" "}
              <code className="font-mono text-lime-bright">/llms.txt</code> and
              log AI crawlers with zero TTFB impact.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Edge integration platform"
              className="flex flex-wrap items-center gap-1.5"
            >
              {SDK_OPTIONS.map((opt, index) => {
                const selected = sdkMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    id={`edge-sdk-tab-${opt.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls="edge-snippet-panel"
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setSdkMode(opt.id)}
                    onKeyDown={(e) => handleSdkTabKeyDown(e, index)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 ${
                      selected
                        ? "bg-lime-gradient text-teal-deep"
                        : "border border-teal-border bg-teal-deep text-ivory-muted hover:text-ivory"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <CopyButton
              text={activeSnippet}
              label="Copy"
              copiedLabel="Copied!"
              ariaLabel={`Copy ${sdkMode} integration snippet`}
              size="sm"
            />
          </div>
        </div>
        <div
          id="edge-snippet-panel"
          role="tabpanel"
          aria-labelledby={`edge-sdk-tab-${sdkMode}`}
        >
          <pre className="mt-4 overflow-x-auto rounded-lg border border-teal-border bg-teal-deep p-4 font-mono text-xs leading-relaxed text-ivory">
            {activeSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
}
