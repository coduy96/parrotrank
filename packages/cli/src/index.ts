#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { execFile } from "node:child_process";
import {
  CLI_HELP_TEXT,
  getBoolFlag,
  getStringFlag,
  parseCliArgs,
} from "./args.js";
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
  resolveSafePatchPath,
} from "./safety.js";

async function apiRequest<T>(
  apiUrl: string,
  token: string,
  endpoint: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${apiUrl}${endpoint}`, {
    ...init,
    signal:
      init?.signal ??
      (typeof AbortSignal !== "undefined" &&
      typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(15_000)
        : undefined),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({ error: res.statusText }));
  if (!res.ok) {
    throw new Error(
      typeof (body as { error?: unknown })?.error === "string"
        ? (body as { error: string }).error
        : `HTTP ${res.status}: ${JSON.stringify(body)}`
    );
  }
  return body as T;
}

function openBrowser(url: string) {
  const { cmd, args } = buildOpenBrowserCommand(url);
  execFile(cmd, args, { windowsHide: true }, () => {});
}

async function resolveProjectByRef(
  apiUrl: string,
  token: string,
  ref: string
): Promise<{ id: string; slug: string; domain: string; workspaceId: string }> {
  const wsRes = await apiRequest<{ workspaces: Array<{ id: string }> }>(
    apiUrl,
    token,
    "/v1/workspaces"
  );
  for (const ws of wsRes.workspaces) {
    const pRes = await apiRequest<{
      projects: Array<{ id: string; slug: string; domain: string; workspaceId: string }>;
    }>(apiUrl, token, `/v1/workspaces/${encodeURIComponent(ws.id)}/projects`);
    const found = pRes.projects.find(
      (p) => p.id === ref || p.slug === ref || p.domain === ref
    );
    if (found) return found;
  }
  throw new Error(`Project '${ref}' not found. Run 'parrotrank projects list' to view projects.`);
}

async function runOAuthLogin(rawApiUrl: string): Promise<void> {
  const apiUrl = validateApiUrl(rawApiUrl);
  const { verifier, challenge } = generatePkcePair();
  const state = crypto.randomBytes(16).toString("hex");

  const codeResult = await new Promise<{ code: string; redirectUri: string }>(
    (resolve, reject) => {
      const server = http.createServer((req, res) => {
        const parsed = new URL(req.url ?? "/", "http://127.0.0.1");
        if (parsed.pathname !== "/callback") {
          res.writeHead(404);
          res.end("Not Found");
          return;
        }
        const err = parsed.searchParams.get("error");
        const code = parsed.searchParams.get("code");
        const returnedState = parsed.searchParams.get("state");

        if (err || !code || returnedState !== state) {
          res.writeHead(400, { "Content-Type": "text/html" });
          res.end("<h2>Authorization failed or denied. You may close this tab.</h2>");
          server.close();
          reject(new Error(err ?? "Invalid OAuth callback state"));
          return;
        }

        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(
          "<h2>ParrotRank CLI authenticated!</h2><p>You can close this browser tab and return to your terminal.</p>"
        );
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : 0;
        server.close();
        resolve({ code, redirectUri: `http://127.0.0.1:${port}/callback` });
      });

      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/callback`;
        const authUrl = new URL(`${apiUrl}/oauth/authorize`);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("client_id", "parrotrank-cli");
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("code_challenge", challenge);
        authUrl.searchParams.set("code_challenge_method", "S256");
        authUrl.searchParams.set("state", state);
        authUrl.searchParams.set("scope", "read write mcp");

        console.log("Opening browser for ParrotRank OAuth login...");
        console.log(`If it does not open automatically, visit:\n${authUrl.toString()}`);
        openBrowser(authUrl.toString());
      });

      setTimeout(() => {
        server.close();
        reject(new Error("OAuth login timed out after 3 minutes."));
      }, 180_000).unref();
    }
  );

  const tokenRes = await fetch(`${apiUrl}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal:
      typeof AbortSignal !== "undefined" &&
      typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(15_000)
        : undefined,
    body: JSON.stringify({
      grant_type: "authorization_code",
      client_id: "parrotrank-cli",
      code: codeResult.code,
      code_verifier: verifier,
      redirect_uri: codeResult.redirectUri,
    }),
  });
  const tokenBody = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!tokenRes.ok || !tokenBody.access_token) {
    throw new Error(`Token exchange failed: ${tokenBody.error ?? tokenRes.statusText}`);
  }

  const savedPath = saveCredentials({
    apiUrl,
    accessToken: tokenBody.access_token,
    refreshToken: tokenBody.refresh_token,
    expiresAt: tokenBody.expires_in
      ? new Date(Date.now() + tokenBody.expires_in * 1000).toISOString()
      : undefined,
  });

  console.log(`Authenticated! Credentials saved securely (chmod 600) to ${savedPath}`);
}

