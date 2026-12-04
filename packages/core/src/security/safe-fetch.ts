import dns from "node:dns/promises";
import https from "node:https";
import net, { type LookupFunction } from "node:net";
import { Readable } from "node:stream";

export const DEFAULT_SAFE_FETCH_TIMEOUT_MS = 10_000;
export const MAX_SAFE_FETCH_TIMEOUT_MS = 30_000;
export const DEFAULT_SAFE_FETCH_MAX_BYTES = 256 * 1024;
export const MAX_SAFE_FETCH_MAX_BYTES = 512 * 1024;
export const DEFAULT_SAFE_FETCH_MAX_REDIRECTS = 3;
export const MAX_SAFE_FETCH_REDIRECTS = 5;
export const MAX_CONCURRENT_SAFE_FETCHES = 16;

const RESERVED_EXACT_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
]);

const RESERVED_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".localdomain",
  ".arpa",
];

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export type SafeFetchErrorCode =
  | "INVALID_URL"
  | "PRIVATE_HOST"
  | "PRIVATE_IP"
  | "DNS_ERROR"
  | "TOO_MANY_REDIRECTS"
  | "REDIRECT_BLOCKED"
  | "MAX_BYTES_EXCEEDED"
  | "TIMEOUT"
  | "NETWORK_ERROR";

export class SafeFetchError extends Error {
  readonly code: SafeFetchErrorCode;

  constructor(code: SafeFetchErrorCode, message: string) {
    super(message);
    this.name = "SafeFetchError";
    this.code = code;
  }
}

export interface ResolvedAddress {
  address: string;
  family: number;
}

export interface SafeFetchTransportRequest {
  url: URL;
  pinnedAddress: string;
  pinnedFamily: number;
  method: "GET" | "HEAD";
  headers: Record<string, string>;
  timeoutMs: number;
}

export interface SafeFetchTransportResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: ReadableStream<Uint8Array> | null;
  destroy: () => void;
}

export type SafeFetchTransport = (
  req: SafeFetchTransportRequest
) => Promise<SafeFetchTransportResponse>;

export interface SafePublicFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
  method?: "GET" | "HEAD";
  rejectOnExceedMaxBytes?: boolean;
  resolveHost?: (hostname: string) => Promise<ResolvedAddress[]>;
  transport?: SafeFetchTransport;
}

export interface SafePublicFetchResult {
  ok: boolean;
  status: number;
  url: string;
  finalUrl: string;
  headers: Record<string, string>;
  body: string;
  bytesRead: number;
  truncated: boolean;
  redirectsFollowed: number;
}

/**
 * Strict RFC 1123 public hostname check.
 * Rejects raw IPv4/IPv6 addresses, ports, credentials, paths, whitespace,
 * single-label hosts, and reserved/internal hostnames (localhost, *.local, *.internal, *.localhost, *.arpa).
 */
export function isPublicHostname(rawHost: string): boolean {
  if (typeof rawHost !== "string") return false;
  const host = rawHost.trim().toLowerCase();
  if (!host || host.length > 253) return false;
  if (host.endsWith(".") || host.startsWith(".")) return false;
  if (/[\s@:/\\?#[\]\u0000-\u001f\u007f]/.test(host)) return false;

  // Reject any literal IP (IPv4 or IPv6)
  if (net.isIP(host) !== 0) return false;

  if (RESERVED_EXACT_HOSTS.has(host)) return false;
  for (const suffix of RESERVED_SUFFIXES) {
    if (host.endsWith(suffix)) return false;
  }

  const labels = host.split(".");
  if (labels.length < 2) return false;

  const labelPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  for (const label of labels) {
    if (!label || label.length > 63 || !labelPattern.test(label)) {
      return false;
    }
  }

  // TLD must be alphabetic (2..63 chars) or valid punycode (xn--...)
  // This also rejects all-numeric / octal / hex IPv4 encodings.
  const tld = labels[labels.length - 1]!;
  if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59}[a-z0-9])$/.test(tld)) {
    return false;
  }

  return true;
}

