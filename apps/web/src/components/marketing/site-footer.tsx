import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-teal-border/80 bg-teal-deep/85">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand & Machine-Readable AEO Signals */}
          <div className="lg:col-span-5">
            <Link href="/" aria-label="ParrotRank home" className="inline-block">
              <BrandLogo size="sm" />
            </Link>
            <p className="mt-3 max-w-sm text-xs leading-relaxed text-ivory-muted">
              Open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) &amp;
              SEO Growth Engine. Self-host in 2 Docker containers or run on
              ParrotRank Cloud with all LLM providers bundled.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <a
                href="/llms.txt"
                className="rounded-md border border-lime-core/30 bg-lime-core/10 px-2.5 py-1 text-lime-bright transition hover:border-lime-core/60 hover:bg-lime-core/15"
              >
                /llms.txt
              </a>
              <a
                href="/llms-full.txt"
                className="rounded-md border border-teal-border bg-teal-surface/70 px-2.5 py-1 text-ivory-muted transition hover:border-lime-core/40 hover:text-ivory"
              >
                /llms-full.txt
              </a>
              <a
                href="/docs/llms.txt"
                className="rounded-md border border-teal-border bg-teal-surface/70 px-2.5 py-1 text-ivory-muted transition hover:border-lime-core/40 hover:text-ivory"
              >
                /docs/llms.txt
              </a>
              <a
                href="/sitemap.xml"
                className="rounded-md border border-teal-border bg-teal-surface/70 px-2.5 py-1 text-ivory-muted transition hover:border-lime-core/40 hover:text-ivory"
              >
                /sitemap.xml
              </a>
            </div>
          </div>

          {/* Product */}
          <div className="lg:col-span-2">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ivory-subtle">
              Product
            </h2>
            <ul className="mt-3 space-y-2.5 text-xs text-ivory-muted">
              <li>
                <Link href="/#instant-scan" className="transition hover:text-lime-bright">
                  Instant Free Audit
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="transition hover:text-lime-bright">
                  Pricing &amp; Plans
                </Link>
              </li>
              <li>
                <Link href="/tools" className="transition hover:text-lime-bright">
                  5 Free AEO Tools
                </Link>
              </li>
              <li>
                <Link href="/app" className="transition hover:text-lime-bright">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link href="/auth" className="transition hover:text-lime-bright">
                  Sign in
                </Link>
              </li>
            </ul>
          </div>

          {/* Developers & Agents */}
          <div className="lg:col-span-2">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ivory-subtle">
              Developers
            </h2>
            <ul className="mt-3 space-y-2.5 text-xs text-ivory-muted">
              <li>
                <Link href="/docs/quickstart" className="transition hover:text-lime-bright">
                  Docker Quickstart
                </Link>
              </li>
              <li>
                <Link href="/docs/mcp" className="transition hover:text-lime-bright">
                  Remote MCP (OAuth 2.1)
                </Link>
              </li>
              <li>
                <Link href="/docs/cli" className="transition hover:text-lime-bright">
                  npm CLI &amp; SKILL.md
                </Link>
              </li>
              <li>
                <Link href="/docs/edge" className="transition hover:text-lime-bright">
                  @parrotrank/edge
                </Link>
              </li>
              <li>
                <Link href="/docs/n8n" className="transition hover:text-lime-bright">
                  n8n Node
                </Link>
              </li>
              <li>
                <Link href="/docs/api" className="transition hover:text-lime-bright">
                  REST API v1
                </Link>
              </li>
            </ul>
          </div>

          {/* Comparisons */}
          <div className="lg:col-span-3">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ivory-subtle">
              Compare Alternatives
            </h2>
            <ul className="mt-3 space-y-2.5 text-xs text-ivory-muted">
              <li>
                <Link href="/vs/profound" className="transition hover:text-lime-bright">
                  ParrotRank vs Profound
                </Link>
              </li>
              <li>
                <Link href="/vs/peec-ai" className="transition hover:text-lime-bright">
                  ParrotRank vs Peec AI
                </Link>
              </li>
              <li>
                <Link href="/vs/rankspot" className="transition hover:text-lime-bright">
                  ParrotRank vs RankSpot
                </Link>
              </li>
              <li>
                <Link href="/vs/otterly-ai" className="transition hover:text-lime-bright">
                  ParrotRank vs Otterly.ai
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-teal-border/70 pt-6 text-[11px] text-ivory-subtle sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p>
              © {new Date().getFullYear()} ParrotRank · Open-Source AGPLv3 License.
            </p>
            <Link href="/privacy" className="transition hover:text-lime-bright">
              Privacy Policy
            </Link>
            <Link href="/terms" className="transition hover:text-lime-bright">
              Terms of Service
            </Link>
          </div>
          <p className="font-mono">
            Human-in-the-loop GitHub PRs · Zero raw API keys in LLM context
          </p>
        </div>
      </div>
    </footer>
  );
}
