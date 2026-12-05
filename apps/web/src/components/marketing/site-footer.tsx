import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-recessed">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand & Machine-Readable AEO Signals */}
          <div className="lg:col-span-4">
            <Link href="/" aria-label="ParrotRank home" className="inline-block">
              <BrandLogo size="sm" />
            </Link>
            <p className="mt-3.5 max-w-sm text-xs leading-relaxed text-ink-muted">
              Open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) &amp;
              SEO Growth Engine. Self-host in 2 Docker containers or run on
              ParrotRank Cloud with all LLM providers bundled.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2 font-mono text-[11px]">
              {[
                "/llms.txt",
                "/llms-full.txt",
                "/docs/llms.txt",
                "/sitemap.xml",
              ].map((endpoint) => (
                <a
                  key={endpoint}
                  href={endpoint}
                  className="rounded-md border border-white/[0.08] bg-white/[0.02] px-2.5 py-1 text-ink-muted transition hover:border-white/20 hover:text-ink"
                >
                  {endpoint}
                </a>
              ))}
            </div>
          </div>

          {/* Product */}
          <div className="lg:col-span-2">
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              Product
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-xs text-ink-muted">
              <li>
                <Link href="/#instant-scan" className="transition hover:text-ink">
                  Instant Free Audit
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="transition hover:text-ink">
                  Pricing &amp; Plans
                </Link>
              </li>
              <li>
                <Link href="/tools" className="transition hover:text-ink">
                  5 Free AEO Tools
                </Link>
              </li>
              <li>
                <Link href="/agents" className="transition hover:text-ink">
                  15 AI Agents
                </Link>
              </li>
              <li>
                <Link href="/app" className="transition hover:text-ink">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link href="/auth" className="transition hover:text-ink">
                  Sign in
                </Link>
              </li>
            </ul>
          </div>

          {/* AI Agents */}
          <div className="lg:col-span-2">
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              AI Agents
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-xs text-ink-muted">
              <li>
                <Link href="/agents" className="transition hover:text-ink">
                  All 15 Integrations
                </Link>
              </li>
              <li>
                <Link
                  href="/agents/claude-code"
                  className="transition hover:text-ink"
                >
                  Claude Code
                </Link>
              </li>
              <li>
                <Link
                  href="/agents/chatgpt"
                  className="transition hover:text-ink"
                >
                  ChatGPT
                </Link>
              </li>
              <li>
                <Link
                  href="/agents/cursor"
                  className="transition hover:text-ink"
                >
                  Cursor
                </Link>
              </li>
              <li>
                <Link
                  href="/agents/openclaw"
                  className="transition hover:text-ink"
                >
                  OpenClaw
                </Link>
              </li>
              <li>
                <Link href="/agents/n8n" className="transition hover:text-ink">
                  n8n Node
                </Link>
              </li>
            </ul>
          </div>

          {/* Developers */}
          <div className="lg:col-span-2">
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              Developers
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-xs text-ink-muted">
              <li>
                <Link href="/docs/quickstart" className="transition hover:text-ink">
                  Docker Quickstart
                </Link>
              </li>
              <li>
                <Link href="/docs/mcp" className="transition hover:text-ink">
                  Remote MCP (OAuth 2.1)
                </Link>
              </li>
              <li>
                <Link href="/docs/cli" className="transition hover:text-ink">
                  npm CLI &amp; SKILL.md
                </Link>
              </li>
              <li>
                <Link href="/docs/edge" className="transition hover:text-ink">
                  @parrotrank/edge
                </Link>
              </li>
              <li>
                <Link href="/docs/n8n" className="transition hover:text-ink">
                  n8n Node
                </Link>
              </li>
              <li>
                <Link href="/docs/api" className="transition hover:text-ink">
                  REST API v1
                </Link>
              </li>
            </ul>
          </div>

          {/* Comparisons */}
          <div className="lg:col-span-2">
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              Compare Alternatives
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-xs text-ink-muted">
              <li>
                <Link href="/vs/profound" className="transition hover:text-ink">
                  ParrotRank vs Profound
                </Link>
              </li>
              <li>
                <Link href="/vs/peec-ai" className="transition hover:text-ink">
                  ParrotRank vs Peec AI
                </Link>
              </li>
              <li>
                <Link href="/vs/rankspot" className="transition hover:text-ink">
                  ParrotRank vs RankSpot
                </Link>
              </li>
              <li>
                <Link href="/vs/otterly-ai" className="transition hover:text-ink">
                  ParrotRank vs Otterly.ai
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/[0.06] pt-6 text-[11px] text-ink-subtle sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p>
              © {new Date().getFullYear()} ParrotRank · Open-Source AGPLv3 License.
            </p>
            <a
              href="https://github.com/coduy96/parrotrank"
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-ink"
            >
              GitHub
            </a>
            <a
              href="https://x.com/CoDuy96"
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-ink"
            >
              X (@CoDuy96)
            </a>
            <Link href="/privacy" className="transition hover:text-ink">
              Privacy Policy
            </Link>
            <Link href="/terms" className="transition hover:text-ink">
              Terms of Service
            </Link>
            <a
              href="mailto:support@parrotrank.com"
              className="transition hover:text-ink"
            >
              Support
            </a>
          </div>
          <p className="inline-flex items-center gap-2 font-mono">
            <span
              className="h-1.5 w-1.5 rounded-full bg-signal-emerald"
              aria-hidden="true"
            />
            <span>Human-in-the-loop GitHub PRs · Zero secrets in LLM context</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
