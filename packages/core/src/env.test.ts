import assert from "node:assert/strict";
import test from "node:test";
import { validateRuntimeEnv } from "./env.js";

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

test("validateRuntimeEnv warns on default placeholder secrets and missing Polar keys in cloud mode", () => {
  const report = validateRuntimeEnv({
    NODE_ENV: "production",
    PARROTRANK_MODE: "cloud",
    DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
    BETTER_AUTH_SECRET: "change-me-to-a-64-char-random-secret-before-production",
    ENCRYPTION_KEY:
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  });
  assert.equal(report.ok, true);
  assert.equal(report.mode, "cloud");
  assert.ok(report.warnings.length >= 3);
});
