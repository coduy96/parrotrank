"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Radar, XCircle } from "lucide-react";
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

export function InstantFreeScan() {
  const [domain, setDomain] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicScanResponse | null>(null);

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    if (!domain.trim()) return;
    setLoading(true);
    setError(null);
    trackDataFastGoal("homepage_instant_scan", { domain: domain.trim() });

    try {
      const res = await fetch(`${API_URL}/v1/public/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domain.trim() }),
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

  return (
    <div className="mt-10 rounded-2xl border border-teal-border bg-teal-surface/80 p-5 shadow-2xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-lime-bright">
          <Radar className="h-3.5 w-3.5" />
          Instant Free AI Search Audit (No Signup Required)
        </span>
        <span className="font-mono text-[11px] text-ivory-subtle">
          Checks /llms.txt · AI Bots · JSON-LD · SSR · Comparison Coverage
        </span>
      </div>

      <form onSubmit={handleScan} className="flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          required
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="Enter your domain (e.g. example.com)"
          className="flex-1 rounded-lg border border-teal-border bg-teal-deep px-4 py-3 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
        />
        <button
          type="submit"
          disabled={loading}
          className="bg-lime-gradient inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-bold tracking-tight text-teal-deep shadow-[0_0_24px_rgba(134,239,36,0.22)] transition hover:brightness-110 disabled:opacity-50"
        >
          {loading ? "Scanning Live..." : "Scan My Site Free"}
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      {error ? (
        <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
          {error}
        </div>
      ) : null}

      {result ? (
        <div className="mt-5 space-y-4 border-t border-teal-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="font-mono text-xs text-ivory-muted">
                Live Audit · {result.domain}
                {result.cached ? " (24h cache)" : ""}
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="text-3xl font-bold tracking-tight text-lime-bright">
                  {result.score}/100
                </span>
                <span className="text-xs text-ivory-muted">
                  {result.headlineRecommendation}
                </span>
              </div>
            </div>
            <Link
              href="/pricing"
              className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-bold text-teal-deep hover:brightness-110"
            >
              Auto-Fix &amp; Track Daily (7-Day Trial · 20% Off)
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(result.checks ?? []).map((ch) => (
              <div
                key={ch.key}
                className="flex items-start gap-2 rounded-lg border border-teal-border bg-teal-deep/80 p-3 text-xs"
              >
                {ch.passed ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-bright" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-ivory">{ch.label}</div>
                  <div className="mt-0.5 text-[11px] text-ivory-muted">
                    {ch.details}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {(result.samplePrompts ?? []).length > 0 ? (
            <div className="rounded-lg border border-teal-border bg-teal-deep/60 p-3.5 text-xs">
              <div className="font-mono text-[11px] text-lime-bright">
                Sample buyer prompts we will monitor daily across ChatGPT, Perplexity, Claude &amp; Google AIO:
              </div>
              <ul className="mt-1.5 space-y-1 text-ivory-muted">
                {result.samplePrompts.map((p) => (
                  <li key={p}>• &ldquo;{p}&rdquo;</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
