import net from "node:net";
import type { Context, MiddlewareHandler } from "hono";

export interface RateLimitOptions {
  keyPrefix: string;
  max: number;
  windowMs: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const MAX_BUCKETS = 10_000;
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function extractValidIp(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const candidate = raw.trim();
  if (!candidate) return null;

  // Handle bracketed IPv6 (e.g. "[2001:db8::1]" or "[2001:db8::1]:443")
  if (candidate.startsWith("[")) {
    const closeIdx = candidate.indexOf("]");
    if (closeIdx > 1) {
      const inner = candidate.slice(1, closeIdx);
      if (net.isIP(inner) === 6) return inner;
    }
    return null;
  }

  if (net.isIP(candidate) !== 0) {
    return candidate;
  }

  // Handle IPv4:port (e.g. "203.0.113.10:54321")
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d{1,5}$/.test(candidate)) {
    const host = candidate.slice(0, candidate.lastIndexOf(":"));
    if (net.isIP(host) === 4) return host;
  }

  return null;
}

export function getClientIp(c: Context): string {
  // Only trust CF-Connecting-IP when explicitly deployed behind Cloudflare proxy
  if (process.env.TRUST_CLOUDFLARE === "1") {
    const cfIp = extractValidIp(c.req.header("cf-connecting-ip"));
    if (cfIp) return cfIp;
  }

  // Caddy overwrites X-Real-IP with {remote_host}
  const realIp = extractValidIp(c.req.header("x-real-ip"));
  if (realIp) return realIp;

  // Use the rightmost valid IP in X-Forwarded-For (appended by the trusted reverse proxy)
  const forwardedHeader = c.req.header("x-forwarded-for");
  if (forwardedHeader) {
    const parts = forwardedHeader.split(",");
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const ip = extractValidIp(parts[i]);
      if (ip) return ip;
    }
  }

  return "127.0.0.1";
}

export function createRateLimiter(options: RateLimitOptions): MiddlewareHandler {
  const buckets = new Map<string, Bucket>();

  return async (c, next) => {
    const now = Date.now();
    const key = `${options.keyPrefix}:${getClientIp(c)}`;

    // Opportunistic cleanup to guarantee bounded memory
    if (buckets.size >= MAX_BUCKETS) {
      for (const [k, b] of buckets.entries()) {
        if (b.resetAt <= now) {
          buckets.delete(k);
        }
      }
      if (buckets.size >= MAX_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey) buckets.delete(oldestKey);
      }
    }

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, options.max - bucket.count);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    c.header("X-RateLimit-Limit", String(options.max));
    c.header("X-RateLimit-Remaining", String(remaining));
    c.header("X-RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > options.max) {
      c.header("Retry-After", String(resetSeconds));
      return c.json(
        {
          error: "Too many requests",
          retryAfterSeconds: resetSeconds,
        },
        429
      );
    }

    await next();
  };
}

export function securityHeaders(): MiddlewareHandler {
  return async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
    c.header("Referrer-Policy", "strict-origin-when-cross-origin");
    c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (process.env.NODE_ENV === "production") {
      c.header(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains"
      );
    }
  };
}

function normalizeOrigin(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Protects cookie-authenticated state-changing requests (POST/PUT/PATCH/DELETE)
 * against CSRF by verifying Sec-Fetch-Site and matching Origin/Referer against allowed origins.
 * Requests authenticated via Authorization: Bearer or without cookies pass through.
 */
export function createCsrfOriginGuard(
  getAllowedOrigins: () => string[]
): MiddlewareHandler {
  return async (c, next) => {
    if (!STATE_CHANGING_METHODS.has(c.req.method.toUpperCase())) {
      await next();
      return;
    }

    // Bearer-authenticated requests never fall back to session cookies
    const authHeader = c.req.header("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      await next();
      return;
    }

    // Only enforce CSRF checks when session cookies are sent
    const cookieHeader = c.req.header("cookie")?.trim();
    if (!cookieHeader) {
      await next();
      return;
    }

    const secFetchSite = c.req.header("sec-fetch-site")?.trim().toLowerCase();
    if (secFetchSite === "cross-site") {
      return c.json({ error: "Cross-site request blocked" }, 403);
    }

    const originHeader = c.req.header("origin")?.trim();
    const refererHeader = c.req.header("referer")?.trim();
    let requestOrigin: string | null = null;

    if (originHeader) {
      if (originHeader.toLowerCase() === "null") {
        return c.json({ error: "Cross-origin request blocked" }, 403);
      }
      requestOrigin = normalizeOrigin(originHeader);
      if (!requestOrigin) {
        return c.json({ error: "Invalid Origin header" }, 403);
      }
    } else if (refererHeader) {
      requestOrigin = normalizeOrigin(refererHeader);
      if (!requestOrigin) {
        return c.json({ error: "Invalid Referer header" }, 403);
      }
    } else {
      return c.json(
        { error: "Missing Origin header on cookie-authenticated request" },
        403
      );
    }

    const allowedOrigins = new Set(
      getAllowedOrigins()
        .map((o) => normalizeOrigin(o))
        .filter((o): o is string => Boolean(o))
    );

    if (!allowedOrigins.has(requestOrigin)) {
      return c.json({ error: "Cross-origin request blocked" }, 403);
    }

    await next();
  };
}
