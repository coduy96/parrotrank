import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseCliArgs, getBoolFlag, getStringFlag } from "./args.js";
import {
  clearCredentials,
  DEFAULT_API_URL,
  generatePkcePair,
  loadCredentials,
  resolveRuntimeAuth,
  revokeStoredCredentials,
  saveCredentials,
  validateApiUrl,
} from "./auth.js";
import {
  buildOpenBrowserCommand,
  isAllowedBrowserUrl,
  resolveSafePatchPath,
} from "./safety.js";

test("parseCliArgs parses subcommands, string flags, and boolean flags", () => {
  const parsed = parseCliArgs([
    "citations",
    "gaps",
    "--project",
    "example-cloud",
    "--min-score=70",
    "--json",
  ]);
  assert.deepEqual(parsed.positionals, ["citations", "gaps"]);
  assert.equal(getStringFlag(parsed.flags, "project"), "example-cloud");
  assert.equal(getStringFlag(parsed.flags, "min-score"), "70");
  assert.equal(getBoolFlag(parsed.flags, "json"), true);
});

test("generatePkcePair creates RFC 7636 S256 verifier and challenge", () => {
  const pair = generatePkcePair();
  assert.ok(pair.verifier.length >= 40);
  assert.ok(pair.challenge.length >= 40);
  assert.notEqual(pair.verifier, pair.challenge);
});

test("credentials store enforces chmod 0600 permissions and clean removal", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "parrotrank-cli-"));
  const filePath = saveCredentials(
    { apiUrl: "http://localhost:4000", accessToken: "pr_oat_secret" },
    tmpDir
  );
  const mode = fs.statSync(filePath).mode & 0o777;
  assert.equal(mode, 0o600);
  assert.equal(loadCredentials(tmpDir)?.accessToken, "pr_oat_secret");
  assert.equal(clearCredentials(tmpDir), true);
  assert.equal(loadCredentials(tmpDir), null);
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("validateApiUrl enforces https except loopback and defaults to https://parrotrank.com", () => {
  assert.equal(DEFAULT_API_URL, "https://parrotrank.com");
  assert.equal(validateApiUrl("https://parrotrank.com/"), "https://parrotrank.com");
  assert.equal(validateApiUrl("http://localhost:4000/"), "http://localhost:4000");
  assert.equal(validateApiUrl("http://127.0.0.1:4000"), "http://127.0.0.1:4000");
  assert.equal(validateApiUrl("http://[::1]:4000"), "http://[::1]:4000");

  assert.throws(() => validateApiUrl("http://parrotrank.com"), /insecure API URL/i);
  assert.throws(() => validateApiUrl("http://evil.example:4000"), /insecure API URL/i);
  assert.throws(() => validateApiUrl("javascript:alert(1)"), /insecure API URL/i);
  assert.throws(() => validateApiUrl("file:///etc/passwd"), /insecure API URL/i);
});

