import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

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

export function resolveRuntimeAuth(explicitApiUrl?: string): {
  apiUrl: string;
  token: string;
  source: "env" | "oauth";
} {
  const envKey = process.env.PARROTRANK_API_KEY?.trim();
  const stored = loadCredentials();
  const apiUrl = (
    explicitApiUrl ??
    process.env.PARROTRANK_API_URL ??
    stored?.apiUrl ??
    "https://api.parrotrank.com"
  ).replace(/\/+$/, "");

  if (envKey) {
    return { apiUrl, token: envKey, source: "env" };
  }
  if (stored?.accessToken) {
    return { apiUrl, token: stored.accessToken, source: "oauth" };
  }
  throw new Error(
    "Not authenticated. Run `parrotrank auth login` or set PARROTRANK_API_KEY in your environment."
  );
}
