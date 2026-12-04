"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { getSafeNextPath } from "@/lib/url-safety";
import { BrandLogo } from "@/components/brand-logo";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "signup") {
        const res = await authClient.signUp.email({
          email,
          password,
          name: name || email.split("@")[0] || "Builder",
        });
        if (res.error) throw new Error(res.error.message ?? "Sign up failed");
      } else {
        const res = await authClient.signIn.email({
          email,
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
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-teal-canvas bg-teal-radial px-4">
      <div className="w-full max-w-md rounded-2xl border border-teal-border bg-teal-surface/90 p-8 shadow-2xl">
        <Link href="/" className="mb-6 inline-block">
          <BrandLogo size="md" />
        </Link>

        <h1 className="text-2xl font-bold tracking-[-0.03em] text-ivory">
          {mode === "signup" ? "Create your workspace" : "Welcome back"}
        </h1>
        <p className="mt-1 text-sm text-ivory-muted">
          {mode === "signup"
            ? "Start monitoring AI search visibility and off-site citations."
            : "Sign in to manage projects, prompts, and agent keys."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === "signup" ? (
            <div>
              <label className="block text-xs font-medium text-ivory-muted">
                Full name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ada Lovelace"
                className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
              />
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-ivory-muted">
              Work email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="founder@company.com"
              className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ivory-muted">
              Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="mt-1.5 w-full rounded-lg border border-teal-border bg-teal-deep px-3.5 py-2.5 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
            />
          </div>

          {error ? (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="bg-lime-gradient w-full rounded-lg py-2.5 text-sm font-bold tracking-tight text-teal-deep transition hover:brightness-110 disabled:opacity-50"
          >
            {loading
              ? "Please wait..."
              : mode === "signup"
              ? "Create Workspace"
              : "Sign In"}
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-ivory-muted">
          {mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => setMode("signin")}
                className="font-semibold text-lime-bright hover:underline"
              >
                Sign in
              </button>
            </>
          ) : (
            <>
              New to ParrotRank?{" "}
              <button
                type="button"
                onClick={() => setMode("signup")}
                className="font-semibold text-lime-bright hover:underline"
              >
                Create workspace
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
