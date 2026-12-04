export const DEFAULT_PARROTRANK_BASE_URL = "https://parrotrank.com";

export function normalizeParrotRankBaseUrl(raw: string): string {
  const trimmed = (raw || DEFAULT_PARROTRANK_BASE_URL).trim();
  if (!trimmed || /[\r\n\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new Error("Invalid ParrotRank Base URL.");
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid ParrotRank Base URL: ${trimmed}`);
  }
  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    !parsed.hostname
  ) {
    throw new Error(
      `Invalid ParrotRank Base URL '${trimmed}': protocol must be http: or https:`
    );
  }
  return trimmed.replace(/\/+$/, "");
}

export function encodeProjectId(raw: unknown): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    throw new Error("ParrotRank node requires a non-empty projectId.");
  }
  return encodeURIComponent(trimmed);
}

export function createFetchTimeoutSignal(ms = 15_000): AbortSignal | undefined {
  if (
    typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
  ) {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}
