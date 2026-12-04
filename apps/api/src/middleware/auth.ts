import crypto from "node:crypto";
import type { Context, MiddlewareHandler, Next } from "hono";
import {
  and,
  apikey,
  eq,
  getDb,
  member,
  oauthToken,
  projects,
  user,
} from "@parrotrank/db";
import { auth } from "../auth/index.js";

export interface AuthUserContext {
  id: string;
  email: string;
  name: string;
  authMethod: "session" | "api_key" | "oauth";
  workspaceId?: string;
  scopes?: string[];
}

export type AppVariables = {
  authUser: AuthUserContext;
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WORKSPACE_PATH_REGEX = /^\/v1\/workspaces\/([^/]+)(?:\/|$)/;
const PROJECT_PATH_REGEX = /^\/v1\/projects\/([^/]+)(?:\/|$)/;
const READ_METHODS = new Set(["GET", "HEAD"]);
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function parseScopes(raw: string[] | string | null | undefined): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  return Array.from(
    new Set(
      items
        .flatMap((entry) => entry.split(/\s+/))
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

export function hasScope(authUser: AuthUserContext, scope: string): boolean {
  if (authUser.authMethod === "session") {
    return true;
  }
  if (authUser.authMethod === "api_key") {
    if (authUser.scopes === undefined) {
      return true;
    }
    return authUser.scopes.includes(scope);
  }
  // OAuth 2.1 tokens must explicitly hold the requested scope (fail-closed)
  return Array.isArray(authUser.scopes) && authUser.scopes.includes(scope);
}

export async function resolveBearerUser(
  rawToken: string
): Promise<AuthUserContext | null> {
  const hashed = crypto.createHash("sha256").update(rawToken).digest("hex");
  const db = getDb();
  const now = new Date();

  // 1. Check OAuth 2.1 access tokens (CLI OAuth & Remote MCP DCR)
  if (rawToken.startsWith("pr_oat_")) {
    const [tokenRow] = await db
      .select({
        userId: oauthToken.userId,
        workspaceId: oauthToken.workspaceId,
        expiresAt: oauthToken.expiresAt,
        scopes: oauthToken.scopes,
        revokedAt: oauthToken.revokedAt,
        email: user.email,
        name: user.name,
      })
      .from(oauthToken)
      .innerJoin(user, eq(oauthToken.userId, user.id))
      .where(eq(oauthToken.accessTokenHash, hashed))
      .limit(1);

    if (
      tokenRow &&
      tokenRow.revokedAt === null &&
      tokenRow.expiresAt > now
    ) {
      return {
        id: tokenRow.userId,
        email: tokenRow.email,
        name: tokenRow.name,
        authMethod: "oauth",
        workspaceId: tokenRow.workspaceId ?? undefined,
        scopes: parseScopes(tokenRow.scopes),
      };
    }
    return null;
  }

  // 2. Check Workspace API keys (pr_live_...)
  const [keyRecord] = await db
    .select({
      keyId: apikey.id,
      userId: apikey.userId,
      enabled: apikey.enabled,
      expiresAt: apikey.expiresAt,
      metadata: apikey.metadata,
      email: user.email,
      name: user.name,
    })
    .from(apikey)
    .innerJoin(user, eq(apikey.userId, user.id))
    .where(eq(apikey.key, hashed))
    .limit(1);

  if (
    keyRecord &&
    keyRecord.enabled !== false &&
    (!keyRecord.expiresAt || keyRecord.expiresAt > now)
  ) {
    let workspaceId: string | undefined;
    if (keyRecord.metadata) {
      try {
        const meta = JSON.parse(keyRecord.metadata) as { workspaceId?: string };
        workspaceId = meta.workspaceId;
      } catch {
        workspaceId = undefined;
      }
    }
    return {
      id: keyRecord.userId,
      email: keyRecord.email,
      name: keyRecord.name,
      authMethod: "api_key",
      workspaceId,
    };
  }

  return null;
}

export async function requireAuth(
  c: Context<{ Variables: AppVariables }>,
  next: Next
) {
  if (c.get("authUser")) {
    await next();
    return;
  }

  const authHeader = c.req.header("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const rawToken = authHeader.slice(7).trim();
    const resolved = await resolveBearerUser(rawToken);
    if (resolved) {
      c.set("authUser", resolved);
      await next();
      return;
    }
    return c.json({ error: "Invalid or expired bearer token" }, 401);
  }

  const sessionResult = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!sessionResult?.user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("authUser", {
    id: sessionResult.user.id,
    email: sessionResult.user.email,
    name: sessionResult.user.name,
    authMethod: "session",
  });

  await next();
}

export interface EnforceBearerScopeOptions {
  lookupProjectWorkspaceId?: (projectId: string) => Promise<string | null>;
}

async function defaultLookupProjectWorkspaceId(
  projectId: string
): Promise<string | null> {
  const db = getDb();
  const [row] = await db
    .select({ workspaceId: projects.workspaceId })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  return row?.workspaceId ?? null;
}

/**
 * Enforces OAuth 2.1 read/write scopes and workspace-level isolation for scoped Bearer tokens
 * on REST API v1 routes. Must run after requireAuth.
 */
export function enforceBearerScope(
  options?: EnforceBearerScopeOptions
): MiddlewareHandler<{ Variables: AppVariables }> {
  const lookupProjectWorkspaceId =
    options?.lookupProjectWorkspaceId ?? defaultLookupProjectWorkspaceId;

  return async (c, next) => {
    const authUser = c.get("authUser");
    if (!authUser) {
      await next();
      return;
    }

    // 1. Enforce OAuth 2.1 HTTP method scopes
    if (authUser.authMethod === "oauth") {
      const method = c.req.method.toUpperCase();
      if (READ_METHODS.has(method) && !hasScope(authUser, "read")) {
        return c.json(
          { error: "Insufficient OAuth scope: 'read' scope required" },
          403
        );
      }
      if (WRITE_METHODS.has(method) && !hasScope(authUser, "write")) {
        return c.json(
          { error: "Insufficient OAuth scope: 'write' scope required" },
          403
        );
      }
    }

    // 2. Enforce workspace-pinned token isolation across /v1/workspaces/:workspaceId and /v1/projects/:projectId
    if (authUser.workspaceId) {
      const pathname = c.req.path;
      const wsMatch = WORKSPACE_PATH_REGEX.exec(pathname);
      if (wsMatch?.[1]) {
        let requestedWsId = wsMatch[1];
        try {
          requestedWsId = decodeURIComponent(requestedWsId);
        } catch {
          // Keep raw segment if malformed percent-encoding
        }
        if (requestedWsId !== authUser.workspaceId) {
          return c.json(
            { error: "Token is not authorized for this workspace" },
            403
          );
        }
      }

      const projMatch = PROJECT_PATH_REGEX.exec(pathname);
      if (projMatch?.[1] && UUID_REGEX.test(projMatch[1])) {
        const projectWorkspaceId = await lookupProjectWorkspaceId(projMatch[1]);
        if (
          projectWorkspaceId !== null &&
          projectWorkspaceId !== authUser.workspaceId
        ) {
          return c.json(
            { error: "Token is not authorized for this workspace" },
            403
          );
        }
      }
    }

    await next();
  };
}

export async function assertWorkspaceMember(
  userId: string,
  workspaceId: string
): Promise<{ role: string } | null> {
  const db = getDb();
  const [membership] = await db
    .select({ role: member.role })
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, workspaceId))
    )
    .limit(1);
  return membership ?? null;
}
