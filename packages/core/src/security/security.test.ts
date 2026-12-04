import assert from "node:assert/strict";
import test from "node:test";
import {
  escapeJsonLd,
  isAllowedOAuthRedirectUri,
  isPrivateOrReservedIp,
  isPublicHostname,
  isSafeHttpUrl,
  isSafeRepoFilePath,
  SafeFetchError,
  safePublicFetch,
  sanitizeUpstreamError,
  type SafeFetchTransport,
} from "./index.js";

test("isPublicHostname accepts valid public hostnames and rejects IPs, ports, credentials, and internal hosts", () => {
  assert.equal(isPublicHostname("parrotrank.com"), true);
  assert.equal(isPublicHostname("sub.acme-io.co.uk"), true);
  assert.equal(isPublicHostname("xn--bcher-kva.example"), true);

  // Raw IPs, ports, credentials, internal / reserved suffixes
  for (const bad of [
    "",
    "localhost",
    "sub.localhost",
    "printer.local",
    "metadata.google.internal",
    "db.internal",
    "postgres",
    "127.0.0.1",
    "169.254.169.254",
    "10.0.0.1",
    "::1",
    "[::1]",
    "2130706433",
    "0x7f000001",
    "example.com:443",
    "example.com:8080",
    "user@example.com",
    "example.com/path",
    ".example.com",
    "example.com.",
    "bad host.com",
  ]) {
    assert.equal(isPublicHostname(bad), false, `Expected "${bad}" to be rejected`);
  }
});

test("isPrivateOrReservedIp blocks all private, loopback, link-local, CGNAT, ULA, multicast, reserved, and IPv4-mapped ranges", () => {
  for (const blocked of [
    "0.0.0.0",
    "0.10.20.30",
    "10.0.0.1",
    "10.255.255.254",
    "100.64.0.1",
    "100.127.255.255",
    "127.0.0.1",
    "127.255.255.254",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.254",
    "192.168.0.1",
    "192.0.2.1",
    "198.18.0.1",
    "224.0.0.1",
    "240.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:0001",
    "::ffff:169.254.169.254",
    "::ffff:8.8.8.8",
    "fc00::1",
    "fd12:3456:789a::1",
    "fe80::1",
    "fe80::1%eth0",
    "ff02::1",
    "64:ff9b::10.0.0.1",
    "2001:db8::1",
    "2002:7f00:0001::1",
    "",
    "not-an-ip",
  ]) {
    assert.equal(
      isPrivateOrReservedIp(blocked),
      true,
      `Expected IP "${blocked}" to be blocked`
    );
  }

  for (const allowed of [
    "1.1.1.1",
    "8.8.8.8",
    "93.184.216.34",
    "100.63.255.255",
    "100.128.0.1",
    "172.15.255.255",
    "172.32.0.1",
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
  ]) {
    assert.equal(
      isPrivateOrReservedIp(allowed),
      false,
      `Expected public IP "${allowed}" to be allowed`
    );
  }
});

test("safePublicFetch rejects non-HTTPS, raw IPs, ports, credentials, and private DNS targets", async () => {
  await assert.rejects(
    () => safePublicFetch("http://example.com/robots.txt"),
    (err: unknown) => err instanceof SafeFetchError && err.code === "INVALID_URL"
  );

  await assert.rejects(
    () => safePublicFetch("https://127.0.0.1/admin"),
    (err: unknown) => err instanceof SafeFetchError && err.code === "PRIVATE_HOST"
  );

  await assert.rejects(
    () => safePublicFetch("https://example.com:8443/robots.txt"),
    (err: unknown) => err instanceof SafeFetchError && err.code === "INVALID_URL"
  );

  await assert.rejects(
    () => safePublicFetch("https://user:pass@example.com/"),
    (err: unknown) => err instanceof SafeFetchError && err.code === "INVALID_URL"
  );

  await assert.rejects(
    () => safePublicFetch("https://metadata.google.internal/computeMetadata/v1/"),
    (err: unknown) => err instanceof SafeFetchError && err.code === "PRIVATE_HOST"
  );

  // Dual-record DNS (one public + one private) must be rejected completely
  await assert.rejects(
    () =>
      safePublicFetch("https://rebind.example.com/robots.txt", {
        resolveHost: async () => [
          { address: "93.184.216.34", family: 4 },
          { address: "127.0.0.1", family: 4 },
        ],
      }),
    (err: unknown) => err instanceof SafeFetchError && err.code === "PRIVATE_IP"
  );
});