function printOutput(data: unknown, asJson: boolean) {
  if (asJson) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  console.log(typeof data === "string" ? data : JSON.stringify(data, null, 2));
}

async function main() {
  const { positionals, flags } = parseCliArgs(process.argv.slice(2));
  const asJson = getBoolFlag(flags, "json");
  const explicitApiUrl = getStringFlag(flags, "api-url");

  if (flags.help || positionals.length === 0) {
    console.log(CLI_HELP_TEXT);
    return;
  }

  const [cmd, sub, arg3] = positionals;

  if (cmd === "auth") {
    if (sub === "login") {
      const apiUrl = validateApiUrl(
        explicitApiUrl ??
          process.env.PARROTRANK_API_URL ??
          DEFAULT_API_URL
      );
      await runOAuthLogin(apiUrl);
      return;
    }
    if (sub === "logout") {
      const stored = loadCredentials();
      const remoteRevoked = await revokeStoredCredentials(stored);
      const removed = clearCredentials();
      printOutput(
        { loggedOut: true, remoteRevoked, credentialsRemoved: removed },
        asJson
      );
      return;
    }
    if (sub === "status") {
      const { apiUrl, token, source } = resolveRuntimeAuth(explicitApiUrl);
      const ws = await apiRequest<{ mode: string; workspaces: Array<{ id: string; name: string; slug: string }> }>(
        apiUrl,
        token,
        "/v1/workspaces"
      );
      printOutput(
        {
          authenticated: true,
          authSource: source,
          apiUrl,
          mode: ws.mode,
          workspaces: ws.workspaces.map((w) => ({
            id: w.id,
            name: w.name,
            slug: w.slug,
          })),
        },
        asJson
      );
      return;
    }
    console.log(CLI_HELP_TEXT);
    return;
  }

  const { apiUrl, token } = resolveRuntimeAuth(explicitApiUrl);

  if (cmd === "projects") {
    const wsRes = await apiRequest<{ workspaces: Array<{ id: string }> }>(
      apiUrl,
      token,
      "/v1/workspaces"
    );
    const activeWs = wsRes.workspaces[0];
    if (!activeWs) throw new Error("No accessible workspace found.");

    const encodedWsId = encodeURIComponent(activeWs.id);

    if (sub === "list") {
      const res = await apiRequest(
        apiUrl,
        token,
        `/v1/workspaces/${encodedWsId}/projects`
      );
      printOutput(res, asJson);
      return;
    }
    if (sub === "create") {
      const name = getStringFlag(flags, "name");
      const domain = getStringFlag(flags, "domain");
      if (!name || !domain) {
        throw new Error("Usage: parrotrank projects create --name <name> --domain <domain>");
      }
      const res = await apiRequest(
        apiUrl,
        token,
        `/v1/workspaces/${encodedWsId}/projects`,
        {
          method: "POST",
          body: JSON.stringify({
            name,
            domain,
            brandName: getStringFlag(flags, "brand") ?? name,
          }),
        }
      );
      printOutput(res, asJson);
      return;
    }
  }

  const projectRef = getStringFlag(flags, "project");
  if (!projectRef) {
    throw new Error("Missing required --project <slug-or-id> flag. Run `parrotrank --help`.");
  }
  const project = await resolveProjectByRef(apiUrl, token, projectRef);
  const encodedProjectId = encodeURIComponent(project.id);

  if (cmd === "visibility") {
    if (sub === "summary") {
      const days = getStringFlag(flags, "days") ?? "30";
      const res = await apiRequest(
        apiUrl,
        token,
        `/v1/projects/${encodedProjectId}/visibility?days=${encodeURIComponent(days)}`
      );
      printOutput(res, asJson);
      return;
    }
    if (sub === "sweep") {
      const res = await apiRequest(
        apiUrl,
        token,
        `/v1/projects/${encodedProjectId}/jobs/sweep`,
        { method: "POST" }
      );
      printOutput(res, asJson);
      return;
    }
  }

  if (cmd === "citations" && sub === "gaps") {
    const qs = new URLSearchParams();
    const src = getStringFlag(flags, "source");
    const minScore = getStringFlag(flags, "min-score") ?? "60";
    if (src) qs.set("sourceType", src);
    qs.set("minScore", minScore);
    const res = await apiRequest(
      apiUrl,
      token,
      `/v1/projects/${encodedProjectId}/citations?${qs.toString()}`
    );
    printOutput(res, asJson);
    return;
  }

  if (cmd === "audit") {
    if (sub === "run") {
      const res = await apiRequest(
        apiUrl,
        token,
        `/v1/projects/${encodedProjectId}/jobs/audit`,
        { method: "POST" }
      );
      printOutput(res, asJson);
      return;
    }
    if (sub === "apply-local") {
      const targetDir = path.resolve(getStringFlag(flags, "target") ?? ".");
      const dryRun = getBoolFlag(flags, "dry-run");
      const res = await apiRequest<{
        audits: Array<{
          score: number;
          suggestedPatches: Array<{ filePath: string; description: string; unifiedDiff: string }>;
        }>;
      }>(apiUrl, token, `/v1/projects/${encodedProjectId}/audits`);
      const latest = res.audits[0];
      if (!latest) throw new Error("No audit found yet. Run `parrotrank audit run` first.");

      const applied: string[] = [];
      for (const patch of latest.suggestedPatches) {
        const dest = resolveSafePatchPath(targetDir, patch.filePath);
        const addedLines = patch.unifiedDiff
          .split("\n")
          .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
          .map((l) => l.slice(1));
        if (!dryRun && addedLines.length > 0) {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, `${addedLines.join("\n")}\n`, "utf8");
        }
        applied.push(patch.filePath);
      }
      printOutput({ dryRun, score: latest.score, targetDir, files: applied }, asJson);
      return;
    }
  }

  if (cmd === "memory") {
    if (sub === "list") {
      const res = await apiRequest(apiUrl, token, `/v1/projects/${encodedProjectId}/memory`);
      printOutput(res, asJson);
      return;
    }
    if (sub === "set") {
      const category = getStringFlag(flags, "category");
      const key = getStringFlag(flags, "key");
      const content = getStringFlag(flags, "content");
      if (!category || !key || !content) {
        throw new Error("Required flags: --category, --key, --content");
      }
      const res = await apiRequest(apiUrl, token, `/v1/projects/${encodedProjectId}/memory`, {
        method: "PUT",
        body: JSON.stringify({ category, key, content, source: "agent" }),
      });
      printOutput(res, asJson);
      return;
    }
  }

  if (cmd === "page" && sub === "generate") {
    const competitorName = getStringFlag(flags, "competitor");
    if (!competitorName) throw new Error("Required flag: --competitor <name>");
    const pageType =
      getStringFlag(flags, "type") === "alternative" ? "alternative" : "comparison";
    const res = await apiRequest(
      apiUrl,
      token,
      `/v1/projects/${encodedProjectId}/jobs/comparison`,
      {
        method: "POST",
        body: JSON.stringify({
          competitorName,
          competitorDomain: getStringFlag(flags, "competitor-domain"),
          pageType,
        }),
      }
    );
    printOutput(res, asJson);
    return;
  }

  if (cmd === "actions") {
    if (sub === "list") {
      const status = getStringFlag(flags, "status");
      const qs = status ? `?status=${encodeURIComponent(status)}` : "";
      const res = await apiRequest(
        apiUrl,
        token,
        `/v1/projects/${encodedProjectId}/actions${qs}`
      );
      printOutput(res, asJson);
      return;
    }
    if ((sub === "approve" || sub === "reject") && arg3) {
      const res = await apiRequest(
        apiUrl,
        token,
        `/v1/projects/${encodedProjectId}/actions/${encodeURIComponent(arg3)}/${sub}`,
        { method: "POST" }
      );
      printOutput(res, asJson);
      return;
    }
  }

  console.log(CLI_HELP_TEXT);
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
