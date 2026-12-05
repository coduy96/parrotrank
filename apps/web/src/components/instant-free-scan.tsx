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
  RotateCcw,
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
      stroke: "#82e838",
      badgeClass:
        "border-primary/35 bg-primary/10 text-primary",
      textClass: "text-primary",
    };
  }
  if (score >= 50) {
    return {
      label: "Citation Gaps Found",
      stroke: "#fbbf24",
      badgeClass:
        "border-signal-amber/30 bg-signal-amber/10 text-signal-amber",
      textClass: "text-signal-amber",
    };
  }
  return {
    label: "Critical Blockers",
    stroke: "#f87171",
    badgeClass: "border-signal-red/30 bg-signal-red/10 text-signal-red",
    textClass: "text-signal-red",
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
      className="mx-auto mt-10 max-w-3xl rounded-2xl border border-white/[0.1] bg-surface/90 p-4 text-left shadow-[0_24px_80px_-24px_rgba(0,0,0,0.95)] sm:p-5"
    >
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-2 font-medium text-ink">
          <Radar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>Instant Free AEO Audit</span>
          <span className="rounded-full border border-white/[0.08] bg-recessed px-2 py-0.5 font-mono text-[10px] text-ink-subtle">
            No signup
          </span>
        </span>
        <span className="font-mono text-[11px] text-ink-subtle">
          6 checks · /llms.txt · AI Bots · JSON-LD · SSR
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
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
          className="flex-1 rounded-xl border border-white/[0.09] bg-recessed px-4 py-3 text-sm text-ink placeholder:text-ink-subtle outline-none transition focus:border-primary/60"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Scanning...</span>
            </>
          ) : (
            <>
              <span>Audit My Site</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      {/* 1-click example domain chips */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-ink-subtle">Try sample:</span>
          {EXAMPLE_DOMAINS.map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={loading}
              onClick={() => void runScan(sample)}
              className="rounded-md border border-white/[0.07] bg-recessed px-2.5 py-1 font-mono text-[11px] text-ink-muted transition hover:border-white/20 hover:text-ink disabled:opacity-50"
            >
              {sample}
            </button>
          ))}
        </div>
        {result && !loading ? (
          <button
            type="button"
            onClick={() => {
              setResult(null);
              setError(null);
              setDomain("");
            }}
            className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-subtle transition hover:text-ink"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-signal-red/30 bg-signal-red/10 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      ) : null}

      {/* Multi-step loading feedback */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 space-y-4 border-t border-white/[0.07] pt-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-2 font-medium text-ink">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" aria-hidden="true" />
              <span>{SCAN_STEPS[loadingStep]}</span>
            </div>
            <span className="font-mono text-[11px] text-ink-subtle tabular-nums-metric">
              Step {loadingStep + 1} / {SCAN_STEPS.length}
            </span>
          </div>

          <div className="h-1 overflow-hidden rounded-full bg-recessed">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{
                width: `${Math.round(((loadingStep + 1) / SCAN_STEPS.length) * 100)}%`,
              }}
            />
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-16 animate-pulse rounded-xl border border-white/[0.06] bg-recessed p-3"
              >
                <div className="h-3 w-2/3 rounded bg-elevated" />
                <div className="mt-2 h-2.5 w-5/6 rounded bg-surface" />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Structured Score Breakdown Results */}
      {!loading && result ? (
        <div
          aria-live="polite"
          className="mt-5 space-y-5 border-t border-white/[0.08] pt-5"
        >
          <div className="flex flex-col gap-5 rounded-xl border border-white/[0.08] bg-recessed p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-center gap-4">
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
                    stroke="#232329"
                    strokeWidth="6"
                  />
                  <circle
                    cx="44"
                    cy="44"
                    r={ringRadius}
                    fill="none"
                    stroke={tier.stroke}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    className={`tabular-nums-metric text-xl font-semibold leading-none ${tier.textClass}`}
                  >
                    {result.score}
                  </span>
                  <span className="font-mono text-[10px] text-ink-subtle">
                    /100
                  </span>
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-ink">
                    {result.domain}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${tier.badgeClass}`}
                  >
                    {tier.label}
                  </span>
                  {result.cached ? (
                    <span className="rounded-full border border-white/[0.08] bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-subtle">
                      24h cache
                    </span>
                  ) : null}
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted sm:text-sm">
                  {result.headlineRecommendation}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[11px] text-ink-subtle">
                  <span>
                    <strong className="text-ink">{passedCount}/{totalChecks}</strong>{" "}
                    checks passed
                  </span>
                  {result.suggestedPatchesCount > 0 ? (
                    <span>
                      ·{" "}
                      <strong className="text-signal-amber">
                        {result.suggestedPatchesCount}
                      </strong>{" "}
                      auto-fix patches queued
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-col gap-2 sm:items-end">
              <Link
                href="/pricing"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-primary-ink transition hover:bg-primary-hover"
              >
                <span>Track Live Citations (7-Day Trial)</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/tools"
                className="text-center font-mono text-[11px] text-ink-subtle transition hover:text-ink sm:text-right"
              >
                Or open individual free AEO tools →
              </Link>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(result.checks ?? []).map((ch) => (
              <div
                key={ch.key}
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                  ch.passed
                    ? "border-white/[0.07] bg-recessed"
                    : "border-signal-red/25 bg-signal-red/[0.04]"
                }`}
              >
                {ch.passed ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-signal-emerald"
                    aria-hidden="true"
                  />
                ) : (
                  <XCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-signal-red"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink">{ch.label}</span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase ${
                        ch.passed
                          ? "bg-white/[0.06] text-ink-muted"
                          : "bg-signal-red/15 text-signal-red"
                      }`}
                    >
                      {ch.passed ? "Pass" : ch.severity || "Fix"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                    {ch.details}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {(result.samplePrompts ?? []).length > 0 ? (
            <div className="rounded-xl border border-white/[0.07] bg-recessed p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-[11px] font-medium text-ink">
                  Buyer prompts ready for daily ChatGPT, Perplexity, Claude &amp; Google AIO monitoring:
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompts()}
                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.09] bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-muted transition hover:border-white/20 hover:text-ink"
                >
                  {copiedPrompts ? (
                    <>
                      <Check className="h-3 w-3 text-signal-emerald" aria-hidden="true" />
                      <span className="text-signal-emerald">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy prompts</span>
                    </>
                  )}
                </button>
              </div>
              <ul className="mt-2.5 grid gap-1.5 text-ink-muted sm:grid-cols-2">
                {result.samplePrompts.map((p) => (
                  <li
                    key={p}
                    className="rounded-lg border border-white/[0.06] bg-surface/60 px-3 py-2 text-xs text-ink/90"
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