test("safePublicFetch re-validates every redirect hop and enforces maxRedirects", async () => {
  const resolveHost = async (host: string) => {
    if (host === "evil-internal.example.com") {
      return [{ address: "169.254.169.254", family: 4 }];
    }
    return [{ address: "93.184.216.34", family: 4 }];
  };

  // Redirect to HTTP loopback must be blocked
  const redirectToLoopback: SafeFetchTransport = async () => ({
    status: 302,
    headers: { location: "http://127.0.0.1:4000/health" },
    body: null,
    destroy: () => undefined,
  });

  await assert.rejects(
    () =>
      safePublicFetch("https://start.example.com/robots.txt", {
        resolveHost,
        transport: redirectToLoopback,
      }),
    (err: unknown) =>
      err instanceof SafeFetchError && err.code === "REDIRECT_BLOCKED"
  );

  // Redirect to hostname resolving to cloud metadata IP must be blocked
  const redirectToMetadataHost: SafeFetchTransport = async () => ({
    status: 302,
    headers: { location: "https://evil-internal.example.com/latest/meta-data" },
    body: null,
    destroy: () => undefined,
  });

  await assert.rejects(
    () =>
      safePublicFetch("https://start.example.com/", {
        resolveHost,
        transport: redirectToMetadataHost,
      }),
    (err: unknown) =>
      err instanceof SafeFetchError && err.code === "REDIRECT_BLOCKED"
  );

  // Too many redirects (> 3) must fail
  let hopCount = 0;
  const infiniteRedirect: SafeFetchTransport = async () => {
    hopCount += 1;
    return {
      status: 302,
      headers: { location: `https://hop${hopCount}.example.com/next` },
      body: null,
      destroy: () => undefined,
    };
  };

  await assert.rejects(
    () =>
      safePublicFetch("https://start.example.com/", {
        resolveHost,
        transport: infiniteRedirect,
        maxRedirects: 3,
      }),
    (err: unknown) =>
      err instanceof SafeFetchError && err.code === "TOO_MANY_REDIRECTS"
  );
  assert.equal(hopCount, 4); // initial request + 3 followed hops, 4th redirect rejected
});

test("safePublicFetch stream-caps response bodies and aborts early before OOM", async () => {
  let chunksPulled = 0;
  let destroyed = false;
  let seenPinnedAddress = "";

  const largeStreamTransport: SafeFetchTransport = async (req) => {
    seenPinnedAddress = req.pinnedAddress;
    const chunk = new Uint8Array(16 * 1024).fill(65); // 16 KB of 'A'
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksPulled += 1;
        if (chunksPulled > 64) {
          controller.close();
          return;
        }
        controller.enqueue(chunk);
      },
      cancel() {
        destroyed = true;
      },
    });

    return {
      status: 200,
      headers: { "content-type": "text/plain" },
      body: stream,
      destroy: () => {
        destroyed = true;
      },
    };
  };

  const res = await safePublicFetch("https://large.example.com/robots.txt", {
    maxBytes: 32 * 1024,
    resolveHost: async () => [{ address: "93.184.216.34", family: 4 }],
    transport: largeStreamTransport,
  });

  assert.equal(seenPinnedAddress, "93.184.216.34");
  assert.equal(res.ok, true);
  assert.equal(res.truncated, true);
  assert.equal(res.bytesRead, 32 * 1024);
  assert.equal(res.body.length, 32 * 1024);
  assert.equal(destroyed, true);
  assert.ok(
    chunksPulled <= 4,
    `Expected early stream abort, but pulled ${chunksPulled} chunks`
  );

  // Also test strict rejectOnExceedMaxBytes mode
  chunksPulled = 0;
  await assert.rejects(
    () =>
      safePublicFetch("https://large.example.com/robots.txt", {
        maxBytes: 32 * 1024,
        rejectOnExceedMaxBytes: true,
        resolveHost: async () => [{ address: "93.184.216.34", family: 4 }],
        transport: largeStreamTransport,
      }),
    (err: unknown) =>
      err instanceof SafeFetchError && err.code === "MAX_BYTES_EXCEEDED"
  );
});