function isPrivateIpv4Octets(a: number, b: number, c: number, d: number): boolean {
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    !Number.isInteger(c) ||
    !Number.isInteger(d) ||
    a < 0 ||
    a > 255 ||
    b < 0 ||
    b > 255 ||
    c < 0 ||
    c > 255 ||
    d < 0 ||
    d > 255
  ) {
    return true;
  }

  // 0.0.0.0/8 ("this network")
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC 1918 private)
  if (a === 10) return true;
  // 100.64.0.0/10 (RFC 6598 CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC 1918 private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 0) return true;
  // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0 && c === 2) return true;
  // 192.88.99.0/24 (6to4 relay anycast)
  if (a === 192 && b === 88 && c === 99) return true;
  // 192.168.0.0/16 (RFC 1918 private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && b === 51 && c === 100) return true;
  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && c === 113) return true;
  // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved + 255.255.255.255 broadcast)
  if (a >= 224) return true;

  return false;
}

function parseIpv6Groups(raw: string): number[] | null {
  const lower = raw.toLowerCase();
  const doubleColonParts = lower.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(":");
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]!;
      if (token.includes(".")) {
        // Embedded IPv4 must be the final token
        if (i !== tokens.length - 1 || !net.isIPv4(token)) return null;
        const octets = token.split(".").map((n) => Number.parseInt(n, 10));
        if (octets.length !== 4 || octets.some((o) => Number.isNaN(o))) {
          return null;
        }
        out.push(((octets[0]! << 8) | octets[1]!) >>> 0);
        out.push(((octets[2]! << 8) | octets[3]!) >>> 0);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        out.push(Number.parseInt(token, 16));
      }
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const groups = parseSide(doubleColonParts[0]!);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = parseSide(doubleColonParts[0]!);
  const right = parseSide(doubleColonParts[1]!);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

