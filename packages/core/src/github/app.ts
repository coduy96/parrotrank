import crypto from "node:crypto";
import {
  isSafeRepoFilePath,
  sanitizeUpstreamError,
} from "../security/url-safety.js";

export interface GitHubAppConfig {
  appId: string;
  privateKeyPem: string;
  installationId: string;
  /**
   * Optional repository name (either "repo" or "owner/repo") to scope the installation
   * access token strictly to a single repository.
   */
  repositoryName?: string;
  /**
   * Optional list of repository names to scope the installation access token.
   */
  repositories?: string[];
}

export interface OpenPullRequestInput {
  repoFullName: string; // owner/repo
  baseBranch?: string;
  branchName: string;
  filePath: string;
  fileContent: string;
  commitMessage: string;
  prTitle: string;
  prBody: string;
  token: string;
}

export interface OpenPullRequestResult {
  prUrl: string;
  prNumber: number;
  branchName: string;
}

const REPO_FULL_NAME_RE = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
const REPO_NAME_RE = /^[a-zA-Z0-9_.-]+$/;
const BRANCH_NAME_RE = /^[a-zA-Z0-9._/-]{1,128}$/;

function normalizeRepoName(raw: string): string {
  const trimmed = raw.trim();
  const repoOnly = trimmed.includes("/") ? trimmed.split("/").pop() ?? "" : trimmed;
  if (!REPO_NAME_RE.test(repoOnly) || repoOnly === "." || repoOnly === "..") {
    throw new Error("Invalid GitHub repository name.");
  }
  return repoOnly;
}

function validateRepoFullName(repoFullName: string): [string, string] {
  const trimmed = repoFullName.trim();
  if (!REPO_FULL_NAME_RE.test(trimmed)) {
    throw new Error("Invalid GitHub repository format (expected owner/repo).");
  }
  const [owner, repo] = trimmed.split("/") as [string, string];
  if (owner === "." || owner === ".." || repo === "." || repo === "..") {
    throw new Error("Invalid GitHub repository owner or name.");
  }
  return [owner, repo];
}

function validateBranchName(branch: string): string {
  const trimmed = branch.trim();
  if (
    !BRANCH_NAME_RE.test(trimmed) ||
    trimmed.startsWith("/") ||
    trimmed.endsWith("/") ||
    trimmed.includes("..") ||
    trimmed.includes("//")
  ) {
    throw new Error("Invalid Git branch name.");
  }
  return trimmed;
}

function encodeRepoFilePath(filePath: string): string {
  return filePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/**
 * Generates an RS256 JWT for authenticating as a GitHub App (valid for 9 minutes).
 */
export function createGitHubAppJwt(
  appId: string,
  privateKeyPem: string,
  nowSec = Math.floor(Date.now() / 1000)
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iat: nowSec - 60,
      exp: nowSec + 540,
      iss: appId,
    })
  );
  const signingInput = `${header}.${payload}`;
  const normalizedPem = privateKeyPem.replace(/\\n/g, "\n");
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(signingInput)
    .end()
    .sign(normalizedPem);
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

export async function getGitHubInstallationToken(
  config: GitHubAppConfig
): Promise<string> {
  const installationId = config.installationId.trim();
  if (!/^\d+$/.test(installationId)) {
    throw new Error("Invalid GitHub App installationId.");
  }

  const scopedRepos: string[] = [];
  if (config.repositoryName) {
    scopedRepos.push(normalizeRepoName(config.repositoryName));
  }
  if (config.repositories) {
    for (const r of config.repositories) {
      const normalized = normalizeRepoName(r);
      if (!scopedRepos.includes(normalized)) {
        scopedRepos.push(normalized);
      }
    }
  }

  const jwt = createGitHubAppJwt(config.appId, config.privateKeyPem);
  const res = await fetch(
    `https://api.github.com/app/installations/${encodeURIComponent(installationId)}/access_tokens`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${jwt}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(scopedRepos.length > 0 ? { "Content-Type": "application/json" } : {}),
      },
      ...(scopedRepos.length > 0
        ? { body: JSON.stringify({ repositories: scopedRepos }) }
        : {}),
      signal: AbortSignal.timeout(20_000),
    }
  );
  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText);
    throw new Error(
      `GitHub App token exchange failed (${res.status}): ${sanitizeUpstreamError(err)}`
    );
  }
  const data = (await res.json()) as { token: string };
  return data.token;
}

async function ghFetch<T>(
  url: string,
  token: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText);
    throw new Error(
      `GitHub API request failed (${res.status}): ${sanitizeUpstreamError(err)}`
    );
  }
  return res.json() as Promise<T>;
}

/**
 * Creates a branch, commits a file update/creation, and opens a GitHub Pull Request.
 */
export async function openPullRequestForFile(
  input: OpenPullRequestInput
): Promise<OpenPullRequestResult> {
  if (!isSafeRepoFilePath(input.filePath)) {
    throw new Error(
      "Refusing GitHub commit: filePath must be a safe repo-relative content file (.md, .mdx, .txt, .json, .jsonld)."
    );
  }

  const [owner, repo] = validateRepoFullName(input.repoFullName);
  const baseBranch = validateBranchName(input.baseBranch ?? "main");
  const branchName = validateBranchName(input.branchName);
  const encodedFilePath = encodeRepoFilePath(input.filePath);

  const apiBase = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  // 1. Get base branch SHA
  const refData = await ghFetch<{ object: { sha: string } }>(
    `${apiBase}/git/ref/heads/${encodeURIComponent(baseBranch)}`,
    input.token
  );
  const baseSha = refData.object.sha;

  // 2. Create feature branch
  await ghFetch(`${apiBase}/git/refs`, input.token, {
    method: "POST",
    body: JSON.stringify({
      ref: `refs/heads/${branchName}`,
      sha: baseSha,
    }),
  });

  // 3. Check if file already exists on the branch (to pass sha for update)
  let existingSha: string | undefined;
  try {
    const existing = await ghFetch<{ sha?: string }>(
      `${apiBase}/contents/${encodedFilePath}?ref=${encodeURIComponent(branchName)}`,
      input.token
    );
    existingSha = existing.sha;
  } catch {
    existingSha = undefined;
  }

  // 4. Commit file content
  await ghFetch(`${apiBase}/contents/${encodedFilePath}`, input.token, {
    method: "PUT",
    body: JSON.stringify({
      message: input.commitMessage,
      content: Buffer.from(input.fileContent, "utf8").toString("base64"),
      branch: branchName,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });

  // 5. Open Pull Request
  const pr = await ghFetch<{ html_url: string; number: number }>(
    `${apiBase}/pulls`,
    input.token,
    {
      method: "POST",
      body: JSON.stringify({
        title: input.prTitle,
        body: input.prBody,
        head: branchName,
        base: baseBranch,
      }),
    }
  );

  return {
    prUrl: pr.html_url,
    prNumber: pr.number,
    branchName,
  };
}