test("isAllowedOAuthRedirectUri strictly allows HTTPS public hosts and loopback HTTP only", () => {
  for (const ok of [
    "https://claude.ai/api/mcp/auth_callback",
    "https://parrotrank.com/oauth/callback",
    "http://127.0.0.1:8787/callback",
    "http://localhost:3000/callback",
    "http://[::1]:54321/cb",
  ]) {
    assert.equal(
      isAllowedOAuthRedirectUri(ok),
      true,
      `Expected OAuth redirect URI "${ok}" to be allowed`
    );
  }

  for (const bad of [
    "javascript:alert(1)//",
    "JAVASCRIPT:alert(document.cookie)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "http://evil.com/callback",
    "http://169.254.169.254/callback",
    "https://169.254.169.254/callback",
    "https://10.0.0.5/callback",
    "https://metadata.google.internal/cb",
    "http://localhost.evil.com/cb",
    "https://user:pass@example.com/cb",
    "https://example.com/cb#fragment",
    " https://example.com/cb",
    "",
  ]) {
    assert.equal(
      isAllowedOAuthRedirectUri(bad),
      false,
      `Expected OAuth redirect URI "${bad}" to be rejected`
    );
  }
});

test("isSafeHttpUrl accepts http/https and rejects javascript/data/file URIs", () => {
  assert.equal(isSafeHttpUrl("https://reddit.com/r/SaaS"), true);
  assert.equal(isSafeHttpUrl("http://example.com/article"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpUrl("data:text/html,xss"), false);
  assert.equal(isSafeHttpUrl("file:///etc/passwd"), false);
  assert.equal(isSafeHttpUrl("vbscript:evil"), false);
  assert.equal(isSafeHttpUrl("not a url"), false);
});

test("isSafeRepoFilePath enforces safe repo-relative content paths", () => {
  for (const ok of [
    "content/compare/parrotrank-vs-rankspot.mdx",
    "public/llms.txt",
    "public/robots.txt",
    "src/components/aeo-schema.jsonld",
    "docs/guide.md",
    "data/faq.json",
  ]) {
    assert.equal(isSafeRepoFilePath(ok), true, `Expected "${ok}" to be safe`);
  }

  for (const bad of [
    "/etc/passwd",
    "/content/a.mdx",
    "../secret.md",
    "content/../../.github/workflows/pwn.yml",
    ".github/workflows/ci.yml",
    ".git/config",
    ".env",
    "content/.env.txt",
    "content/a.mdx?ref=main",
    "content/a.mdx#frag",
    "content/a%2e%2e.mdx",
    "content\\a.mdx",
    "content/a.mdx\0.txt",
    "src/index.ts",
    "scripts/deploy.sh",
    "a/".repeat(105) + "file.md",
    "",
  ]) {
    assert.equal(isSafeRepoFilePath(bad), false, `Expected "${bad}" to be rejected`);
  }
});

test("escapeJsonLd prevents </script> breakout while remaining valid JSON", () => {
  const payload = {
    "@type": "FAQPage",
    name: `</script><script>alert("xss")</script> & more`,
  };
  const serialized = escapeJsonLd(payload);
  assert.doesNotMatch(serialized, /<\/script>/i);
  assert.doesNotMatch(serialized, /[<>]/);
  assert.doesNotMatch(serialized, /&/);
  assert.deepEqual(JSON.parse(serialized), payload);
});

test("sanitizeUpstreamError strips secrets, HTML pages, and caps output length", () => {
  const leaked =
    "OpenAI error: invalid key sk-proj-abc1234567890XYZ with Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig and x-api-key=secret_token_999";
  const sanitized = sanitizeUpstreamError(leaked);
  assert.doesNotMatch(sanitized, /sk-proj-/);
  assert.doesNotMatch(sanitized, /eyJhbGci/);
  assert.doesNotMatch(sanitized, /secret_token_999/);

  const htmlErr = "<!DOCTYPE html><html><body>502 Bad Gateway</body></html>";
  assert.equal(
    sanitizeUpstreamError(htmlErr, "Provider unavailable."),
    "Provider unavailable."
  );

  const huge = "error ".repeat(100);
  assert.ok(sanitizeUpstreamError(huge).length <= 200);
});
