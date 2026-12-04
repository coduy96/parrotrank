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
  { href: "/pricing", label: "Pricing" },
] as const;

function isRouteActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MarketingHeader() {
  const mode = getParrotRankMode(process.env.NEXT_PUBLIC_PARROTRANK_MODE);
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  // Close mobile menu whenever the active route changes
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Escape-to-close and return focus to toggle button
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
    <header className="sticky top-0 z-40 border-b border-teal-border/80 bg-teal-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex min-w-0 shrink-0 items-center gap-3">
          <Link
            href="/"
            aria-label="ParrotRank home"
            className="rounded-md transition-opacity hover:opacity-95"
          >
            <BrandLogo size="sm" />
          </Link>
          <span className="hidden rounded-full border border-teal-border bg-teal-surface/90 px-2.5 py-0.5 font-mono text-[11px] text-ivory-muted lg:inline-block">
            {mode === "cloud" ? "cloud" : "self-hosted · AGPLv3"}
          </span>
        </div>

        {/* Desktop primary navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.map((item) => {
            const active = isRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-teal-surface text-lime-bright ring-1 ring-lime-core/30"
                    : "text-ivory-muted hover:bg-teal-surface/60 hover:text-ivory"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop actions */}
        <div className="hidden shrink-0 items-center gap-3 md:flex">
          <Link
            href="/auth"
            aria-current={isRouteActive(pathname, "/auth") ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              isRouteActive(pathname, "/auth")
                ? "text-lime-bright"
                : "text-ivory-muted hover:text-ivory"
            }`}
          >
            Sign in
          </Link>
          <Link
            href="/app"
            className="bg-lime-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold tracking-tight text-teal-deep shadow-[0_0_20px_rgba(134,239,36,0.18)] transition hover:brightness-110"
          >
            Dashboard
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Mobile actions + menu toggle (wrapper handles md:hidden to avoid Tailwind v4 hidden + inline-flex collision) */}
        <div className="flex shrink-0 items-center gap-2 md:hidden">
          <Link
            href="/app"
            className="bg-lime-gradient inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold tracking-tight text-teal-deep transition hover:brightness-110"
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
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-teal-border bg-teal-surface text-ivory transition hover:border-lime-core/50 hover:text-lime-bright"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Responsive mobile drawer popover */}
      {mobileOpen ? (
        <div
          id="mobile-nav-drawer"
          ref={drawerRef}
          role="region"
          aria-label="Mobile navigation"
          className="border-t border-teal-border/80 bg-teal-deep/95 px-4 pb-5 pt-3 shadow-2xl backdrop-blur-md md:hidden"
        >
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? "border border-lime-core/35 bg-lime-core/10 text-lime-bright"
                      : "text-ivory hover:bg-teal-surface/70"
                  }`}
                >
                  <span>{item.label}</span>
                  {active ? (
                    <span className="font-mono text-[10px] uppercase tracking-wider text-lime-core">
                      Current
                    </span>
                  ) : null}
                </Link>
              );
            })}

            <Link
              href="/vs/profound"
              aria-current={isRouteActive(pathname, "/vs") ? "page" : undefined}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isRouteActive(pathname, "/vs")
                  ? "border border-lime-core/35 bg-lime-core/10 text-lime-bright"
                  : "text-ivory-muted hover:bg-teal-surface/70 hover:text-ivory"
              }`}
            >
              <span>Compare Alternatives</span>
            </Link>
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-teal-border/70 pt-4">
            <Link
              href="/auth"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg border border-teal-border bg-teal-surface px-4 py-2.5 text-center text-sm font-semibold text-ivory transition hover:border-lime-core/50"
            >
              Sign in
            </Link>
            <div className="mt-1 flex items-center justify-between px-1 font-mono text-[11px] text-ivory-subtle">
              <span>Mode: {mode === "cloud" ? "ParrotRank Cloud" : "Self-Hosted · AGPLv3"}</span>
              <a href="/llms.txt" className="text-lime-bright hover:underline">
                /llms.txt
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
