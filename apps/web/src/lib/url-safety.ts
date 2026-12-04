/**
 * Client-side and server-side URL / redirect / JSON-LD safety helpers for apps/web.
 */

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

/**
 * Strictly validates an OAuth 2.1 redirect_uri:
 * - Allows ONLY `https:` URLs with a non-empty hostname and no embedded credentials, OR
 * - Loopback `http://127.0.0.1`, `http://localhost`, `http://[::1]` (with optional port/path).
 * Rejects `javascript:`, `data:`, `vbscript:`, `file:`, non-loopback `http:`, control chars, etc.
 */
export function isAllowedRedirectUri(raw: string): boolean {
  if (typeof raw !== "string") return false;
  if (raw.length === 0 || raw.length > 2048) return false;
  if (raw !== raw.trim()) return false;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return false;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }

  if (parsed.username || parsed.password) return false;

  if (parsed.protocol === "https:") {
    return parsed.hostname.length > 0;
  }

  if (parsed.protocol === "http:") {
    return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  }

  return false;
}

/**
 * Validates a post-login `?next=` redirect target so it is strictly a same-origin
 * relative path starting with `/` (rejecting `//evil.com`, `/\evil.com`, schemes, etc.).
 */
export function getSafeNextPath(
  nextTarget: string | null | undefined,
  fallback = "/app"
): string {
  if (!nextTarget || typeof nextTarget !== "string") return fallback;
  if (/[\u0000-\u001f\u007f]/.test(nextTarget)) return fallback;
  if (!nextTarget.startsWith("/")) return fallback;
  if (nextTarget.startsWith("//") || nextTarget.startsWith("/\\")) return fallback;

  const pathPart = nextTarget.split(/[?#]/, 1)[0] ?? "";
  if (pathPart.includes("\\")) return fallback;

  try {
    const resolved = new URL(nextTarget, "https://parrotrank.invalid");
    if (resolved.origin !== "https://parrotrank.invalid") return fallback;
    if (!resolved.pathname.startsWith("/")) return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Strictly validates that an external link uses `http:` or `https:` (blocks `javascript:`, `data:`, etc.).
 */
export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== "string") return false;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

/**
 * Safely serializes JSON-LD for `<script type="application/ld+json">` tags,
 * escaping `<`, `>`, and `&` to prevent `</script>` breakout.
 */
export function escapeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

const PLAN_LABELS: Record<string, string> = {
  free: "Free",
  starter: "Starter",
  growth: "Growth",
  agency: "Agency",
  self_hosted: "Self-Hosted",
};

export function formatPlanLabel(planTier: string | null | undefined): string {
  if (!planTier) return "Self-Hosted";
  return PLAN_LABELS[planTier] ?? planTier;
}

export function isFreeCloudWorkspace(
  mode: string,
  billing?: { planTier?: string | null; status?: string | null } | null
): boolean {
  if (mode !== "cloud") return false;
  const tier = billing?.planTier ?? "free";
  const status = billing?.status ?? "free";
  return tier === "free" || status === "free";
}

export function isInactiveCloudSubscription(
  mode: string,
  billing?: { planTier?: string | null; status?: string | null } | null
): boolean {
  if (mode !== "cloud") return false;
  const status = billing?.status ?? "free";
  return (
    status !== "active" &&
    status !== "trialing" &&
    !isFreeCloudWorkspace(mode, billing)
  );
}
