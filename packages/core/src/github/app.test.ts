import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  createGitHubAppJwt,
  getGitHubInstallationToken,
  openPullRequestForFile,
} from "./app.js";

test("createGitHubAppJwt produces a verifiable RS256 JWT for GitHub Apps", () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const jwt = createGitHubAppJwt("123456", privateKey, 1_800_000_000);
  const parts = jwt.split(".");
  assert.equal(parts.length, 3);

  const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
  const payload = JSON.parse(
    Buffer.from(payloadB64, "base64url").toString("utf8")
  ) as { iss: string; iat: number; exp: number };
  assert.equal(payload.iss, "123456");
  assert.equal(payload.exp - payload.iat, 600);

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  const valid = verifier.verify(publicKey, Buffer.from(sigB64, "base64url"));
  assert.equal(valid, true);
});

test("openPullRequestForFile rejects unsafe file paths and malformed repo names", async () => {
  for (const badPath of [
    ".github/workflows/pwn.yml",
    "../escape.md",
    "/etc/passwd",
    "content/compare/page.mdx?ref=main",
    "src/app.ts",
  ]) {
    await assert.rejects(
      () =>
        openPullRequestForFile({
          repoFullName: "owner/repo",
          branchName: "parrotrank/aeo-1234",
          filePath: badPath,
          fileContent: "# hi",
          commitMessage: "chore: test",
          prTitle: "test",
          prBody: "test",
          token: "ghs_test",
        }),
      /Refusing GitHub commit/
    );
  }

  await assert.rejects(
    () =>
      openPullRequestForFile({
        repoFullName: "owner/../other",
        branchName: "parrotrank/aeo-1234",
        filePath: "content/compare/test.mdx",
        fileContent: "# hi",
        commitMessage: "chore: test",
        prTitle: "test",
        prBody: "test",
        token: "ghs_test",
      }),
    /Invalid GitHub repository/
  );
});

test("getGitHubInstallationToken rejects non-numeric installationId", async () => {
  await assert.rejects(
    () =>
      getGitHubInstallationToken({
        appId: "123",
        privateKeyPem: "unused",
        installationId: "../999/access_tokens",
      }),
    /Invalid GitHub App installationId/
  );
});
