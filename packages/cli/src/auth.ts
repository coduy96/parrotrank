import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DEFAULT_API_URL, validateApiUrl } from "./safety.js";

export { DEFAULT_API_URL, validateApiUrl };

export interface StoredCredentials {
  apiUrl: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
}

export function getCredentialsPath(
  configDir = process.env.PARROTRANK_CONFIG_DIR ??
    path.join(os.homedir(), ".config", "parrotrank")
): string {
  return path.join(configDir, "credentials.json");
}

export function loadCredentials(configDir?: string): StoredCredentials | null {
  const file = getCredentialsPath(configDir);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as StoredCredentials;
  } catch {
    return null;
  }
}

export function saveCredentials(
  creds: StoredCredentials,
  configDir?: string
): string {
  const file = getCredentialsPath(configDir);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify(creds, null, 2), { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  return file;
}

export function clearCredentials(configDir?: string): boolean {
  const file = getCredentialsPath(configDir);
  if (!fs.existsSync(file)) return false;
  fs.unlinkSync(file);
  return true;
}

export function generatePkcePair(): { verifier: string; challenge: string } {
  const verifier = crypto
    .randomBytes(32)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  const challenge = crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return { verifier, challenge };
}

/**
 * Best-effort remote OAuth token revocation before clearing local credentials.
 */
export async function revokeStoredCredentials(
  stored: StoredCredentials | null,
  fetchImpl: typeof fetch = fetch
): Promise<boolean> {
  if (!stored?.accessToken || !stored?.apiUrl) return false;
  try {
    const apiUrl = validateApiUrl(stored.apiUrl);
    const res = await fetchImpl(`${apiUrl}/oauth/revoke`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${stored.accessToken}`,
      },
      body: JSON.stringify({
        token: stored.accessToken,
        ...(stored.refreshToken ? { refresh_token: stored.refreshToken } : {}),
      }),
      signal:
        typeof AbortSignal !== "undefined" &&
        typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(5_000)
          : undefined,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function resolveRuntimeAuth(
  explicitApiUrl?: string,
  configDir?: string
): {
  apiUrl: string;
  token: string;
  source: "env" | "oauth";
} {
  const envKey = process.env.PARROTRANK_API_KEY?.trim();
  const stored = loadCredentials(configDir);
  const rawApiUrl =
    explicitApiUrl ??
    process.env.PARROTRANK_API_URL ??
    stored?.apiUrl ??
    DEFAULT_API_URL;
  const apiUrl = validateApiUrl(rawApiUrl);

  if (envKey) {
    return { apiUrl, token: envKey, source: "env" };
  }
  if (stored?.accessToken) {
    const storedApiUrl = validateApiUrl(stored.apiUrl);
    const requestedOrigin = new URL(apiUrl).origin;
    const storedOrigin = new URL(storedApiUrl).origin;
    if (requestedOrigin !== storedOrigin) {
      throw new Error(
        `Refusing to send stored OAuth token to mismatched API origin (${requestedOrigin} !== ${storedOrigin}). Run 'parrotrank auth login --api-url ${apiUrl}' or set PARROTRANK_API_KEY.`
      );
    }
    return { apiUrl, token: stored.accessToken, source: "oauth" };
  }
  throw new Error(
    "Not authenticated. Run `parrotrank auth login` or set PARROTRANK_API_KEY in your environment."
  );
}
