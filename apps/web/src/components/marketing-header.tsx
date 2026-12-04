import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getParrotRankMode } from "@parrotrank/core/config";
import { BrandLogo } from "./brand-logo";

export function MarketingHeader() {
  const mode = getParrotRankMode(process.env.NEXT_PUBLIC_PARROTRANK_MODE);

  return (
    <header className="border-b border-teal-border/80 bg-teal-canvas/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="flex shrink-0 items-center gap-3">
          <Link href="/">
            <BrandLogo size="sm" />
          </Link>
          <span className="hidden rounded-full border border-teal-border bg-teal-surface px-2.5 py-0.5 font-mono text-[11px] text-ivory-muted lg:inline-block">
            {mode === "cloud" ? "cloud" : "self-hosted · AGPLv3"}
          </span>
        </div>

        <nav className="flex shrink-0 items-center gap-3 text-xs sm:gap-5 sm:text-sm">
          <Link
            href="/tools"
            className="hidden font-medium text-ivory-muted transition hover:text-ivory md:inline"
          >
            Free Tools
          </Link>
          <Link
            href="/docs"
            className="hidden font-medium text-ivory-muted transition hover:text-ivory md:inline"
          >
            Docs
          </Link>
          <Link
            href="/pricing"
            className="hidden font-medium text-ivory-muted transition hover:text-ivory sm:inline"
          >
            Pricing
          </Link>
          <Link
            href="/auth"
            className="font-medium text-ivory-muted transition hover:text-ivory"
          >
            Sign in
          </Link>
          <Link
            href="/app"
            className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold tracking-tight text-teal-deep transition hover:brightness-110 sm:px-4 sm:text-sm"
          >
            Dashboard
            <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </Link>
        </nav>
      </div>
    </header>
  );
}
