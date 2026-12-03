import crypto from "node:crypto";

export interface GitHubAppConfig {
  appId: string;
  privateKeyPem: string;
  installationId: string;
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
  const jwt = createGitHubAppJwt(config.appId, config.privateKeyPem);
  const res = await fetch(
    `https://api.github.com/app/installations/${config.installationId}/access_tokens`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${jwt}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(20_000),
    }
  );
  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText);
    throw new Error(`GitHub App token exchange failed (${res.status}): ${err}`);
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
    throw new Error(`GitHub API ${url} failed (${res.status}): ${err.slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}

/**
 * Creates a branch, commits a file update/creation, and opens a GitHub Pull Request.
 */
export async function openPullRequestForFile(
  input: OpenPullRequestInput
): Promise<OpenPullRequestResult> {
  const baseBranch = input.baseBranch ?? "main";
  const apiBase = `https://api.github.com/repos/${input.repoFullName}`;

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
      ref: `refs/heads/${input.branchName}`,
      sha: baseSha,
    }),
  });

  // 3. Check if file already exists on the branch (to pass sha for update)
  let existingSha: string | undefined;
  try {
    const existing = await ghFetch<{ sha?: string }>(
      `${apiBase}/contents/${input.filePath}?ref=${encodeURIComponent(input.branchName)}`,
      input.token
    );
    existingSha = existing.sha;
  } catch {
    existingSha = undefined;
  }

  // 4. Commit file content
  await ghFetch(`${apiBase}/contents/${input.filePath}`, input.token, {
    method: "PUT",
    body: JSON.stringify({
      message: input.commitMessage,
      content: Buffer.from(input.fileContent, "utf8").toString("base64"),
      branch: input.branchName,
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
        head: input.branchName,
        base: baseBranch,
      }),
    }
  );

  return {
    prUrl: pr.html_url,
    prNumber: pr.number,
    branchName: input.branchName,
  };
}
