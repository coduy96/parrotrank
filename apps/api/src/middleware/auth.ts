import crypto from "node:crypto";
import type { Context, Next } from "hono";
import { and, apikey, eq, getDb, member, oauthToken, user } from "@parrotrank/db";
import { auth } from "../auth/index.js";

export interface AuthUserContext {
  id: string;
  email: string;
  name: string;
  authMethod: "session" | "api_key" | "oauth";
  workspaceId?: string;
}

export type AppVariables = {
  authUser: AuthUserContext;
};

export async function resolveBearerUser(
  rawToken: string
): Promise<AuthUserContext | null> {
  const hashed = crypto.createHash("sha256").update(rawToken).digest("hex");
  const db = getDb();

  // 1. Check OAuth 2.1 access tokens (CLI OAuth & Remote MCP DCR)
  if (rawToken.startsWith("pr_oat_")) {
    const [tokenRow] = await db
      .select({
        userId: oauthToken.userId,
        workspaceId: oauthToken.workspaceId,
        expiresAt: oauthToken.expiresAt,
        email: user.email,
        name: user.name,
      })
      .from(oauthToken)
      .innerJoin(user, eq(oauthToken.userId, user.id))
      .where(eq(oauthToken.accessTokenHash, hashed))
      .limit(1);

    if (tokenRow && tokenRow.expiresAt > new Date()) {
      return {
        id: tokenRow.userId,
        email: tokenRow.email,
        name: tokenRow.name,
        authMethod: "oauth",
        workspaceId: tokenRow.workspaceId ?? undefined,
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
    (!keyRecord.expiresAt || keyRecord.expiresAt > new Date())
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
