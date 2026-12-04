import { isPublicHostname } from "./safe-fetch.js";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

const ALLOWED_REPO_EXTENSIONS = [
  ".md",
  ".mdx",
  ".txt",
  ".json",
  ".jsonld",
] as const;

/**
 * Validates an OAuth 2.1 redirect_uri.
 * Allows ONLY:
 * - https:// URLs with a valid public hostname (or exact loopback host)
 * - http:// URLs ONLY for exact loopback hosts: 127.0.0.1, localhost, [::1]
 * Strictly rejects javascript:, data:, vbscript:, file:, non-loopback http:, credentials, and fragments.
 */
export function isAllowedOAuthRedirectUri(uri: string): boolean {
  if (typeof uri !== "string") return false;
  if (!uri || uri.length > 2048) return false;
  if (uri !== uri.trim()) return false;
  if (/[\u0000-\u001f\u007f\s]/.test(uri)) return false;

  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    return false;
  }

  // RFC 6749 forbids credentials and fragments in redirect URIs
  if (parsed.username || parsed.password || parsed.hash) {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) return false;

  if (parsed.protocol === "http:") {
    return LOOPBACK_HOSTS.has(host);
  }

  if (parsed.protocol === "https:") {
    return isPublicHostname(host) || LOOPBACK_HOSTS.has(host);
  }

  return false;
}

/**
 * Validates that a URL is strictly http: or https: with a non-empty hostname.
 * Suitable for citation links and external hrefs.
 */
export function isSafeHttpUrl(uri: string): boolean {
  if (typeof uri !== "string") return false;
  const trimmed = uri.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false;
  }

  return Boolean(parsed.hostname);
}

/**
 * Validates a repo-relative file path for content/AEO pull requests.
 * Forbids leading '/', '..', '\\', '?', '#', '%', null/control bytes, and hidden/dot files or dirs
 * (such as .github/, .git/, .env). Allows only .md, .mdx, .txt, .json, .jsonld extensions up to 200 chars.
 */
export function isSafeRepoFilePath(filePath: string): boolean {
  if (typeof filePath !== "string") return false;
  if (!filePath || filePath.length > 200) return false;
  if (filePath !== filePath.trim()) return false;
  if (/[\u0000-\u001f\u007f\\?#%]/.test(filePath)) return false;
  if (filePath.startsWith("/") || filePath.endsWith("/")) return false;
  if (filePath.includes("//") || filePath.includes("..")) return false;

  const segments = filePath.split("/");
  if (segments.length === 0) return false;

  for (const segment of segments) {
    if (!segment || segment === "." || segment === "..") return false;
    // Block all dotfiles and hidden directories (.git, .github, .env, etc.)
    if (segment.startsWith(".")) return false;
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(segment)) return false;
  }

  const fileName = segments[segments.length - 1]!.toLowerCase();
  return ALLOWED_REPO_EXTENSIONS.some((ext) => fileName.endsWith(ext));
}

/**
 * Safely serializes a value for embedding inside <script type="application/ld+json">.
 * Escapes '<', '>', '&', U+2028, and U+2029 to prevent </script> breakout and HTML injection.
 */
export function escapeJsonLd(value: unknown, space?: number): string {
  const raw = JSON.stringify(value, null, space) ?? "null";
  return raw
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Sanitizes upstream API / provider error text before logging, storing in DB, or returning to tenants.
 * Strips API keys, bearer/basic auth tokens, raw HTML error pages, and control characters,
 * and caps output to 200 safe characters.
 */
export function sanitizeUpstreamError(
  err: unknown,
  fallback = "Upstream provider request failed."
): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "";

  if (!raw.trim()) return fallback;

  // Reject raw HTML error pages (Cloudflare/nginx/proxy pages)
  if (/^\s*(?:<!doctype\s+html|<html\b|<head\b|<body\b)/i.test(raw)) {
    return fallback;
  }

  let cleaned = raw
    // Strip Authorization / API key headers or inline tokens
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{6,}/gi, "Bearer [redacted]")
    .replace(/\bBasic\s+[A-Za-z0-9+/=]{6,}/gi, "Basic [redacted]")
    .replace(
      /\b(?:sk-(?:proj-|ant-|live-|test-)?|pplx-|ghp_|ghs_|gho_|github_pat_|polar_[a-z]+_|pr_live_)[A-Za-z0-9._-]{6,}/g,
      "[redacted-key]"
    )
    .replace(
      /\b(?:x-api-key|authorization|api[_-]?key|access[_-]?token|client[_-]?secret|webhook[_-]?secret|password)\s*[:=]\s*["']?[^\s"',;})]+["']?/gi,
      "[redacted]"
    )
    // Strip any embedded HTML tags
    .replace(/<[^>]{1,200}>/g, " ")
    // Collapse whitespace & control characters
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return fallback;
  if (cleaned.length > 200) {
    cleaned = `${cleaned.slice(0, 197)}...`;
  }
  return cleaned;
}