/**
 * Returns true if the given IPv4 or IPv6 address belongs to any private, loopback,
 * link-local, CGNAT, ULA, multicast, documentation, reserved, or IPv4-mapped range.
 * Invalid / unparseable IP strings fail closed (returns true).
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  if (typeof rawIp !== "string") return true;
  let ip = rawIp.trim();
  if (!ip) return true;

  // Strip optional brackets [::1]
  if (ip.startsWith("[") && ip.endsWith("]")) {
    ip = ip.slice(1, -1);
  }

  // Scoped IPv6 zone IDs (e.g., fe80::1%eth0) are always link-local/non-public
  if (ip.includes("%")) return true;

  const ipVersion = net.isIP(ip);
  if (ipVersion === 0) return true;

  if (ipVersion === 4) {
    const parts = ip.split(".").map((p) => Number.parseInt(p, 10));
    if (parts.length !== 4) return true;
    return isPrivateIpv4Octets(parts[0]!, parts[1]!, parts[2]!, parts[3]!);
  }

  // IPv6
  const g = parseIpv6Groups(ip);
  if (!g || g.length !== 8) return true;

  const [g0, g1, g2, g3, g4, g5, g6, g7] = g as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];

  // :: (unspecified) and ::1 (loopback) and ::/96 (deprecated IPv4-compatible)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6 — reject all ::ffff:*)
  if (
    g0 === 0 &&
    g1 === 0 &&
    g2 === 0 &&
    g3 === 0 &&
    g4 === 0 &&
    g5 === 0xffff
  ) {
    return true;
  }

  // ::ffff:0:0:0/96 (IPv4-translated)
  if (
    g0 === 0 &&
    g1 === 0 &&
    g2 === 0 &&
    g3 === 0 &&
    g4 === 0xffff &&
    g5 === 0
  ) {
    return true;
  }

  // 64:ff9b::/96 and 64:ff9b:1::/48 (NAT64 — may bridge to private IPv4)
  if (g0 === 0x0064 && g1 === 0xff9b) return true;

  // 100::/64 (discard-only)
  if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return true;

  // 2001::/32 (Teredo) and 2001:db8::/32 (documentation) and 2001:10::/28 (ORCHID)
  if (g0 === 0x2001 && (g1 === 0x0000 || g1 === 0x0db8)) return true;
  if (g0 === 0x2001 && (g1 & 0xfff0) === 0x0010) return true;
  if (g0 === 0x2001 && (g1 & 0xfff0) === 0x0020) return true;

  // 2002::/16 (6to4) — check embedded IPv4
  if (g0 === 0x2002) {
    const a = (g1 >>> 8) & 0xff;
    const b = g1 & 0xff;
    const c = (g2 >>> 8) & 0xff;
    const d = g2 & 0xff;
    if (isPrivateIpv4Octets(a, b, c, d)) return true;
  }

  // fc00::/7 (Unique Local Address ULA)
  if ((g0 & 0xfe00) === 0xfc00) return true;

  // fe80::/10 (Link-local) and fec0::/10 (Deprecated site-local)
  if ((g0 & 0xffc0) === 0xfe80 || (g0 & 0xffc0) === 0xfec0) return true;

  // ff00::/8 (Multicast)
  if ((g0 & 0xff00) === 0xff00) return true;

  // Also ensure g6/g7 aren't unused vars
  void g6;
  void g7;
  return false;
}

class AsyncSemaphore {
  private active = 0;
  private readonly queue: Array<() => void> = [];

  constructor(private readonly maxConcurrent: number) {}

  async acquire(timeoutMs: number): Promise<void> {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return;
    }

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        const idx = this.queue.indexOf(onGrant);
        if (idx !== -1) this.queue.splice(idx, 1);
        reject(
          new SafeFetchError(
            "TIMEOUT",
            "Timed out waiting for outbound fetch concurrency slot."
          )
        );
      }, Math.max(100, timeoutMs));

      const onGrant = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.active += 1;
        resolve();
      };

      this.queue.push(onGrant);
    });
  }

  release(): void {
    if (this.active > 0) this.active -= 1;
    const next = this.queue.shift();
    if (next) next();
  }
}

const outboundSemaphore = new AsyncSemaphore(MAX_CONCURRENT_SAFE_FETCHES);

function parseAndValidatePublicHttpsUrl(
  rawInput: string,
  isRedirectHop: boolean
): URL {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048 || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new SafeFetchError(
      isRedirectHop ? "REDIRECT_BLOCKED" : "INVALID_URL",
      "Target URL is empty or malformed."
    );
  }

  let candidate = trimmed;
  if (!isRedirectHop && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    // Reject scheme-relative //host or bare paths with credentials/ports
    if (candidate.startsWith("//")) {
      throw new SafeFetchError("INVALID_URL", "Protocol-relative URLs are not allowed.");
    }
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new SafeFetchError(
      isRedirectHop ? "REDIRECT_BLOCKED" : "INVALID_URL",
      "Invalid target URL."
    );
  }

  if (parsed.protocol !== "https:") {
    throw new SafeFetchError(
      isRedirectHop ? "REDIRECT_BLOCKED" : "INVALID_URL",
      "Only HTTPS URLs are permitted."
    );
  }

  if (parsed.username || parsed.password) {
    throw new SafeFetchError(
      isRedirectHop ? "REDIRECT_BLOCKED" : "INVALID_URL",
      "URL credentials are not permitted."
    );
  }

  // Reject any explicit non-default port (WHATWG URL clears :443 for https:)
  if (parsed.port !== "") {
    throw new SafeFetchError(
      isRedirectHop ? "REDIRECT_BLOCKED" : "INVALID_URL",
      "Non-standard ports are not permitted."
    );
  }

  // Also reject explicit :443 in raw authority when raw hostname contains ':'
  const authorityMatch = /^https:\/\/([^/?#]+)/i.exec(candidate);
  if (authorityMatch?.[1] && authorityMatch[1].includes(":")) {
    throw new SafeFetchError(
      isRedirectHop ? "REDIRECT_BLOCKED" : "INVALID_URL",
      "Explicit ports are not permitted."
    );
  }

  if (!isPublicHostname(parsed.hostname)) {
    throw new SafeFetchError(
      isRedirectHop ? "REDIRECT_BLOCKED" : "PRIVATE_HOST",
      "Target host must be a valid public domain name."
    );
  }

  return parsed;
}

async function defaultResolveHost(hostname: string): Promise<ResolvedAddress[]> {
  const results = await dns.lookup(hostname, { all: true, verbatim: true });
  return results.map((r) => ({ address: r.address, family: r.family }));
}

async function resolveAndPinPublicAddress(
  hostname: string,
  resolveHost: (host: string) => Promise<ResolvedAddress[]>,
  isRedirectHop: boolean
): Promise<ResolvedAddress> {
  let addresses: ResolvedAddress[];
  try {
    addresses = await resolveHost(hostname);
  } catch {
    throw new SafeFetchError(
      "DNS_ERROR",
      `Failed to resolve hostname: ${hostname}`
    );
  }

  if (!addresses || addresses.length === 0) {
    throw new SafeFetchError(
      "DNS_ERROR",
      `Hostname did not resolve to any IP address: ${hostname}`
    );
  }

  // Reject if ANY resolved address is private/reserved (prevents dual-record bypass)
  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new SafeFetchError(
        isRedirectHop ? "REDIRECT_BLOCKED" : "PRIVATE_IP",
        `Target host resolved to a disallowed private or reserved IP address.`
      );
    }
  }

  // Prefer IPv4 when both IPv4 and IPv6 are public for reliable cloud VM egress
  const ipv4 = addresses.find((a) => a.family === 4);
  return ipv4 ?? addresses[0]!;
}

const defaultPinnedHttpsTransport: SafeFetchTransport = async (req) => {
  return new Promise<SafeFetchTransportResponse>((resolve, reject) => {
    const signal = AbortSignal.timeout(Math.max(100, req.timeoutMs));
    let settled = false;

    const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
      if (options && typeof options === "object" && options.all) {
        callback(null, [
          { address: req.pinnedAddress, family: req.pinnedFamily },
        ]);
        return;
      }
      callback(null, req.pinnedAddress, req.pinnedFamily);
    };

    const clientReq = https.request(
      {
        protocol: "https:",
        hostname: req.url.hostname,
        port: 443,
        path: `${req.url.pathname}${req.url.search}`,
        method: req.method,
        servername: req.url.hostname,
        agent: false,
        signal,
        headers: {
          Host: req.url.hostname,
          ...req.headers,
        },
        lookup: pinnedLookup,
      },
      (res) => {
        if (settled) {
          res.destroy();
          return;
        }
        settled = true;

        const destroy = () => {
          res.destroy();
          clientReq.destroy();
        };

        const bodyStream =
          req.method === "HEAD"
            ? null
            : (Readable.toWeb(res) as ReadableStream<Uint8Array>);

        resolve({
          status: res.statusCode ?? 0,
          headers: res.headers,
          body: bodyStream,
          destroy,
        });
      }
    );

    clientReq.on("error", (err) => {
      if (settled) return;
      settled = true;
      const errName = err instanceof Error ? err.name : "";
      const errCode = (err as { code?: string }).code ?? "";
      if (errName === "TimeoutError" || errName === "AbortError" || errCode === "ABORT_ERR") {
        reject(new SafeFetchError("TIMEOUT", "Outbound request timed out."));
      } else {
        reject(new SafeFetchError("NETWORK_ERROR", "Outbound HTTPS request failed."));
      }
    });

    clientReq.end();
  });
};

async function readStreamWithByteCap(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  deadlineMs: number,
  destroyUnderlying: () => void,
  rejectOnExceed: boolean
): Promise<{ text: string; bytesRead: number; truncated: boolean }> {
  if (!stream) {
    return { text: "", bytesRead: 0, truncated: false };
  }

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let bytesRead = 0;
  let truncated = false;

  try {
    while (true) {
      const remainingMs = deadlineMs - Date.now();
      if (remainingMs <= 0) {
        destroyUnderlying();
        throw new SafeFetchError("TIMEOUT", "Response body read timed out.");
      }

      let timer: ReturnType<typeof setTimeout> | undefined;
      const readResult = await Promise.race([
        reader.read(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new SafeFetchError("TIMEOUT", "Response body read timed out."));
          }, remainingMs);
          timer.unref?.();
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });

      if (readResult.done) break;
      const chunk = readResult.value;
      if (!chunk || chunk.byteLength === 0) continue;

      if (bytesRead + chunk.byteLength > maxBytes) {
        if (rejectOnExceed) {
          destroyUnderlying();
          throw new SafeFetchError(
            "MAX_BYTES_EXCEEDED",
            `Response body exceeded maximum allowed size of ${maxBytes} bytes.`
          );
        }
        const allowed = maxBytes - bytesRead;
        if (allowed > 0) {
          chunks.push(chunk.subarray(0, allowed));
          bytesRead += allowed;
        }
        truncated = true;
        await reader.cancel().catch(() => undefined);
        destroyUnderlying();
        break;
      }

      chunks.push(chunk);
      bytesRead += chunk.byteLength;
    }
  } catch (err) {
    await reader.cancel().catch(() => undefined);
    destroyUnderlying();
    if (err instanceof SafeFetchError) throw err;
    throw new SafeFetchError("NETWORK_ERROR", "Failed while reading response stream.");
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(bytesRead);
  let offset = 0;
  for (const c of chunks) {
    combined.set(c, offset);
    offset += c.byteLength;
  }

  const text = new TextDecoder("utf-8", { fatal: false }).decode(combined);
  return { text, bytesRead, truncated };
}

function normalizeHeaders(
  raw: Record<string, string | string[] | undefined>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined) continue;
    out[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : v;
  }
  return out;
}

/**
 * SSRF-hardened, DNS-pinned, redirect-revalidated, streaming byte-capped HTTPS fetch
 * for untrusted public URLs or domains.
 */
