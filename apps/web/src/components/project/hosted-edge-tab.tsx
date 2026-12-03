"use client";

import { useState } from "react";
import { Copy, ExternalLink, GitBranch, Globe } from "lucide-react";
import {
  apiFetch,
  type BotEventRecord,
  type ProjectRecord,
} from "@/lib/api";
import { API_URL } from "@/lib/auth-client";

interface Props {
  project: ProjectRecord;
  recentBotEvents: BotEventRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function HostedEdgeTab({
  project,
  recentBotEvents,
  onRefresh,
  onNotify,
  onError,
}: Props) {
  const [llmsDraft, setLlmsDraft] = useState(project.llmsTxtContent ?? "");
  const [savingLlms, setSavingLlms] = useState(false);
  const [githubRepo, setGithubRepo] = useState(project.githubRepo ?? "");
  const [savingRepo, setSavingRepo] = useState(false);
  const [sdkMode, setSdkMode] = useState<"nextjs" | "cloudflare" | "nocode">(
    "nextjs"
  );
  const [copied, setCopied] = useState(false);

  const nextJsSnippet = `// middleware.ts (or proxy.ts)
import { createParrotRankNextMiddleware } from "@parrotrank/edge";

export const middleware = createParrotRankNextMiddleware({
  projectSlug: "${project.slug}",
  ingestToken: "${project.edgeIngestToken}",
  apiBaseUrl: "${API_URL}",
});

export const config = {
  matcher: ["/llms.txt", "/llms-full.txt", "/((?!_next/static|_next/image|favicon.ico).*)"],
};`;

  const cloudflareSnippet = `// worker.ts
import { withParrotRankCloudflareWorker } from "@parrotrank/edge";

export default withParrotRankCloudflareWorker(
  {
    projectSlug: "${project.slug}",
    ingestToken: "${project.edgeIngestToken}",
    apiBaseUrl: "${API_URL}",
  },
  (request) => fetch(request)
);`;

  const noCodeSnippet = `<!-- 1. Track AI referrals from ChatGPT, Perplexity & Claude (Webflow / WordPress / Framer) -->
<script defer src="${API_URL}/p.js" data-project="${project.slug}"></script>

<!-- 2. Redirect /llms.txt -> ${API_URL}/h/${project.slug}/llms.txt -->`;

  const activeSnippet =
    sdkMode === "nextjs"
      ? nextJsSnippet
      : sdkMode === "cloudflare"
      ? cloudflareSnippet
      : noCodeSnippet;

  async function handleSaveLlms(e: React.FormEvent) {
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
  }

  async function handleSaveGithubRepo(e: React.FormEvent) {
    e.preventDefault();
    setSavingRepo(true);
    try {
      await apiFetch(`/v1/projects/${project.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          githubRepo: githubRepo.trim() || null,
        }),
      });
      onNotify("Updated GitHub repository target for Approval Queue Auto-PRs.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Invalid owner/repo format");
    } finally {
      setSavingRepo(false);
    }
  }

  async function handleCopySnippet() {
    await navigator.clipboard.writeText(activeSnippet).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const botCounts = recentBotEvents.reduce<Record<string, number>>((acc, ev) => {
    acc[ev.botOrSource] = (acc[ev.botOrSource] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="mt-6 space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Hosted /llms.txt Live Editor */}
        <form
          onSubmit={handleSaveLlms}
          className="rounded-xl border border-teal-border bg-teal-surface/75 p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ivory">
              <Globe className="h-4 w-4 text-lime-bright" />
              Hosted Dynamic /llms.txt
            </h2>
            <a
              href={`${API_URL}/h/${project.slug}/llms.txt`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs text-lime-bright hover:underline"
            >
              Open Live URL
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <textarea
            rows={10}
            value={llmsDraft}
            onChange={(e) => setLlmsDraft(e.target.value)}
            className="mt-3 w-full rounded-lg border border-teal-border bg-teal-deep p-3 font-mono text-xs text-ivory outline-none focus:border-lime-core"
          />
          <button
            type="submit"
            disabled={savingLlms}
            className="bg-lime-gradient mt-3 rounded-lg px-4 py-2 text-xs font-bold text-teal-deep hover:brightness-110 disabled:opacity-50"
          >
            {savingLlms ? "Publishing..." : "Publish Hosted /llms.txt"}
          </button>
        </form>

        {/* GitHub Auto-PR Target + AI Bot Crawl Telemetry */}
        <div className="space-y-6">
          <form
            onSubmit={handleSaveGithubRepo}
            className="rounded-xl border border-teal-border bg-teal-surface/75 p-5"
          >
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ivory">
              <GitBranch className="h-4 w-4 text-lime-bright" />
              GitHub Auto-PR Target Repository
            </h2>
            <p className="mt-1 text-xs text-ivory-muted">
              Approved Comparison Pages and AEO Audit patches will open Pull
              Requests against this repository.
            </p>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={githubRepo}
                onChange={(e) => setGithubRepo(e.target.value)}
                placeholder="owner/repository (e.g. parrotrank/website)"
                className="flex-1 rounded-lg border border-teal-border bg-teal-deep px-3 py-2 font-mono text-xs text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
              />
              <button
                type="submit"
                disabled={savingRepo}
                className="rounded-lg bg-ivory px-4 py-2 text-xs font-bold text-teal-deep hover:bg-lime-bright disabled:opacity-50"
              >
                {savingRepo ? "Saving..." : "Save Repo"}
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-teal-border bg-teal-surface/75 p-5">
            <h2 className="text-sm font-semibold text-ivory">
              Live AI Bot Crawl &amp; Referral Analytics
            </h2>
            {Object.keys(botCounts).length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.entries(botCounts).map(([bot, total]) => (
                  <span
                    key={bot}
                    className="rounded-full border border-lime-core/40 bg-lime-core/10 px-2.5 py-0.5 font-mono text-[11px] text-lime-bright"
                  >
                    {bot}: {total}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="mt-3 max-h-48 divide-y divide-teal-border/70 overflow-y-auto">
              {recentBotEvents.length === 0 ? (
                <p className="py-4 text-xs text-ivory-muted">
                  No AI bot events yet. Install{" "}
                  <code className="font-mono text-lime-bright">
                    @parrotrank/edge
                  </code>{" "}
                  below to capture GPTBot, PerplexityBot &amp; ClaudeBot crawls
                  with 0ms latency.
                </p>
              ) : (
                recentBotEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-lime-bright">
                        {ev.botOrSource}
                      </span>
                      <span className="ml-2 font-mono text-ivory-muted">
                        {ev.path}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-ivory-subtle">
                      {ev.eventType} · {ev.statusCode ?? 200}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Zero-Friction Multi-Mode Edge Integration Snippets */}
      <div className="rounded-xl border border-teal-border bg-teal-surface/75 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ivory">
              Zero-Friction Site Integration (2-Minute Setup)
            </h2>
            <p className="mt-0.5 text-xs text-ivory-muted">
              Serve hosted <code className="font-mono">/llms.txt</code> and log
              AI crawlers with zero TTFB impact.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(
              [
                { id: "nextjs", label: "Next.js (@parrotrank/edge)" },
                { id: "cloudflare", label: "Cloudflare Worker" },
                { id: "nocode", label: "Webflow / WordPress" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSdkMode(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  sdkMode === opt.id
                    ? "bg-lime-gradient text-teal-deep"
                    : "border border-teal-border bg-teal-deep text-ivory-muted hover:text-ivory"
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void handleCopySnippet()}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-border bg-teal-deep px-3 py-1.5 text-xs font-medium text-ivory hover:border-lime-core/50"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        </div>
        <pre className="mt-4 overflow-x-auto rounded-lg border border-teal-border bg-teal-deep p-4 font-mono text-xs leading-relaxed text-ivory">
          {activeSnippet}
        </pre>
      </div>
    </div>
  );
}
