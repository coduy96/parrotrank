"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Radar,
  Sparkles,
  XCircle,
} from "lucide-react";
import { API_URL } from "@/lib/auth-client";
import { trackDataFastGoal } from "./datafast-script";

interface PublicScanResponse {
  domain: string;
  brandName: string;
  score: number;
  cached: boolean;
  headlineRecommendation: string;
  suggestedPatchesCount: number;
  checks: Array<{
    key: string;
    label: string;
    passed: boolean;
    severity: string;
    details: string;
  }>;
  samplePrompts: string[];
  liveSampleProbe?: Record<string, unknown> | null;
}

const EXAMPLE_DOMAINS = [
  "parrotrank.com",
  "stripe.com",
  "linear.app",
  "supabase.com",
] as const;

const SCAN_STEPS = [
  "Resolving domain & fetching /llms.txt...",
  "Auditing robots.txt AI crawler permissions...",
  "Inspecting JSON-LD schemas & SSR metadata...",
  "Scoring AEO readiness & generating buyer prompts...",
] as const;

function getScoreTier(score: number): {
  label: string;
  stroke: string;
  badgeClass: string;
  textClass: string;
} {
  if (score >= 80) {
    return {
      label: "Strong AEO Readiness",
      stroke: "#86ef24",
      badgeClass: "border-lime-core/40 bg-lime-core/15 text-lime-bright",
      textClass: "text-lime-bright",
    };
  }
  if (score >= 50) {
    return {
      label: "Citation Gaps Found",
      stroke: "#f59e0b",
      badgeClass: "border-beak-amber/40 bg-beak-amber/15 text-amber-300",
      textClass: "text-beak-amber",
    };
  }
  return {
    label: "Critical Blockers",
    stroke: "#f87171",
    badgeClass: "border-red-400/40 bg-red-500/15 text-red-300",
    textClass: "text-red-400",
  };
}

