import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseCliArgs, getBoolFlag, getStringFlag } from "./args.js";
import {
  clearCredentials,
  generatePkcePair,
  loadCredentials,
  saveCredentials,
} from "./auth.js";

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