export async function safePublicFetch(
  urlOrDomain: string,
  opts: SafePublicFetchOptions = {}
): Promise<SafePublicFetchResult> {
  const timeoutMs = Math.min(
    Math.max(opts.timeoutMs ?? DEFAULT_SAFE_FETCH_TIMEOUT_MS, 500),
    MAX_SAFE_FETCH_TIMEOUT_MS
  );
  const maxBytes = Math.min(
    Math.max(opts.maxBytes ?? DEFAULT_SAFE_FETCH_MAX_BYTES, 1024),
    MAX_SAFE_FETCH_MAX_BYTES
  );
  const maxRedirects = Math.min(
    Math.max(opts.maxRedirects ?? DEFAULT_SAFE_FETCH_MAX_REDIRECTS, 0),
    MAX_SAFE_FETCH_REDIRECTS
  );
  const method = opts.method ?? "GET";
  const resolveHost = opts.resolveHost ?? defaultResolveHost;
  const transport = opts.transport ?? defaultPinnedHttpsTransport;
  const rejectOnExceed = opts.rejectOnExceedMaxBytes ?? false;

  const initialUrl = parseAndValidatePublicHttpsUrl(urlOrDomain, false);
  const deadlineMs = Date.now() + timeoutMs;

  const requestHeaders: Record<string, string> = {
    "User-Agent": "ParrotRankAuditBot/1.0 (+https://parrotrank.com)",
    Accept: "text/html,text/plain,application/xml;q=0.9,*/*;q=0.8",
    // Disable compressed transfers to defeat gzip decompression bombs
    "Accept-Encoding": "identity",
    ...(opts.headers ?? {}),
  };

  await outboundSemaphore.acquire(Math.max(100, deadlineMs - Date.now()));
  try {
    let currentUrl = initialUrl;
    let redirectsFollowed = 0;

    for (let hop = 0; hop <= maxRedirects; hop++) {
      const remainingMs = deadlineMs - Date.now();
      if (remainingMs <= 0) {
        throw new SafeFetchError("TIMEOUT", "Outbound request timed out.");
      }

      const pinned = await resolveAndPinPublicAddress(
        currentUrl.hostname,
        resolveHost,
        hop > 0
      );

      const response = await transport({
        url: currentUrl,
        pinnedAddress: pinned.address,
        pinnedFamily: pinned.family,
        method,
        headers: requestHeaders,
        timeoutMs: remainingMs,
      });

      const headers = normalizeHeaders(response.headers);

      if (REDIRECT_STATUSES.has(response.status)) {
        const location = headers["location"];
        response.destroy();
        if (response.body) {
          await response.body.cancel().catch(() => undefined);
        }

        if (!location) {
          return {
            ok: false,
            status: response.status,
            url: initialUrl.toString(),
            finalUrl: currentUrl.toString(),
            headers,
            body: "",
            bytesRead: 0,
            truncated: false,
            redirectsFollowed,
          };
        }

        if (hop >= maxRedirects) {
          throw new SafeFetchError(
            "TOO_MANY_REDIRECTS",
            `Exceeded maximum redirects (${maxRedirects}).`
          );
        }

        let resolvedNext: string;
        try {
          resolvedNext = new URL(location, currentUrl).toString();
        } catch {
          throw new SafeFetchError(
            "REDIRECT_BLOCKED",
            "Malformed redirect Location header."
          );
        }

        currentUrl = parseAndValidatePublicHttpsUrl(resolvedNext, true);
        redirectsFollowed += 1;
        continue;
      }

      const { text, bytesRead, truncated } = await readStreamWithByteCap(
        response.body,
        maxBytes,
        deadlineMs,
        response.destroy,
        rejectOnExceed
      );

      return {
        ok: response.status >= 200 && response.status < 300,
        status: response.status,
        url: initialUrl.toString(),
        finalUrl: currentUrl.toString(),
        headers,
        body: text,
        bytesRead,
        truncated,
        redirectsFollowed,
      };
    }

    throw new SafeFetchError(
      "TOO_MANY_REDIRECTS",
      `Exceeded maximum redirects (${maxRedirects}).`
    );
  } finally {
    outboundSemaphore.release();
  }
}