export function InstantFreeScan() {
  const [domain, setDomain] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicScanResponse | null>(null);
  const [copiedPrompts, setCopiedPrompts] = useState(false);

  useEffect(() => {
    if (!loading) {
      setLoadingStep(0);
      return;
    }
    const timer = window.setInterval(() => {
      setLoadingStep((prev) =>
        prev < SCAN_STEPS.length - 1 ? prev + 1 : prev
      );
    }, 850);
    return () => window.clearInterval(timer);
  }, [loading]);

  async function runScan(rawDomain: string) {
    const trimmed = rawDomain.trim();
    if (!trimmed) return;

    setDomain(trimmed);
    setLoading(true);
    setLoadingStep(0);
    setError(null);
    trackDataFastGoal("homepage_instant_scan", { domain: trimmed });

    try {
      const res = await fetch(`${API_URL}/v1/public/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string" ? data.error : "Scan failed"
        );
      }
      setResult(data as PublicScanResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to scan domain");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runScan(domain);
  }

  async function handleCopyPrompts() {
    if (!result?.samplePrompts?.length) return;
    await navigator.clipboard
      .writeText(result.samplePrompts.join("\n"))
      .catch(() => {});
    setCopiedPrompts(true);
    window.setTimeout(() => setCopiedPrompts(false), 1800);
  }

  const passedCount = result
    ? (result.checks ?? []).filter((c) => c.passed).length
    : 0;
  const totalChecks = result ? (result.checks ?? []).length : 0;
  const clampedScore = result ? Math.max(0, Math.min(100, result.score)) : 0;
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - clampedScore / 100);
  const tier = getScoreTier(clampedScore);

  return (
    <div
      id="instant-scan"
      aria-busy={loading}
      className="mx-auto mt-8 max-w-3xl rounded-2xl border border-teal-border bg-teal-surface/85 p-4 text-left shadow-[0_24px_64px_-24px_rgba(2,20,19,0.95)] ring-1 ring-lime-core/10 sm:p-5"
    >
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-lime-bright">
          <Radar className="h-3.5 w-3.5" aria-hidden="true" />
          Instant Free AI Search Audit (No Signup Required)
        </span>
        <span className="font-mono text-[11px] text-ivory-subtle">
          6 checks · /llms.txt · AI Bots · JSON-LD · SSR · Comparisons
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="instant-scan-domain" className="sr-only">
          Website domain to audit
        </label>
        <input
          id="instant-scan-domain"
          type="text"
          required
          autoComplete="url"
          inputMode="url"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="Enter your domain (e.g. yoursite.com)"
          className="flex-1 rounded-xl border border-teal-border bg-teal-deep px-4 py-3 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core"
        />
        <button
          type="submit"
          disabled={loading}
          className="bg-lime-gradient inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold tracking-tight text-teal-deep shadow-[0_0_24px_rgba(134,239,36,0.22)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Scanning Live...</span>
            </>
          ) : (
            <>
              <span>Scan My Site Free</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      {/* 1-click example domain chips */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
        <span className="font-mono text-ivory-subtle">Try 1-click audit:</span>
        {EXAMPLE_DOMAINS.map((sample) => (
          <button
            key={sample}
            type="button"
            disabled={loading}
            onClick={() => void runScan(sample)}
            className="rounded-full border border-teal-border bg-teal-deep/80 px-2.5 py-1 font-mono text-[11px] text-ivory-muted transition hover:border-lime-core/50 hover:text-lime-bright disabled:opacity-50"
          >
            {sample}
          </button>
        ))}
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300"
        >
          {error}
        </div>
      ) : null}

      {/* Multi-step loading feedback with zero-CLS skeleton */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 space-y-4 border-t border-teal-border/80 pt-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-2 font-medium text-lime-bright">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>{SCAN_STEPS[loadingStep]}</span>
            </div>
            <span className="font-mono text-[11px] text-ivory-subtle tabular-nums-metric">
              Step {loadingStep + 1} / {SCAN_STEPS.length}
            </span>
          </div>

          <div className="h-1.5 overflow-hidden rounded-full bg-teal-deep">
            <div
              className="bg-lime-gradient h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.round(((loadingStep + 1) / SCAN_STEPS.length) * 100)}%`,
              }}
            />
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-16 animate-pulse rounded-xl border border-teal-border/70 bg-teal-deep/70 p-3"
              >
                <div className="h-3 w-2/3 rounded bg-teal-elevated" />
                <div className="mt-2 h-2.5 w-5/6 rounded bg-teal-surface" />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Structured Score Breakdown Results */}
      {!loading && result ? (
        <div
          aria-live="polite"
          className="mt-5 space-y-5 border-t border-teal-border pt-5"
        >
          <div className="flex flex-col gap-5 rounded-xl border border-teal-border/80 bg-teal-deep/65 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-center gap-4">
              {/* Circular SVG score gauge */}
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                <svg
                  viewBox="0 0 88 88"
                  className="h-20 w-20 -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="44"
                    cy="44"
                    r={ringRadius}
                    fill="none"
                    stroke="#124846"
                    strokeWidth="7"
                  />
                  <circle
                    cx="44"
                    cy="44"
                    r={ringRadius}
                    fill="none"
                    stroke={tier.stroke}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    className={`tabular-nums-metric text-xl font-bold leading-none ${tier.textClass}`}
                  >
                    {result.score}
                  </span>
                  <span className="font-mono text-[10px] text-ivory-subtle">
                    /100
                  </span>
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-ivory">
                    {result.domain}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${tier.badgeClass}`}
                  >
                    {tier.label}
                  </span>
                  {result.cached ? (
                    <span className="rounded-full border border-teal-border bg-teal-surface px-2 py-0.5 font-mono text-[10px] text-ivory-subtle">
                      24h cache
                    </span>
                  ) : null}
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-ivory-muted sm:text-sm">
                  {result.headlineRecommendation}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[11px] text-ivory-subtle">
                  <span>
                    <strong className="text-ivory">{passedCount}/{totalChecks}</strong>{" "}
                    checks passed
                  </span>
                  {result.suggestedPatchesCount > 0 ? (
                    <span>
                      ·{" "}
                      <strong className="text-beak-amber">
                        {result.suggestedPatchesCount}
                      </strong>{" "}
                      auto-fix patches available
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-col gap-2 sm:items-end">
              <Link
                href="/pricing"
                className="bg-lime-gradient inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-bold text-teal-deep transition hover:brightness-110"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Auto-Fix &amp; Track Daily (7-Day Trial)</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/tools"
                className="text-center font-mono text-[11px] text-ivory-muted transition hover:text-lime-bright sm:text-right"
              >
                Or open individual free AEO tools →
              </Link>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(result.checks ?? []).map((ch) => (
              <div
                key={ch.key}
                className={`flex items-start gap-2.5 rounded-xl border bg-teal-deep/80 p-3.5 text-xs ${
                  ch.passed
                    ? "border-teal-border/90"
                    : "border-red-500/30 bg-red-950/15"
                }`}
              >
                {ch.passed ? (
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
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ivory">{ch.label}</span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                        ch.passed
                          ? "bg-lime-core/15 text-lime-bright"
                          : "bg-red-500/15 text-red-300"
                      }`}
                    >
                      {ch.passed ? "Pass" : ch.severity || "Fix"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-ivory-muted">
                    {ch.details}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {(result.samplePrompts ?? []).length > 0 ? (
            <div className="rounded-xl border border-teal-border bg-teal-deep/65 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-[11px] font-semibold text-lime-bright">
                  Sample buyer prompts monitored daily across ChatGPT, Perplexity, Claude &amp; Google AIO:
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompts()}
                  className="inline-flex items-center gap-1 rounded-md border border-teal-border bg-teal-surface px-2.5 py-1 font-mono text-[11px] text-ivory-muted transition hover:border-lime-core/50 hover:text-ivory"
                >
                  {copiedPrompts ? (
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
              <ul className="mt-2.5 grid gap-1.5 text-ivory-muted sm:grid-cols-2">
                {result.samplePrompts.map((p) => (
                  <li
                    key={p}
                    className="rounded-lg border border-teal-border/60 bg-teal-surface/40 px-3 py-2 text-xs text-ivory/90"
                  >
                    &ldquo;{p}&rdquo;
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
