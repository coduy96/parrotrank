import fs from "node:fs";
import path from "node:path";

export const DEFAULT_API_URL = "https://parrotrank.com";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function isLoopbackHostname(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

/**
 * Validates and normalizes a ParrotRank API base URL.
 * Requires `https://` except for explicit loopback (`http://localhost`, `http://127.0.0.1`, `http://[::1]`).
 */
export function validateApiUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || /[\r\n\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new Error("Invalid API URL.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid API URL: ${trimmed}`);
  }

  if (parsed.username || parsed.password) {
    throw new Error("API URL must not contain embedded credentials.");
  }
  if (parsed.search || parsed.hash) {
    throw new Error("API URL must not contain query parameters or fragments.");
  }

  if (parsed.protocol === "https:") {
    if (!parsed.hostname) {
      throw new Error(`Invalid API URL: ${trimmed}`);
    }
    return trimmed.replace(/\/+$/, "");
  }

  if (parsed.protocol === "http:" && isLoopbackHostname(parsed.hostname)) {
    return trimmed.replace(/\/+$/, "");
  }

  throw new Error(
    `Refusing insecure API URL '${trimmed}': use https:// (http:// is only allowed for localhost, 127.0.0.1, or [::1]).`
  );
}

/**
 * Validates a URL before passing it to the OS browser launcher.
 * Allows ONLY `https:` or loopback `http:` without control characters.
 */
export function isAllowedBrowserUrl(raw: string): boolean {
  if (!raw || raw !== raw.trim() || /[\r\n\u0000-\u001f\u007f]/.test(raw)) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  if (parsed.protocol === "https:") return parsed.hostname.length > 0;
  if (parsed.protocol === "http:") return isLoopbackHostname(parsed.hostname);
  return false;
}

/**
 * Builds a shell-free command + argument array for opening a validated URL in the user's browser.
 * On Windows, uses `rundll32 url.dll,FileProtocolHandler <url>` instead of `cmd /c start` to avoid
 * `cmd.exe` metacharacter injection (`&`, `|`, `^`, `%VAR%`).
 */
export function buildOpenBrowserCommand(
  url: string,
  platform: NodeJS.Platform = process.platform
): { cmd: string; args: string[] } {
  if (!isAllowedBrowserUrl(url)) {
    throw new Error(
      `Refusing to open disallowed URL scheme in browser: ${url}`
    );
  }
  if (platform === "win32") {
    return {
      cmd: "rundll32",
      args: ["url.dll,FileProtocolHandler", url],
    };
  }
  if (platform === "darwin") {
    return { cmd: "open", args: [url] };
  }
  return { cmd: "xdg-open", args: [url] };
}

/**
 * Safely resolves a server-supplied patch `filePath` inside `targetDir`,
 * blocking absolute paths, `..` traversal, Windows drive prefixes, null bytes,
 * and symlink escapes outside `targetDir`.
 */
export function resolveSafePatchPath(
  targetDir: string,
  filePath: string
): string {
  if (!filePath || typeof filePath !== "string") {
    throw new Error("Refusing empty patch filePath.");
  }
  if (filePath.includes("\0")) {
    throw new Error(`Refusing unsafe patch path containing null byte: ${filePath}`);
  }
  if (
    filePath.startsWith("/") ||
    filePath.startsWith("\\") ||
    /^[a-zA-Z]:/.test(filePath) ||
    path.isAbsolute(filePath)
  ) {
    throw new Error(`Refusing absolute patch path: ${filePath}`);
  }

  const segments = filePath.split(/[/\\]+/);
  if (segments.some((seg) => seg === "..")) {
    throw new Error(
      `Refusing patch path with parent directory traversal: ${filePath}`
    );
  }

  const resolvedRoot = path.resolve(targetDir);
  const resolvedDest = path.resolve(resolvedRoot, filePath);
  const rootPrefix = resolvedRoot.endsWith(path.sep)
    ? resolvedRoot
    : `${resolvedRoot}${path.sep}`;

  if (!resolvedDest.startsWith(rootPrefix)) {
    throw new Error(
      `Refusing unsafe patch path outside target directory: ${filePath}`
    );
  }

  // Defend against symlinks inside targetDir that point outside targetDir.
  const realRoot = fs.existsSync(resolvedRoot)
    ? fs.realpathSync(resolvedRoot)
    : resolvedRoot;
  const realRootPrefix = realRoot.endsWith(path.sep)
    ? realRoot
    : `${realRoot}${path.sep}`;

  let cursor = resolvedDest;
  while (cursor !== resolvedRoot && cursor !== path.dirname(cursor)) {
    if (fs.existsSync(cursor)) {
      const realCursor = fs.realpathSync(cursor);
      if (realCursor !== realRoot && !realCursor.startsWith(realRootPrefix)) {
        throw new Error(
          `Refusing patch path that escapes target directory via symlink: ${filePath}`
        );
      }
      break;
    }
    cursor = path.dirname(cursor);
  }

  return resolvedDest;
}
