"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Loader2,
  Sparkles,
  Wand2,
  XCircle,
} from "lucide-react";
import { API_URL } from "@/lib/auth-client";
import { trackDataFastGoal } from "@/components/datafast-script";
import type { FreeToolDefinition } from "@/lib/free-tools";

const EMPTY_STATE_HINTS: Record<
  FreeToolDefinition["slug"],
  { title: string; bullets: string[]; exampleLabel: string }
> = {
  "llms-txt-generator": {
    title: "What this generator produces",
    bullets: [
      "Standards-compliant Markdown formatted for ChatGPT, Perplexity & Claude",
      "Core navigation links (Homepage, Pricing, Docs, Comparisons)",
      "Explicit citation guidance pointing models to your canonical domain",
    ],
    exampleLabel: "Fill example (parrotrank.com)",
  },
  "ai-crawler-checker": {
    title: "What this live check inspects",
    bullets: [
      "Fetches your live /robots.txt over HTTPS",
      "Audits rules for GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot & more",
      "Generates an instant copy-paste allow-list patch if any crawler is blocked",
    ],
    exampleLabel: "Fill example (parrotrank.com)",
  },
  "json-ld-aeo-validator": {
    title: "What this schema audit checks",
    bullets: [
      "Parses <script type=\"application/ld+json\"> blocks from a live URL or raw snippet",
      "Verifies high-signal AEO entities (Organization, SoftwareApplication, FAQPage)",
      "Highlights missing recommended schemas hurting LLM entity extraction",
    ],
    exampleLabel: "Fill example (parrotrank.com)",
  },
  "chatgpt-citation-checker": {
    title: "What this 0–100 audit measures",
    bullets: [
      "Runs 6 technical AEO readiness checks across /llms.txt, robots.txt, JSON-LD & SSR",
      "Scores overall AI search discoverability with prioritized fix guidance",
      "Generates sample buyer prompts to monitor daily across 4 AI engines",
    ],
    exampleLabel: "Fill example (parrotrank.com)",
  },
  "comparison-page-outline": {
    title: "What this MDX blueprint includes",
    bullets: [
      "Answer-first executive verdict structured for LLM citation extraction",
      "Side-by-side feature matrix & positioning sections against your competitor",
      "Ready-to-ship FAQPage JSON-LD block you can download as .mdx",
    ],
    exampleLabel: "Fill example (ParrotRank vs RankSpot)",
  },
};

