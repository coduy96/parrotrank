"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { API_URL, authClient } from "@/lib/auth-client";
import {
  buildAuthRedirectUrl,
  formatAuthErrorMessage,
  getSafeNextPath,
} from "@/lib/url-safety";
import { BrandLogo } from "@/components/brand-logo";
import { StatusBanner } from "@/components/app/status-banner";
import { GitHubIcon, GoogleIcon } from "@/components/auth/social-icons";

type SocialProviderId = "google" | "github";

interface ProvidersAvailability {
  loaded: boolean;
  mode: string;
  google: boolean;
  github: boolean;
}

export default function AuthPage() {
  const router = useRouter();
  const [nextPath, setNextPath] = useState<string>("/app");
  const [error, setError] = useState<string | null>(null);
  const [loadingProvider, setLoadingProvider] =
    useState<SocialProviderId | null>(null);
  const [redirectingSession, setRedirectingSession] = useState(false);
  const [providers, setProviders] = useState<ProvidersAvailability>({
    loaded: false,
    mode: process.env.NEXT_PUBLIC_PARROTRANK_MODE ?? "self_hosted",
    google: true,
    github: true,
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const safeNext = getSafeNextPath(params.get("next"), "/app");
    setNextPath(safeNext);

    const errCode = params.get("error");
    const errDesc = params.get("error_description");
    if (errCode || errDesc) {
      setError(formatAuthErrorMessage(errCode, errDesc));
    }

    let cancelled = false;
    const controller = new AbortController();

    async function loadAuthContext() {
      // Discover enabled OAuth providers from API without exposing secrets.
      try {
        const res = await fetch(`${API_URL}/v1/public/auth-providers`, {
          method: "GET",
          credentials: "include",
          signal: controller.signal,
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as {
            mode?: string;
            providers?: { google?: boolean; github?: boolean };
          };
          setProviders({
            loaded: true,
            mode: data.mode ?? "self_hosted",
            google: Boolean(data.providers?.google),
            github: Boolean(data.providers?.github),
          });
        }
      } catch {
        // Keep optimistic UI state if discovery call is aborted or temporarily unavailable.
      }

      // Skip auto-redirect when surfacing an explicit OAuth callback error.
      if (errCode || errDesc) return;

      try {
        const session = await authClient.getSession();
        if (!cancelled && session.data?.user) {
          setRedirectingSession(true);
          router.replace(safeNext);
        }
      } catch {
        // Ignore transient session lookup issues on unauthenticated visit.
      }
    }

    void loadAuthContext();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [router]);

  const handleSocialSignIn = useCallback(
    async (provider: SocialProviderId) => {
      setError(null);
      setLoadingProvider(provider);

      try {
        const origin = window.location.origin;
        const callbackURL = buildAuthRedirectUrl(origin, nextPath, "/app");
        const errorPath =
          nextPath !== "/app"
            ? `/auth?next=${encodeURIComponent(nextPath)}`
            : "/auth";
        const errorCallbackURL = buildAuthRedirectUrl(origin, errorPath, "/auth");

        const res = await authClient.signIn.social({
          provider,
          callbackURL,
          errorCallbackURL,
        });

        if (res?.error) {
          throw new Error(
            res.error.message ?? `Unable to continue with ${provider}.`
          );
        }

        if (!res?.data?.url) {
          setLoadingProvider(null);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Authentication could not be started.";
        setError(
          message.toLowerCase().includes("provider not found")
            ? formatAuthErrorMessage("provider_not_found")
            : message
        );
        setLoadingProvider(null);
      }
    },
    [nextPath]
  );

  const isOAuthReturn = nextPath.startsWith("/oauth/consent");
  const noProvidersConfigured =
    providers.loaded && !providers.google && !providers.github;
  const isBusy = loadingProvider !== null || redirectingSession;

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

          <h1 className="text-2xl font-bold tracking-[-0.03em] text-ivory">
            {isOAuthReturn
              ? "Authorize agent access"
              : "Sign in to ParrotRank"}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ivory-muted">
            One-click passwordless sign-in with Google or GitHub. Your workspace
            is created automatically on first login.
          </p>

          {redirectingSession ? (
            <div className="mt-6 flex items-center justify-center gap-2 rounded-xl border border-lime-core/35 bg-lime-core/10 px-4 py-4 text-xs font-medium text-lime-bright">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Already signed in — redirecting to your workspace...</span>
            </div>
          ) : null}

          {error ? (
            <StatusBanner
              variant="error"
              message={error}
              onDismiss={() => setError(null)}
              className="mt-5"
            />
          ) : null}

          {noProvidersConfigured ? (
            <StatusBanner
              variant="warning"
              message={
                providers.mode === "cloud"
                  ? "OAuth sign-in is temporarily unavailable while providers are being configured."
                  : `No OAuth providers configured yet. Add GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET or GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET to .env (callback URLs: ${API_URL}/api/auth/callback/google and ${API_URL}/api/auth/callback/github).`
              }
              className="mt-5"
            />
          ) : null}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={isBusy || (providers.loaded && !providers.google)}
              onClick={() => void handleSocialSignIn("google")}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-ivory/20 bg-ivory px-4 py-3 text-sm font-semibold tracking-tight text-teal-deep shadow-sm transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span className="flex items-center gap-3">
                {loadingProvider === "google" ? (
                  <Loader2
                    className="h-5 w-5 animate-spin text-teal-deep"
                    aria-hidden="true"
                  />
                ) : (
                  <GoogleIcon className="h-5 w-5 shrink-0" />
                )}
                <span>
                  {loadingProvider === "google"
                    ? "Connecting to Google..."
                    : "Continue with Google"}
                </span>
              </span>
              {providers.loaded && !providers.google ? (
                <span className="rounded-full bg-teal-deep/10 px-2 py-0.5 font-mono text-[10px] font-medium text-teal-deep/75">
                  Not configured
                </span>
              ) : (
                <ArrowRight
                  className="h-4 w-4 text-teal-deep/70"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              disabled={isBusy || (providers.loaded && !providers.github)}
              onClick={() => void handleSocialSignIn("github")}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-teal-border bg-teal-deep px-4 py-3 text-sm font-semibold tracking-tight text-ivory transition hover:border-lime-core/55 hover:bg-teal-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span className="flex items-center gap-3">
                {loadingProvider === "github" ? (
                  <Loader2
                    className="h-5 w-5 animate-spin text-lime-bright"
                    aria-hidden="true"
                  />
                ) : (
                  <GitHubIcon className="h-5 w-5 shrink-0 text-ivory" />
                )}
                <span>
                  {loadingProvider === "github"
                    ? "Connecting to GitHub..."
                    : "Continue with GitHub"}
                </span>
              </span>
              {providers.loaded && !providers.github ? (
                <span className="rounded-full border border-teal-border bg-teal-surface px-2 py-0.5 font-mono text-[10px] font-medium text-ivory-subtle">
                  Not configured
                </span>
              ) : (
                <ArrowRight
                  className="h-4 w-4 text-ivory-subtle"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>

          <p className="mt-5 text-center text-xs leading-relaxed text-ivory-subtle">
            Signing in with Google and GitHub using the same verified email
            automatically links to the same workspace.
          </p>

          <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-teal-border/70 pt-4 font-mono text-[11px] text-ivory-subtle">
            <Lock className="h-3 w-3 text-lime-core" aria-hidden="true" />
            <span>Passwordless OAuth · Encrypted sessions · AGPLv3</span>
          </div>
        </div>
      </div>
    </main>
  );
}
