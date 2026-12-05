import assert from "node:assert/strict";
import test from "node:test";
import { inspectAuthProviders, validateRuntimeEnv } from "./env.js";

const VALID_ENV: Record<string, string> = {
  NODE_ENV: "production",
  PARROTRANK_MODE: "self_hosted",
  DATABASE_URL: "postgresql://parrotrank:secret@localhost:5432/parrotrank",
  BETTER_AUTH_SECRET: "a".repeat(48),
  ENCRYPTION_KEY: "f".repeat(64),
  OPENAI_API_KEY: "sk-test",
  PERPLEXITY_API_KEY: "pplx-test",
};

test("validateRuntimeEnv passes on valid production self-hosted env", () => {
  const report = validateRuntimeEnv(VALID_ENV);
  assert.equal(report.ok, true);
  assert.equal(report.mode, "self_hosted");
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 0);
  assert.deepEqual(report.configuredProviders, ["openai", "perplexity"]);
});

test("validateRuntimeEnv rejects missing DATABASE_URL and malformed ENCRYPTION_KEY", () => {
  const report = validateRuntimeEnv({
    DATABASE_URL: "mysql://bad",
    BETTER_AUTH_SECRET: "short",
    ENCRYPTION_KEY: "not-hex",
  });
  assert.equal(report.ok, false);
  assert.equal(report.errors.length, 3);
});

test("validateRuntimeEnv fails fast in production on default placeholder secrets and invalid mode", () => {
  const report = validateRuntimeEnv({
    NODE_ENV: "production",
    PARROTRANK_MODE: "cloud",
    DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
    BETTER_AUTH_SECRET: "change-me-to-a-64-char-random-secret-before-production",
    ENCRYPTION_KEY:
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  });
  assert.equal(report.ok, false);
  assert.equal(report.mode, "cloud");
  assert.equal(report.errors.length, 2);
  assert.ok(report.errors.some((e) => e.includes("BETTER_AUTH_SECRET")));
  assert.ok(report.errors.some((e) => e.includes("ENCRYPTION_KEY")));
  assert.ok(report.warnings.length >= 2); // no providers + missing polar

  const badMode = validateRuntimeEnv({
    ...VALID_ENV,
    PARROTRANK_MODE: "Cloud",
  });
  assert.equal(badMode.ok, false);
  assert.ok(badMode.errors.some((e) => e.includes("PARROTRANK_MODE")));
});

test("validateRuntimeEnv warns (does not fail) on placeholder secrets in development", () => {
  const report = validateRuntimeEnv({
    NODE_ENV: "development",
    PARROTRANK_MODE: "self_hosted",
    DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
    BETTER_AUTH_SECRET: "change-me-to-a-64-char-random-secret-before-production",
    ENCRYPTION_KEY:
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  });
  assert.equal(report.ok, true);
  assert.ok(report.warnings.some((w) => w.includes("BETTER_AUTH_SECRET")));
  assert.ok(report.warnings.some((w) => w.includes("ENCRYPTION_KEY")));
});

test("inspectAuthProviders and validateRuntimeEnv track complete and partial Google/GitHub OAuth configs", () => {
  const empty = inspectAuthProviders({});
  assert.equal(empty.google, false);
  assert.equal(empty.github, false);
  assert.deepEqual(empty.configured, []);
  assert.deepEqual(empty.partialProviders, []);

  const partialReport = validateRuntimeEnv({
    ...VALID_ENV,
    GOOGLE_CLIENT_ID: "google-id-only",
    GITHUB_CLIENT_SECRET: "github-secret-only",
  });
  assert.equal(partialReport.ok, true);
  assert.deepEqual(partialReport.configuredAuthProviders, []);
  assert.ok(
    partialReport.warnings.some((w) => w.includes("GOOGLE_CLIENT_ID"))
  );
  assert.ok(
    partialReport.warnings.some((w) => w.includes("GITHUB_CLIENT_ID"))
  );

  const fullReport = validateRuntimeEnv({
    ...VALID_ENV,
    GOOGLE_CLIENT_ID: " g-id ",
    GOOGLE_CLIENT_SECRET: " g-secret ",
    GITHUB_CLIENT_ID: " gh-id ",
    GITHUB_CLIENT_SECRET: " gh-secret ",
  });
  assert.equal(fullReport.ok, true);
  assert.equal(fullReport.warnings.length, 0);
  assert.deepEqual(fullReport.configuredAuthProviders, ["google", "github"]);
});