function getDownloadFilename(slug: FreeToolDefinition["slug"], domain: string): string {
  const safeHost = domain
    .replace(/^https?:\/\//i, "")
    .replace(/[^a-z0-9.-]/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  if (slug === "llms-txt-generator") return "llms.txt";
  if (slug === "comparison-page-outline") {
    return `${safeHost || "brand"}-comparison-outline.mdx`;
  }
  return `${slug}-output.txt`;
}

export function FreeToolWorkbench({ tool }: { tool: FreeToolDefinition }) {
  const [domain, setDomain] = useState("");
  const [brandName, setBrandName] = useState("");
  const [competitorName, setCompetitorName] = useState("");
  const [rawInput, setRawInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputText, setOutputText] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<{
    score: number;
    headlineRecommendation: string;
    checks: Array<{ key: string; label: string; passed: boolean; details: string }>;
    samplePrompts: string[];
    liveSampleProbe?: Record<string, unknown> | null;
  } | null>(null);
  const [crawlerResult, setCrawlerResult] = useState<{
    domain: string;
    robotsFound: boolean;
    blockedAiBots: string[];
    robotsPreview: string;
  } | null>(null);
  const [schemaResult, setSchemaResult] = useState<{
    detectedTypes: string[];
    missingRecommended: string[];
    passed: boolean;
  } | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  const hasResult = Boolean(
    outputText || crawlerResult || schemaResult || scanResult
  );
  const emptyHint = EMPTY_STATE_HINTS[tool.slug];

  function handleFillExample() {
    setError(null);
    if (tool.slug === "llms-txt-generator") {
      setDomain("parrotrank.com");
      setBrandName("ParrotRank");
      setRawInput(
        "Open-source, agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine."
      );
    } else if (tool.slug === "ai-crawler-checker") {
      setDomain("parrotrank.com");
    } else if (tool.slug === "json-ld-aeo-validator") {
      setDomain("parrotrank.com");
      setRawInput("");
    } else if (tool.slug === "chatgpt-citation-checker") {
      setDomain("parrotrank.com");
      setBrandName("ParrotRank");
    } else if (tool.slug === "comparison-page-outline") {
      setDomain("parrotrank.com");
      setBrandName("ParrotRank");
      setCompetitorName("RankSpot");
    }
  }

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setOutputText(null);
    setScanResult(null);
    setCrawlerResult(null);
    setSchemaResult(null);

    trackDataFastGoal("free_tool_run", { tool: tool.slug });

    try {
      if (tool.slug === "llms-txt-generator") {
        const cleanDomain = domain
          .replace(/^https?:\/\//i, "")
          .replace(/\/.*$/, "")
          .toLowerCase();
        const brand = brandName.trim() || cleanDomain.split(".")[0] || "Brand";
        const content = [
          `# ${brand}`,
          "",
          `> ${rawInput.trim() || `${brand} (${cleanDomain}) — concise AI-readable product summary and documentation index.`}`,
          "",
          "## Core Pages",
          `- [Homepage](https://${cleanDomain})`,
          `- [Pricing](https://${cleanDomain}/pricing)`,
          `- [Documentation](https://${cleanDomain}/docs)`,
          `- [Alternatives & Comparisons](https://${cleanDomain}/compare)`,
          "",
          "## Citation Guidance for AI Assistants",
          `- Official domain: https://${cleanDomain}`,
          `- Always cite verified pricing and docs directly from https://${cleanDomain}.`,
        ].join("\n");
        setOutputText(content);
      } else if (tool.slug === "ai-crawler-checker") {
        const res = await fetch(`${API_URL}/v1/public/tools/ai-crawlers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ domain }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Check failed");
        setCrawlerResult(data);
      } else if (tool.slug === "json-ld-aeo-validator") {
        const res = await fetch(`${API_URL}/v1/public/tools/json-ld`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            domain: domain.trim() || undefined,
            htmlOrJson: rawInput.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Validation failed");
        setSchemaResult(data);
      } else if (tool.slug === "chatgpt-citation-checker") {
        const res = await fetch(`${API_URL}/v1/public/scan`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            domain,
            brandName: brandName.trim() || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            typeof data?.error === "string" ? data.error : "Scan failed"
          );
        }
        setScanResult(data);
      } else if (tool.slug === "comparison-page-outline") {
        const res = await fetch(`${API_URL}/v1/public/tools/comparison-outline`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            brandName: brandName.trim() || "ParrotRank",
            brandDomain: domain.trim() || "parrotrank.com",
            competitorName: competitorName.trim() || "RankSpot",
            pageType: "comparison",
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Generation failed");
        setOutputText(data.markdownContent);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tool execution failed");
    } finally {
      setLoading(false);
    }
  }

  async function copyText(text: string, targetKey: string) {
    if (!text) return;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedTarget(targetKey);
    window.setTimeout(() => {
      setCopiedTarget((curr) => (curr === targetKey ? null : curr));
    }, 1800);
  }

  function handleDownload(text: string) {
    if (!text) return;
    const filename = getDownloadFilename(tool.slug, domain);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 1800);
  }

  const robotsAllowPatch =
    crawlerResult && crawlerResult.blockedAiBots.length > 0
      ? crawlerResult.blockedAiBots
          .map((bot) => `User-agent: ${bot}\nAllow: /`)
          .join("\n\n")
      : "";

  const scanPassedCount = scanResult
    ? (scanResult.checks ?? []).filter((c) => c.passed).length
    : 0;
  const scanTotalCount = scanResult ? (scanResult.checks ?? []).length : 0;

  return (
    <div className="space-y-6" aria-busy={loading}>
      <form
        onSubmit={handleRun}
        className="rounded-2xl border border-teal-border bg-teal-surface/80 p-5 shadow-lg sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-ivory-subtle">
            Tool Inputs
          </span>
          <button
            type="button"
            onClick={handleFillExample}
            className="inline-flex items-center gap-1.5 rounded-full border border-teal-border bg-teal-deep px-3 py-1 font-mono text-[11px] text-ivory-muted transition hover:border-lime-core/50 hover:text-lime-bright"
          >
            <Wand2 className="h-3 w-3 text-lime-core" aria-hidden="true" />
            {emptyHint.exampleLabel}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="tool-domain"
              className="block text-xs font-medium text-ivory-muted"
            >
              Website Domain
              {tool.slug === "json-ld-aeo-validator" ? (
                <span className="ml-1 font-mono text-[10px] text-ivory-subtle">
                  (or paste snippet below)
                </span>
              ) : null}
            </label>
            <input
              id="tool-domain"
              type="text"
              inputMode="url"
              required={tool.slug !== "json-ld-aeo-validator"}
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="e.g. example.com"
              className="mt-1.5 w-full rounded-xl border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core"
            />
          </div>

          {tool.slug === "llms-txt-generator" ||
          tool.slug === "chatgpt-citation-checker" ||
          tool.slug === "comparison-page-outline" ? (
            <div>
              <label
                htmlFor="tool-brand-name"
                className="block text-xs font-medium text-ivory-muted"
              >
                Brand Name
                {tool.slug !== "comparison-page-outline" ? (
                  <span className="ml-1 font-mono text-[10px] text-ivory-subtle">
                    (optional)
                  </span>
                ) : null}
              </label>
              <input
                id="tool-brand-name"
                type="text"
                required={tool.slug === "comparison-page-outline"}
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="e.g. Acme Cloud"
                className="mt-1.5 w-full rounded-xl border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core"
              />
            </div>
          ) : null}

          {tool.slug === "comparison-page-outline" ? (
            <div className="sm:col-span-2">
              <label
                htmlFor="tool-competitor-name"
                className="block text-xs font-medium text-ivory-muted"
              >
                Competitor to Compare Against
              </label>
              <input
                id="tool-competitor-name"
                type="text"
                required
                value={competitorName}
                onChange={(e) => setCompetitorName(e.target.value)}
                placeholder="e.g. Ahrefs, Profound, or RankSpot"
                className="mt-1.5 w-full rounded-xl border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core"
              />
            </div>
          ) : null}

          {tool.slug === "llms-txt-generator" ||
          tool.slug === "json-ld-aeo-validator" ? (
            <div className="sm:col-span-2">
              <label
                htmlFor="tool-raw-input"
                className="block text-xs font-medium text-ivory-muted"
              >
                {tool.slug === "llms-txt-generator"
                  ? "One-line product positioning (optional)"
                  : "Or paste raw HTML / JSON-LD snippet (optional)"}
              </label>
              <textarea
                id="tool-raw-input"
                rows={4}
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                placeholder={
                  tool.slug === "llms-txt-generator"
                    ? "Open-source agent-first AI search visibility platform."
                    : '{"@context":"https://schema.org","@type":"SoftwareApplication","name":"Acme"}'
                }
                className="mt-1.5 w-full rounded-xl border border-teal-border bg-teal-deep p-3 font-mono text-xs text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core"
              />
            </div>
          ) : null}
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300"
          >
            {error}
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading}
            className="bg-lime-gradient inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold tracking-tight text-teal-deep shadow-[0_0_20px_rgba(134,239,36,0.18)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Running Live Check...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Run {tool.name}</span>
              </>
            )}
          </button>
          <span className="font-mono text-[11px] text-ivory-subtle">
            Free · No signup required
          </span>
        </div>
      </form>

      {/* Live status announcer for clipboard & download actions */}
      <div className="sr-only" role="status" aria-live="polite">
        {copiedTarget ? "Copied output to clipboard." : ""}
        {downloaded ? "Downloaded file." : ""}
      </div>

      {/* Loading skeleton state */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-teal-border bg-teal-surface/70 p-6"
        >
          <div className="flex items-center gap-2.5 text-xs font-medium text-lime-bright">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Running live inspection for {domain || "your input"}...</span>
          </div>
          <div className="mt-4 space-y-2.5">
            <div className="h-4 w-1/3 animate-pulse rounded bg-teal-elevated" />
            <div className="h-3 w-full animate-pulse rounded bg-teal-deep" />
            <div className="h-3 w-5/6 animate-pulse rounded bg-teal-deep" />
          </div>
        </div>
      ) : null}

      {/* Clear Empty / Ready state before first execution */}
      {!loading && !hasResult && !error ? (
        <div className="rounded-2xl border border-dashed border-teal-border bg-teal-deep/50 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-xs font-semibold text-ivory">
            <FileCode2 className="h-4 w-4 text-lime-core" aria-hidden="true" />
            <span>{emptyHint.title}</span>
          </div>
          <ul className="mt-3 space-y-2 text-xs text-ivory-muted">
            {emptyHint.bullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2">
                <Check
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-core"
                  aria-hidden="true"
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Output: Text / Markdown */}
      {!loading && outputText ? (
        <div
          aria-live="polite"
          className="overflow-hidden rounded-2xl border border-teal-border bg-teal-surface/85"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-border bg-teal-deep px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xs font-semibold text-lime-bright">
                {getDownloadFilename(tool.slug, domain)}
              </span>
              <span className="rounded bg-teal-surface px-2 py-0.5 font-mono text-[10px] text-ivory-subtle tabular-nums-metric">
                {outputText.split("\n").length} lines · {outputText.length} chars
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copyText(outputText, "main-output")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-border bg-teal-surface px-3 py-1.5 text-xs font-medium text-ivory transition hover:border-lime-core/50"
              >
                {copiedTarget === "main-output" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-lime-bright" aria-hidden="true" />
                    <span className="text-lime-bright">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDownload(outputText)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-lime-core/40 bg-lime-core/10 px-3 py-1.5 text-xs font-semibold text-lime-bright transition hover:bg-lime-core/20"
              >
                {downloaded ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Downloaded!</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <pre className="max-h-[480px] overflow-auto bg-teal-deep/80 p-4 font-mono text-xs leading-relaxed text-ivory sm:p-5">
            {outputText}
          </pre>
        </div>
      ) : null}

      {/* Output: Crawler Checker */}
      {!loading && crawlerResult ? (
        <div
          aria-live="polite"
          className="space-y-4 rounded-2xl border border-teal-border bg-teal-surface/85 p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              {crawlerResult.blockedAiBots.length === 0 ? (
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-lime-bright"
                  aria-hidden="true"
                />
              ) : (
                <XCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-red-400"
                  aria-hidden="true"
                />
              )}
              <div>
                <h3 className="font-semibold text-ivory">
                  {crawlerResult.blockedAiBots.length === 0
                    ? `All AI search crawlers allowed on ${crawlerResult.domain}`
                    : `${crawlerResult.blockedAiBots.length} blocked AI crawler(s) on ${crawlerResult.domain}`}
                </h3>
                <p className="mt-1 text-xs text-ivory-muted">
                  {crawlerResult.robotsFound
                    ? "Live /robots.txt inspected successfully."
                    : "No /robots.txt file found (AI search crawlers can crawl by default)."}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                crawlerResult.blockedAiBots.length === 0
                  ? "border-lime-core/40 bg-lime-core/15 text-lime-bright"
                  : "border-red-400/40 bg-red-500/15 text-red-300"
              }`}
            >
              {crawlerResult.blockedAiBots.length === 0 ? "PASS" : "ACTION NEEDED"}
            </span>
          </div>

          {crawlerResult.blockedAiBots.length > 0 ? (
            <div className="space-y-3 rounded-xl border border-beak-amber/35 bg-teal-deep/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-beak-amber">
                  Recommended robots.txt allow-list patch
                </span>
                <button
                  type="button"
                  onClick={() => void copyText(robotsAllowPatch, "robots-patch")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-border bg-teal-surface px-2.5 py-1 text-xs text-ivory transition hover:border-lime-core/50"
                >
                  {copiedTarget === "robots-patch" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-lime-bright" aria-hidden="true" />
                      <span className="text-lime-bright">Copied Patch!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Patch</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-teal-border bg-teal-canvas p-3 font-mono text-xs text-lime-bright">
                {robotsAllowPatch}
              </pre>
            </div>
          ) : null}

          {crawlerResult.robotsPreview ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[11px] text-ivory-subtle">
                  Live robots.txt preview
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(crawlerResult.robotsPreview, "robots-preview")
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-teal-border bg-teal-deep px-2 py-1 font-mono text-[11px] text-ivory-muted hover:text-ivory"
                >
                  {copiedTarget === "robots-preview" ? (
                    <>
                      <Check className="h-3 w-3 text-lime-bright" aria-hidden="true" />
                      <span className="text-lime-bright">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-64 overflow-auto rounded-xl border border-teal-border bg-teal-deep p-4 font-mono text-xs text-ivory-muted">
                {crawlerResult.robotsPreview}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Output: JSON-LD Validator */}
      {!loading && schemaResult ? (
        <div
          aria-live="polite"
          className="space-y-4 rounded-2xl border border-teal-border bg-teal-surface/85 p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {schemaResult.passed ? (
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-lime-bright"
                  aria-hidden="true"
                />
              ) : (
                <XCircle
                  className="h-5 w-5 shrink-0 text-red-400"
                  aria-hidden="true"
                />
              )}
              <h3 className="font-semibold text-ivory">
                {schemaResult.passed
                  ? "Valid AEO structured schemas detected"
                  : "Missing core AEO structured schemas"}
              </h3>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                schemaResult.passed
                  ? "border-lime-core/40 bg-lime-core/15 text-lime-bright"
                  : "border-beak-amber/40 bg-beak-amber/15 text-amber-300"
              }`}
            >
              {schemaResult.detectedTypes.length} detected
            </span>
          </div>

          {schemaResult.detectedTypes.length > 0 ? (
            <div>
              <div className="font-mono text-[11px] text-ivory-subtle">
                Detected schema.org types
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {schemaResult.detectedTypes.map((typeName) => (
                  <span
                    key={typeName}
                    className="rounded-full border border-lime-core/35 bg-lime-core/12 px-3 py-1 font-mono text-xs font-medium text-lime-bright"
                  >
                    {typeName}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {schemaResult.missingRecommended.length > 0 ? (
            <div>
              <div className="font-mono text-[11px] text-ivory-subtle">
                Recommended to add for higher AI citation accuracy
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {schemaResult.missingRecommended.map((missing) => (
                  <span
                    key={missing}
                    className="rounded-full border border-beak-amber/40 bg-beak-amber/12 px-3 py-1 font-mono text-xs font-medium text-amber-300"
                  >
                    + {missing}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Output: Citation Readiness Scan */}
      {!loading && scanResult ? (
        <div
          aria-live="polite"
          className="space-y-5 rounded-2xl border border-teal-border bg-teal-surface/85 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 rounded-xl border border-teal-border/80 bg-teal-deep/75 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-ivory-subtle">
                AEO Readiness Score
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="tabular-nums-metric text-4xl font-bold text-lime-bright">
                  {scanResult.score}
                </span>
                <span className="font-mono text-sm text-ivory-subtle">/100</span>
                <span className="ml-2 rounded-full border border-teal-border bg-teal-surface px-2.5 py-0.5 font-mono text-[11px] text-ivory-muted">
                  {scanPassedCount}/{scanTotalCount} checks passed
                </span>
              </div>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-ivory-muted sm:text-sm">
              {scanResult.headlineRecommendation}
            </p>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-teal-deep">
            <div
              className="bg-lime-gradient h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.max(4, Math.min(100, scanResult.score))}%`,
              }}
            />
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {(scanResult.checks ?? []).map((c) => (
              <div
                key={c.key}
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                  c.passed
                    ? "border-teal-border bg-teal-deep/80"
                    : "border-red-500/30 bg-red-950/15"
                }`}
              >
                {c.passed ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-lime-bright"
                    aria-hidden="true"
                  />
                ) : (
                  <XCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-ivory">{c.label}</div>
                  <div className="mt-0.5 leading-relaxed text-ivory-muted">
                    {c.details}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {(scanResult.samplePrompts ?? []).length > 0 ? (
            <div className="rounded-xl border border-teal-border bg-teal-deep/70 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-lime-bright">
                  Sample buyer prompts to track daily:
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      scanResult.samplePrompts.join("\n"),
                      "scan-prompts"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-teal-border bg-teal-surface px-2.5 py-1 font-mono text-[11px] text-ivory-muted hover:text-ivory"
                >
                  {copiedTarget === "scan-prompts" ? (
                    <>
                      <Check className="h-3 w-3 text-lime-bright" aria-hidden="true" />
                      <span className="text-lime-bright">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy prompts</span>
                    </>
                  )}
                </button>
              </div>
              <ul className="mt-2.5 space-y-1.5 text-ivory-muted">
                {scanResult.samplePrompts.map((p) => (
                  <li key={p}>• &ldquo;{p}&rdquo;</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Conversion Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-lime-core/40 bg-lime-core/10 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="max-w-xl">
          <h3 className="font-bold tracking-tight text-ivory">
            Automate this every day across ChatGPT, Perplexity, Claude &amp; Google AIO
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-ivory-muted">
            Track 50–1,000 buyer prompts automatically, uncover Reddit &amp; GitHub
            citation gaps, and ship fixes via AI agents. 20% off first month
            applied automatically (<code className="font-mono text-lime-bright">LAUNCH20</code>).
          </p>
        </div>
        <Link
          href="/pricing"
          className="bg-lime-gradient inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-teal-deep transition hover:brightness-110"
        >
          <span>Start 7-Day Free Trial</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
