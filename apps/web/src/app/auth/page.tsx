"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { getSafeNextPath } from "@/lib/url-safety";
import { BrandLogo } from "@/components/brand-logo";
import { StatusBanner } from "@/components/app/status-banner";

type AuthMode = "signup" | "signin";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [nextPath, setNextPath] = useState<string>("/app");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const safeNext = getSafeNextPath(params.get("next"), "/app");
    setNextPath(safeNext);
    const requestedMode = params.get("mode");
    if (requestedMode === "signin" || requestedMode === "signup") {
      setMode(requestedMode);
    } else if (safeNext.startsWith("/oauth/consent")) {
      setMode("signin");
    }
  }, []);

  const switchMode = useCallback((nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
  }, []);

  const handleTabKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const nextMode: AuthMode = mode === "signup" ? "signin" : "signup";
        switchMode(nextMode);
        document.getElementById(`auth-tab-${nextMode}`)?.focus();
      }
    },
    [mode, switchMode]
  );

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);

      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        setError("Please enter your work email.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }

      setLoading(true);
      try {
        if (mode === "signup") {
          const res = await authClient.signUp.email({
            email: trimmedEmail,
            password,
            name: name.trim() || trimmedEmail.split("@")[0] || "Builder",
          });
          if (res.error) throw new Error(res.error.message ?? "Sign up failed");
        } else {
          const res = await authClient.signIn.email({
            email: trimmedEmail,
            password,
          });
          if (res.error) throw new Error(res.error.message ?? "Sign in failed");
        }
        const nextTarget =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("next")
            : null;
        router.push(getSafeNextPath(nextTarget, "/app"));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Authentication failed");
      } finally {
        setLoading(false);
      }
    },
    [email, mode, name, password, router]
  );

  const isOAuthReturn = nextPath.startsWith("/oauth/consent");
  const passwordMeetsLength = password.length >= 8;

  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-teal-canvas bg-teal-radial px-4 py-8 text-ivory"
    >
      <div className="w-full max-w-md">
        <div className="mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ivory-muted transition hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to ParrotRank
          </Link>
        </div>

        <div className="rounded-2xl border border-teal-border bg-teal-surface/90 p-6 shadow-2xl sm:p-8">
          <Link
            href="/"
            className="mb-6 inline-block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
          >
            <BrandLogo size="md" />
          </Link>

          {isOAuthReturn ? (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-lime-core/35 bg-lime-core/10 px-3.5 py-2.5 text-xs text-lime-bright">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Sign in to continue to{" "}
                <strong className="font-semibold">
                  OAuth 2.1 agent authorization
                </strong>
                .
              </span>
            </div>
          ) : null}

          {/* Mode Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-6 grid grid-cols-2 rounded-xl border border-teal-border bg-teal-deep p-1"
          >
            {(
              [
                { id: "signup", label: "Create Account" },
                { id: "signin", label: "Sign In" },
              ] as const
            ).map((tab) => {
              const selected = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`auth-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="auth-form-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => switchMode(tab.id)}
                  onKeyDown={handleTabKeyDown}
                  className={`rounded-lg py-2 text-xs font-semibold tracking-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 ${
                    selected
                      ? "bg-teal-surface text-ivory ring-1 ring-teal-border"
                      : "text-ivory-muted hover:text-ivory"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            id="auth-form-panel"
            role="tabpanel"
            aria-labelledby={`auth-tab-${mode}`}
          >
            <h1 className="text-2xl font-bold tracking-[-0.03em] text-ivory">
              {mode === "signup" ? "Create your workspace" : "Welcome back"}
            </h1>
            <p className="mt-1 text-sm text-ivory-muted">
              {mode === "signup"
                ? "Start monitoring AI search visibility and off-site citations."
                : "Sign in to manage projects, prompts, and agent keys."}
            </p>

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              {mode === "signup" ? (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-ivory-muted"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ada Lovelace"
                    className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
                  />
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-ivory-muted"
                >
                  Work email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="founder@company.com"
                  className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-ivory-muted"
                  >
                    Password
                  </label>
                  {mode === "signup" && password.length > 0 ? (
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] ${
                        passwordMeetsLength
                          ? "text-lime-bright"
                          : "text-beak-amber"
                      }`}
                    >
                      {passwordMeetsLength ? (
                        <CheckCircle2
                          className="h-3 w-3"
                          aria-hidden="true"
                        />
                      ) : null}
                      {passwordMeetsLength
                        ? "8+ characters"
                        : `${8 - password.length} more needed`}
                    </span>
                  ) : null}
                </div>
                <div className="relative mt-1.5">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete={
                      mode === "signup" ? "new-password" : "current-password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full rounded-lg border border-teal-border bg-teal-deep py-2.5 pl-3.5 pr-10 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ivory-subtle transition hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {error ? (
                <StatusBanner
                  variant="error"
                  message={error}
                  onDismiss={() => setError(null)}
                />
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="bg-lime-gradient inline-flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold tracking-tight text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
              >
                {loading ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
                {loading
                  ? mode === "signup"
                    ? "Creating workspace..."
                    : "Signing in..."
                  : mode === "signup"
                  ? "Create Workspace"
                  : "Sign In"}
              </button>
            </form>
          </div>

          <div className="mt-6 text-center text-xs text-ivory-muted">
            {mode === "signup" ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="font-semibold text-lime-bright hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                New to ParrotRank?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className="font-semibold text-lime-bright hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                >
                  Create workspace
                </button>
              </>
            )}
          </div>

          <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-teal-border/70 pt-4 font-mono text-[11px] text-ivory-subtle">
            <Lock className="h-3 w-3 text-lime-core" aria-hidden="true" />
            <span>Encrypted sessions · AGPLv3 open-source</span>
          </div>
        </div>
      </div>
    </main>
  );
}
