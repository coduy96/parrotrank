"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import { getParrotRankMode } from "@parrotrank/core/config";
import { AGENT_INTEGRATIONS } from "@/lib/agents-content";
import { GitHubIcon } from "./auth/social-icons";
import { BrandLogo } from "./brand-logo";

const FEATURED_AGENTS = AGENT_INTEGRATIONS.filter((a) => a.featuredInNav);

const NAV_LINKS = [
  { href: "/tools", label: "Free Tools" },
  { href: "/docs", label: "Docs" },
  { href: "/vs/profound", label: "Compare", matchPrefix: "/vs" },
  { href: "/pricing", label: "Pricing" },
] as const;

function isRouteActive(
  pathname: string | null,
  href: string,
  matchPrefix?: string
): boolean {
  if (!pathname) return false;
  const target = matchPrefix ?? href;
  if (target === "/") return pathname === "/";
  return pathname === target || pathname.startsWith(`${target}/`);
}

export function MarketingHeader() {
  const mode = getParrotRankMode(process.env.NEXT_PUBLIC_PARROTRANK_MODE);
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const agentsButtonRef = useRef<HTMLButtonElement>(null);
  const agentsMenuRef = useRef<HTMLDivElement>(null);

  const agentsActive = isRouteActive(pathname, "/agents");

  useEffect(() => {
    setMobileOpen(false);
    setAgentsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!agentsOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAgentsOpen(false);
        agentsButtonRef.current?.focus();
      }
    }

    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node | null;
      if (
        target &&
        agentsMenuRef.current &&
        !agentsMenuRef.current.contains(target) &&
        agentsButtonRef.current &&
        !agentsButtonRef.current.contains(target)
      ) {
        setAgentsOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [agentsOpen]);

  useEffect(() => {
    if (!mobileOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node | null;
      if (
        target &&
        drawerRef.current &&
        !drawerRef.current.contains(target) &&
        menuButtonRef.current &&
        !menuButtonRef.current.contains(target)
      ) {
        setMobileOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 shrink-0 items-center gap-3">
          <Link
            href="/"
            aria-label="ParrotRank home"
            className="rounded-md transition-opacity hover:opacity-90"
          >
            <BrandLogo size="sm" />
          </Link>
        </div>

        {/* Desktop primary navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.slice(0, 1).map((item) => {
            const active = isRouteActive(
              pathname,
              item.href,
              "matchPrefix" in item ? item.matchPrefix : undefined
            );
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-white/[0.07] text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <div className="relative">
            <button
              ref={agentsButtonRef}
              type="button"
              aria-expanded={agentsOpen}
              aria-haspopup="menu"
              aria-controls="desktop-agents-menu"
              onClick={() => setAgentsOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                agentsActive || agentsOpen
                  ? "bg-white/[0.07] text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <span>AI Agents</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  agentsOpen ? "rotate-180 text-primary" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {agentsOpen ? (
              <div
                id="desktop-agents-menu"
                ref={agentsMenuRef}
                role="menu"
                aria-label="AI Agent integrations"
                className="absolute left-1/2 top-full z-50 mt-2 w-[700px] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl border border-white/[0.12] bg-surface p-3 shadow-[0_24px_70px_-12px_rgba(0,0,0,0.95)]"
              >
                <div className="px-2 pb-2 font-mono text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                  Featured AI Agents ({FEATURED_AGENTS.length} of{" "}
                  {AGENT_INTEGRATIONS.length})
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {FEATURED_AGENTS.map((agent) => {
                    const isCurrent = pathname === `/agents/${agent.slug}`;
                    return (
                      <Link
                        key={agent.slug}
                        href={`/agents/${agent.slug}`}
                        role="menuitem"
                        aria-current={isCurrent ? "page" : undefined}
                        onClick={() => setAgentsOpen(false)}
                        className={`group min-w-0 rounded-xl border px-2.5 py-2 transition ${
                          isCurrent
                            ? "border-primary/40 bg-primary/[0.08]"
                            : "border-transparent hover:border-white/[0.08] hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="text-[12px] font-semibold leading-tight text-ink transition-colors group-hover:text-primary">
                            {agent.name}
                          </span>
                          <span className="mt-0.5 shrink-0 rounded border border-white/[0.08] bg-recessed px-1 py-0.5 font-mono text-[9px] text-ink-muted">
                            {agent.connectionMethod.toUpperCase()}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-ink-subtle">
                          {agent.badge}
                        </p>
                      </Link>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] px-2 pt-2.5 text-[11px]">
                  <div className="flex items-center gap-3">
                    <Link
                      href="/docs/mcp"
                      role="menuitem"
                      onClick={() => setAgentsOpen(false)}
                      className="inline-flex items-center gap-1 font-medium text-ink-muted transition hover:text-primary"
                    >
                      <span>Remote MCP</span>
                      <span className="font-mono text-[10px] text-ink-subtle">
                        (/docs/mcp)
                      </span>
                    </Link>
                    <Link
                      href="/docs/cli"
                      role="menuitem"
                      onClick={() => setAgentsOpen(false)}
                      className="inline-flex items-center gap-1 font-medium text-ink-muted transition hover:text-primary"
                    >
                      <span>CLI &amp; SKILL.md</span>
                      <span className="font-mono text-[10px] text-ink-subtle">
                        (/docs/cli)
                      </span>
                    </Link>
                  </div>
                  <Link
                    href="/agents"
                    role="menuitem"
                    onClick={() => setAgentsOpen(false)}
                    className="font-medium text-primary transition hover:text-primary-hover"
                  >
                    Browse all {AGENT_INTEGRATIONS.length} AI Agents →
                  </Link>
                </div>
              </div>
            ) : null}
          </div>

          {NAV_LINKS.slice(1).map((item) => {
            const active = isRouteActive(
              pathname,
              item.href,
              "matchPrefix" in item ? item.matchPrefix : undefined
            );
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-white/[0.07] text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop actions */}
        <div className="hidden shrink-0 items-center gap-2.5 md:flex">
          <a
            href="https://github.com/coduy96/parrotrank"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="ParrotRank open-source repository on GitHub"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.08] bg-surface/60 px-2.5 text-[12px] font-medium text-ink-muted transition hover:border-white/20 hover:text-ink"
          >
            <GitHubIcon className="h-3.5 w-3.5" />
            <span>GitHub</span>
          </a>
          <Link
            href="/auth"
            aria-current={isRouteActive(pathname, "/auth") ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
              isRouteActive(pathname, "/auth")
                ? "text-ink"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            Sign in
          </Link>
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-[13px] font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
          >
            Dashboard
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Mobile actions + menu toggle */}
        <div className="flex shrink-0 items-center gap-2 md:hidden">
          <Link
            href="/app"
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold tracking-tight text-primary-ink transition hover:bg-primary-hover"
          >
            Dashboard
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-surface text-ink-muted transition hover:border-white/20 hover:text-ink"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Responsive mobile drawer */}
      {mobileOpen ? (
        <div
          id="mobile-nav-drawer"
          ref={drawerRef}
          role="region"
          aria-label="Mobile navigation"
          className="max-h-[calc(100vh-3.5rem)] overflow-y-auto border-t border-white/[0.08] bg-canvas/98 px-4 pb-5 pt-3 backdrop-blur-xl md:hidden"
        >
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isRouteActive(
                pathname,
                item.href,
                "matchPrefix" in item ? item.matchPrefix : undefined
              );
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-white/[0.07] text-ink"
                      : "text-ink-muted hover:bg-white/[0.04] hover:text-ink"
                  }`}
                >
                  <span>{item.label}</span>
                  {active ? (
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      Current
                    </span>
                  ) : null}
                </Link>
              );
            })}

            <div className="mt-2 border-t border-white/[0.07] pt-3">
              <div className="flex items-center justify-between gap-2 px-3 pb-2">
                <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                  AI Agents
                </span>
                <Link
                  href="/agents"
                  onClick={() => setMobileOpen(false)}
                  className="text-[11px] font-medium text-primary hover:text-primary-hover"
                >
                  All AI Agents ({AGENT_INTEGRATIONS.length}) →
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-1.5 px-1">
                {FEATURED_AGENTS.map((agent) => {
                  const isCurrent = pathname === `/agents/${agent.slug}`;
                  return (
                    <Link
                      key={agent.slug}
                      href={`/agents/${agent.slug}`}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={`min-w-0 rounded-lg border px-2.5 py-2 transition ${
                        isCurrent
                          ? "border-primary/40 bg-primary/[0.08] text-ink"
                          : "border-white/[0.06] bg-surface/60 text-ink-muted hover:border-white/[0.14] hover:text-ink"
                      }`}
                    >
                      <div className="truncate text-xs font-medium text-ink">
                        {agent.name}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[10px] text-ink-subtle">
                        {agent.badge}
                      </div>
                    </Link>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 px-3 text-[11px] text-ink-muted">
                <Link
                  href="/docs/mcp"
                  onClick={() => setMobileOpen(false)}
                  className="hover:text-primary"
                >
                  Remote MCP (/docs/mcp)
                </Link>
                <span className="text-ink-subtle">·</span>
                <Link
                  href="/docs/cli"
                  onClick={() => setMobileOpen(false)}
                  className="hover:text-primary"
                >
                  CLI &amp; SKILL.md (/docs/cli)
                </Link>
              </div>
            </div>
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-white/[0.07] pt-4">
            <a
              href="https://github.com/coduy96/parrotrank"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-recessed px-4 py-2.5 text-sm font-medium text-ink-muted transition hover:border-white/20 hover:text-ink"
            >
              <GitHubIcon className="h-4 w-4" />
              <span>GitHub (AGPLv3)</span>
            </a>
            <Link
              href="/auth"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg border border-white/[0.1] bg-surface px-4 py-2.5 text-center text-sm font-medium text-ink transition hover:border-white/20"
            >
              Sign in
            </Link>
            <div className="mt-1 flex items-center justify-between px-1 font-mono text-[11px] text-ink-subtle">
              <span>{mode === "cloud" ? "ParrotRank Cloud" : "Self-Hosted · AGPLv3"}</span>
              <a href="/llms.txt" className="text-ink-muted hover:text-ink hover:underline">
                /llms.txt
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
