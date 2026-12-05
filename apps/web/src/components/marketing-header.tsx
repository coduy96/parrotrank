"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { getParrotRankMode } from "@parrotrank/core/config";
import { BrandLogo } from "./brand-logo";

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
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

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
          className="border-t border-white/[0.08] bg-canvas/98 px-4 pb-5 pt-3 backdrop-blur-xl md:hidden"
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
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-white/[0.07] pt-4">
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
