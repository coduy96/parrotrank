"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Copy, Sparkles, XCircle } from "lucide-react";
import { API_URL } from "@/lib/auth-client";
import { trackDataFastGoal } from "@/components/datafast-script";
import type { FreeToolDefinition } from "@/lib/free-tools";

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
  const [copied, setCopied] = useState(false);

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

  async function handleCopy() {
    if (!outputText) return;
    await navigator.clipboard.writeText(outputText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleRun}
        className="rounded-2xl border border-teal-border bg-teal-surface/80 p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-ivory-muted">
              Website Domain
            </label>
            <input
              type="text"
              required={tool.slug !== "json-ld-aeo-validator"}
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="e.g. example.com"
              className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
            />
          </div>

          {tool.slug === "llms-txt-generator" ||
          tool.slug === "chatgpt-citation-checker" ||
          tool.slug === "comparison-page-outline" ? (
            <div>
              <label className="block text-xs font-medium text-ivory-muted">
                Brand Name
              </label>
              <input
                type="text"
                required={tool.slug === "comparison-page-outline"}
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="e.g. Acme Cloud"
                className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
              />
            </div>
          ) : null}

          {tool.slug === "comparison-page-outline" ? (
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-ivory-muted">
                Competitor to Compare Against
              </label>
              <input
                type="text"
                required
                value={competitorName}
                onChange={(e) => setCompetitorName(e.target.value)}
                placeholder="e.g. Ahrefs, Profound, or RankSpot"
                className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
              />
            </div>
          ) : null}

          {tool.slug === "llms-txt-generator" ||
          tool.slug === "json-ld-aeo-validator" ? (
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-ivory-muted">
                {tool.slug === "llms-txt-generator"
                  ? "One-line product positioning (optional)"
                  : "Or paste raw HTML / JSON-LD snippet (optional)"}
              </label>
              <textarea
                rows={4}
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                placeholder={
                  tool.slug === "llms-txt-generator"
                    ? "Open-source agent-first AI search visibility platform."
                    : '{"@context":"https://schema.org","@type":"SoftwareApplication","name":"Acme"}'
                }
                className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep p-3 font-mono text-xs text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
              />
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="bg-lime-gradient mt-5 inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold tracking-tight text-teal-deep transition hover:brightness-110 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {loading ? "Running Live Check..." : `Run ${tool.name}`}
        </button>
      </form>

      {/* Output: Text / Markdown */}
      {outputText ? (
        <div className="overflow-hidden rounded-2xl border border-teal-border bg-teal-surface/80">
          <div className="flex items-center justify-between border-b border-teal-border bg-teal-deep px-4 py-3">
            <span className="font-mono text-xs text-lime-bright">
              Generated Output
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-border px-2.5 py-1 text-xs text-ivory hover:border-lime-core/50"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
          <pre className="max-h-[480px] overflow-auto bg-teal-deep/80 p-5 font-mono text-xs leading-relaxed text-ivory">
            {outputText}
          </pre>
        </div>
      ) : null}

      {/* Output: Crawler Checker */}
      {crawlerResult ? (
        <div className="rounded-2xl border border-teal-border bg-teal-surface/80 p-6">
          <div className="flex items-center gap-2">
            {crawlerResult.blockedAiBots.length === 0 ? (
              <CheckCircle2 className="h-5 w-5 text-lime-bright" />
            ) : (
              <XCircle className="h-5 w-5 text-red-400" />
            )}
            <h3 className="font-semibold text-ivory">
              {crawlerResult.blockedAiBots.length === 0
                ? `All AI search crawlers allowed on ${crawlerResult.domain}`
                : `Blocked AI bots found: ${crawlerResult.blockedAiBots.join(", ")}`}
            </h3>
          </div>
          {crawlerResult.robotsPreview ? (
            <pre className="mt-4 max-h-64 overflow-auto rounded-lg border border-teal-border bg-teal-deep p-4 font-mono text-xs text-ivory-muted">
              {crawlerResult.robotsPreview}
            </pre>
          ) : (
            <p className="mt-2 text-xs text-ivory-muted">
              No robots.txt found (AI crawlers can crawl by default).
            </p>
          )}
        </div>
      ) : null}

      {/* Output: JSON-LD Validator */}
      {schemaResult ? (
        <div className="rounded-2xl border border-teal-border bg-teal-surface/80 p-6">
          <div className="flex items-center gap-2">
            {schemaResult.passed ? (
              <CheckCircle2 className="h-5 w-5 text-lime-bright" />
            ) : (
              <XCircle className="h-5 w-5 text-red-400" />
            )}
            <h3 className="font-semibold text-ivory">
              {schemaResult.passed
                ? `Valid AEO schemas detected: ${schemaResult.detectedTypes.join(", ")}`
                : "Missing core AEO structured schemas"}
            </h3>
          </div>
          {schemaResult.missingRecommended.length > 0 ? (
            <p className="mt-2 text-xs text-ivory-muted">
              Recommended to add:{" "}
              <span className="font-mono text-beak-amber">
                {schemaResult.missingRecommended.join(", ")}
              </span>
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Output: Citation Readiness Scan */}
      {scanResult ? (
        <div className="rounded-2xl border border-teal-border bg-teal-surface/80 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-ivory-muted">AEO Readiness Score</div>
              <div className="text-4xl font-bold text-lime-bright">
                {scanResult.score}/100
              </div>
            </div>
            <p className="max-w-md text-xs text-ivory-muted">
              {scanResult.headlineRecommendation}
            </p>
          </div>
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {(scanResult.checks ?? []).map((c) => (
              <div
                key={c.key}
                className="flex items-start gap-2 rounded-lg border border-teal-border bg-teal-deep/80 p-3 text-xs"
              >
                {c.passed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-bright" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                )}
                <div>
                  <div className="font-semibold text-ivory">{c.label}</div>
                  <div className="mt-0.5 text-ivory-muted">{c.details}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Conversion Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-lime-core/40 bg-lime-core/10 p-6">
        <div>
          <h3 className="font-bold tracking-tight text-ivory">
            Automate this every day across ChatGPT, Perplexity, Claude &amp; Google AIO
          </h3>
          <p className="mt-1 text-xs text-ivory-muted">
            Track 50–1,000 buyer prompts automatically, uncover Reddit &amp; GitHub
            citation gaps, and ship fixes via AI agents. 20% off first month
            applied automatically.
          </p>
        </div>
        <Link
          href="/pricing"
          className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-bold text-teal-deep hover:brightness-110"
        >
          Start 7-Day Free Trial
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