test("resolveRuntimeAuth refuses sending stored OAuth token to mismatched --api-url origin", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "parrotrank-cli-origin-"));
  const prevKey = process.env.PARROTRANK_API_KEY;
  const prevUrl = process.env.PARROTRANK_API_URL;
  delete process.env.PARROTRANK_API_KEY;
  delete process.env.PARROTRANK_API_URL;

  try {
    saveCredentials(
      { apiUrl: "https://parrotrank.com", accessToken: "pr_oat_stored" },
      tmpDir
    );

    const sameOrigin = resolveRuntimeAuth("https://parrotrank.com/", tmpDir);
    assert.equal(sameOrigin.token, "pr_oat_stored");
    assert.equal(sameOrigin.source, "oauth");

    assert.throws(
      () => resolveRuntimeAuth("https://attacker.example", tmpDir),
      /mismatched API origin/i
    );
  } finally {
    if (prevKey !== undefined) process.env.PARROTRANK_API_KEY = prevKey;
    if (prevUrl !== undefined) process.env.PARROTRANK_API_URL = prevUrl;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("buildOpenBrowserCommand prevents Windows cmd injection and blocks unsafe schemes", () => {
  const authUrl =
    "https://parrotrank.com/oauth/authorize?client_id=parrotrank-cli&state=abc&redirect_uri=http%3A%2F%2F127.0.0.1%3A9999%2Fcallback";

  assert.equal(isAllowedBrowserUrl(authUrl), true);
  assert.equal(isAllowedBrowserUrl("http://127.0.0.1:4000/oauth/authorize?a=1&b=2"), true);
  assert.equal(isAllowedBrowserUrl("http://evil.example/oauth"), false);
  assert.equal(isAllowedBrowserUrl("javascript:alert(1)"), false);
  assert.equal(isAllowedBrowserUrl("file:///C:/Windows/System32/calc.exe"), false);

  const winCmd = buildOpenBrowserCommand(authUrl, "win32");
  assert.equal(winCmd.cmd, "rundll32");
  assert.deepEqual(winCmd.args, ["url.dll,FileProtocolHandler", authUrl]);

  const macCmd = buildOpenBrowserCommand(authUrl, "darwin");
  assert.equal(macCmd.cmd, "open");
  assert.deepEqual(macCmd.args, [authUrl]);

  const linuxCmd = buildOpenBrowserCommand(authUrl, "linux");
  assert.equal(linuxCmd.cmd, "xdg-open");
  assert.deepEqual(linuxCmd.args, [authUrl]);

  assert.throws(
    () => buildOpenBrowserCommand("javascript:alert(1)", "win32"),
    /disallowed URL scheme/i
  );
});

test("resolveSafePatchPath blocks traversal, absolute paths, and symlink escapes", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "parrotrank-patch-"));
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "parrotrank-outside-"));

  try {
    const safe = resolveSafePatchPath(tmpRoot, "public/llms.txt");
    assert.equal(safe, path.join(path.resolve(tmpRoot), "public", "llms.txt"));

    assert.throws(() => resolveSafePatchPath(tmpRoot, "../escape.txt"), /traversal/i);
    assert.throws(() => resolveSafePatchPath(tmpRoot, "a/../../escape.txt"), /traversal/i);
    assert.throws(() => resolveSafePatchPath(tmpRoot, "/etc/passwd"), /absolute/i);
    assert.throws(() => resolveSafePatchPath(tmpRoot, "C:\\Windows\\win.ini"), /absolute/i);
    assert.throws(() => resolveSafePatchPath(tmpRoot, "public/bad\0.txt"), /null byte/i);

    const symlinkPath = path.join(tmpRoot, "link-out");
    fs.symlinkSync(outsideDir, symlinkPath);
    assert.throws(
      () => resolveSafePatchPath(tmpRoot, "link-out/pwned.txt"),
      /symlink/i
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    fs.rmSync(outsideDir, { recursive: true, force: true });
  }
});

test("revokeStoredCredentials calls POST /oauth/revoke best-effort", async () => {
  const calls: Array<{ url: string; method?: string; body?: string }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      method: init?.method,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    return new Response("{}", { status: 200 });
  };

  const ok = await revokeStoredCredentials(
    {
      apiUrl: "https://parrotrank.com",
      accessToken: "pr_oat_abc",
      refreshToken: "pr_ort_xyz",
    },
    fakeFetch
  );
  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, "https://parrotrank.com/oauth/revoke");
  assert.equal(calls[0]?.method, "POST");
  assert.match(calls[0]?.body ?? "", /pr_oat_abc/);
  assert.match(calls[0]?.body ?? "", /pr_ort_xyz/);

  // Network error returns false without throwing
  const failingFetch: typeof fetch = async () => {
    throw new Error("network down");
  };
  const failed = await revokeStoredCredentials(
    { apiUrl: "https://parrotrank.com", accessToken: "pr_oat_abc" },
    failingFetch
  );
  assert.equal(failed, false);
});
