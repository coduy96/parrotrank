import crypto from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import {
  getParrotRankMode,
  getPlanLimits,
  isCloudMode,
  PROVIDER_KEYS,
  PROVIDER_METADATA,
  slugify,
  upsertSecretSchema,
  type PlanTier,
} from "@parrotrank/core";
import {
  and,
  apikey,
  encryptSecret,
  eq,
  getDb,
  maskSecret,
  member,
  organization,
  sql,
  workspaceBilling,
  workspaceSecrets,
} from "@parrotrank/db";
import { requireAuth, type AppVariables } from "../../middleware/auth.js";
import { authorizeWorkspaceAccess, isValidUuid } from "./guards.js";

const CLOUD_MAX_FREE_WORKSPACES_PER_USER = 1;
const CLOUD_MAX_TOTAL_WORKSPACES_PER_USER = 5;
const DEFAULT_API_KEY_TTL_DAYS = 90;

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(64).optional(),
});

const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});

export function parseApiKeyWorkspaceId(
  rawMetadata: string | null | undefined
): string | null {
  if (!rawMetadata) return null;
  try {
    const parsed = JSON.parse(rawMetadata) as { workspaceId?: unknown };
    return typeof parsed.workspaceId === "string" ? parsed.workspaceId : null;
  } catch {
    return null;
  }
}

export const workspacesRoutes = new Hono<{ Variables: AppVariables }>();

workspacesRoutes.use("*", requireAuth);

workspacesRoutes.get("/", async (c) => {
  const authUser = c.get("authUser");
  const db = getDb();
  const mode = getParrotRankMode();
  const cloud = isCloudMode();

  const whereClause = authUser.workspaceId
    ? and(
        eq(member.userId, authUser.id),
        eq(member.organizationId, authUser.workspaceId)
      )
    : eq(member.userId, authUser.id);

  let rows = await db
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      role: member.role,
      createdAt: organization.createdAt,
      planTier: workspaceBilling.planTier,
      billingStatus: workspaceBilling.status,
      trialEndsAt: workspaceBilling.trialEndsAt,
      burstCreditsBalance: workspaceBilling.burstCreditsBalance,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .leftJoin(
      workspaceBilling,
      eq(workspaceBilling.workspaceId, organization.id)
    )
    .where(whereClause);

  // Auto-bootstrap a default personal workspace on first sign-in (never for workspace-scoped tokens)
  if (rows.length === 0 && !authUser.workspaceId) {
    const defaultTier: PlanTier = cloud ? "free" : "self_hosted";
    const defaultStatus = cloud ? "free" : "active";

    rows = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`ws_create:${authUser.id}`}))`
      );

      const existing = await tx
        .select({
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          role: member.role,
          createdAt: organization.createdAt,
          planTier: workspaceBilling.planTier,
          billingStatus: workspaceBilling.status,
          trialEndsAt: workspaceBilling.trialEndsAt,
          burstCreditsBalance: workspaceBilling.burstCreditsBalance,
        })
        .from(member)
        .innerJoin(organization, eq(member.organizationId, organization.id))
        .leftJoin(
          workspaceBilling,
          eq(workspaceBilling.workspaceId, organization.id)
        )
        .where(eq(member.userId, authUser.id));

      if (existing.length > 0) {
        return existing;
      }

      const workspaceId = crypto.randomUUID();
      const baseSlug = slugify(
        authUser.name || authUser.email.split("@")[0] || "workspace"
      );
      const uniqueSlug = `${baseSlug || "workspace"}-${crypto.randomBytes(2).toString("hex")}`;
      const wsName = `${authUser.name || "Personal"} Workspace`;

      await tx.insert(organization).values({
        id: workspaceId,
        name: wsName,
        slug: uniqueSlug,
      });
      await tx.insert(member).values({
        id: crypto.randomUUID(),
        organizationId: workspaceId,
        userId: authUser.id,
        role: "owner",
      });
      await tx.insert(workspaceBilling).values({
        workspaceId,
        planTier: defaultTier,
        status: defaultStatus,
        trialEndsAt: null,
      });

      return [
        {
          id: workspaceId,
          name: wsName,
          slug: uniqueSlug,
          role: "owner",
          createdAt: new Date(),
          planTier: defaultTier,
          billingStatus: defaultStatus,
          trialEndsAt: null,
          burstCreditsBalance: 0,
        },
      ];
    });
  }

  return c.json({
    mode,
    workspaces: rows.map((row) => {
      const tier = (row.planTier ??
        (cloud ? "free" : "self_hosted")) as PlanTier;
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        role: row.role,
        createdAt: row.createdAt,
        billing: {
          planTier: tier,
          status: row.billingStatus ?? (cloud ? "free" : "active"),
          trialEndsAt: row.trialEndsAt,
          burstCreditsBalance: row.burstCreditsBalance ?? 0,
          limits: getPlanLimits(tier),
        },
      };
    }),
  });
});

workspacesRoutes.post("/", async (c) => {
  const authUser = c.get("authUser");
  if (authUser.workspaceId) {
    return c.json(
      {
        error:
          "Token is scoped to a single workspace and cannot create new workspaces.",
      },
      403
    );
  }

  const body = await c.req.json().catch(() => null);
  const parsed = createWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const db = getDb();
  const cloud = isCloudMode();
  const workspaceId = crypto.randomUUID();
  const slug = parsed.data.slug
    ? slugify(parsed.data.slug)
    : `${slugify(parsed.data.name)}-${crypto.randomBytes(2).toString("hex")}`;
  const defaultTier: PlanTier = cloud ? "free" : "self_hosted";
  const defaultStatus = cloud ? "free" : "active";

  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`ws_create:${authUser.id}`}))`
    );

    if (cloud) {
      const existing = await tx
        .select({
          workspaceId: member.organizationId,
          planTier: workspaceBilling.planTier,
          status: workspaceBilling.status,
        })
        .from(member)
        .leftJoin(
          workspaceBilling,
          eq(workspaceBilling.workspaceId, member.organizationId)
        )
        .where(eq(member.userId, authUser.id));

      if (existing.length >= CLOUD_MAX_TOTAL_WORKSPACES_PER_USER) {
        return {
          ok: false as const,
          status: 403 as const,
          error: `Account limit reached (maximum ${CLOUD_MAX_TOTAL_WORKSPACES_PER_USER} workspaces per account in Cloud mode).`,
        };
      }

      const freeWorkspaces = existing.filter(
        (w) => !w.planTier || w.planTier === "free" || w.status === "free"
      );
      if (freeWorkspaces.length >= CLOUD_MAX_FREE_WORKSPACES_PER_USER) {
        return {
          ok: false as const,
          status: 402 as const,
          error:
            "You already have a Free workspace in Cloud mode. Upgrade your existing workspace before creating another.",
        };
      }
    }

    await tx.insert(organization).values({
      id: workspaceId,
      name: parsed.data.name,
      slug,
    });
    await tx.insert(member).values({
      id: crypto.randomUUID(),
      organizationId: workspaceId,
      userId: authUser.id,
      role: "owner",
    });
    await tx.insert(workspaceBilling).values({
      workspaceId,
      planTier: defaultTier,
      status: defaultStatus,
      trialEndsAt: null,
    });

    return { ok: true as const };
  });

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  return c.json(
    {
      workspace: {
        id: workspaceId,
        name: parsed.data.name,
        slug,
        planTier: defaultTier,
        status: defaultStatus,
      },
    },
    201
  );
});

workspacesRoutes.get("/:workspaceId/secrets", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const access = await authorizeWorkspaceAccess(authUser, workspaceId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const db = getDb();
  const stored = await db
    .select({
      provider: workspaceSecrets.provider,
      keyPreview: workspaceSecrets.keyPreview,
      isActive: workspaceSecrets.isActive,
      updatedAt: workspaceSecrets.updatedAt,
    })
    .from(workspaceSecrets)
    .where(eq(workspaceSecrets.workspaceId, workspaceId));

  const storedMap = new Map(stored.map((s) => [s.provider, s]));

  const providers = PROVIDER_KEYS.map((providerKey) => {
    const meta = PROVIDER_METADATA[providerKey];
    const row = storedMap.get(providerKey);
    const hasEnvFallback = !isCloudMode() && Boolean(process.env[meta.envVar]);
    return {
      ...meta,
      configured: Boolean(row?.isActive) || hasEnvFallback,
      source: row?.isActive ? "workspace" : hasEnvFallback ? "env" : "none",
      keyPreview:
        row?.keyPreview ?? (hasEnvFallback ? "Configured via .env" : null),
      updatedAt: row?.updatedAt ?? null,
    };
  });

  return c.json({
    mode: getParrotRankMode(),
    providers,
  });
});

workspacesRoutes.put("/:workspaceId/secrets", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const access = await authorizeWorkspaceAccess(authUser, workspaceId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const body = await c.req.json().catch(() => null);
  const parsed = upsertSecretSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const { encryptedKey, iv } = encryptSecret(parsed.data.apiKey, {
    aad: `${workspaceId}:${parsed.data.provider}`,
  });
  const keyPreview = maskSecret(parsed.data.apiKey);
  const db = getDb();

  await db
    .insert(workspaceSecrets)
    .values({
      workspaceId,
      provider: parsed.data.provider,
      encryptedKey,
      iv,
      keyPreview,
      isActive: true,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [workspaceSecrets.workspaceId, workspaceSecrets.provider],
      set: {
        encryptedKey,
        iv,
        keyPreview,
        isActive: true,
        updatedAt: new Date(),
      },
    });

  return c.json({
    provider: parsed.data.provider,
    keyPreview,
    configured: true,
  });
});

workspacesRoutes.delete("/:workspaceId/secrets/:provider", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const provider = c.req.param("provider");
  const access = await authorizeWorkspaceAccess(authUser, workspaceId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const db = getDb();
  await db
    .delete(workspaceSecrets)
    .where(
      and(
        eq(workspaceSecrets.workspaceId, workspaceId),
        eq(workspaceSecrets.provider, provider)
      )
    );

  return c.json({ deleted: true, provider });
});

workspacesRoutes.get("/:workspaceId/api-keys", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const access = await authorizeWorkspaceAccess(authUser, workspaceId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const db = getDb();
  const rawKeys = await db
    .select({
      id: apikey.id,
      name: apikey.name,
      prefix: apikey.prefix,
      start: apikey.start,
      enabled: apikey.enabled,
      createdAt: apikey.createdAt,
      lastRequest: apikey.lastRequest,
      expiresAt: apikey.expiresAt,
      metadata: apikey.metadata,
    })
    .from(apikey)
    .where(eq(apikey.userId, authUser.id));

  // Filter strictly to keys belonging to this workspaceId
  const keys = rawKeys
    .filter((row) => parseApiKeyWorkspaceId(row.metadata) === workspaceId)
    .map(({ metadata: _meta, ...safe }) => safe);

  return c.json({ apiKeys: keys });
});

workspacesRoutes.post("/:workspaceId/api-keys", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const access = await authorizeWorkspaceAccess(authUser, workspaceId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const body = await c.req.json().catch(() => null);
  const parsed = createApiKeySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const rawKey = `pr_live_${crypto.randomBytes(24).toString("hex")}`;
  const hash = crypto.createHash("sha256").update(rawKey).digest("hex");
  const id = crypto.randomUUID();
  const ttlDays = parsed.data.expiresInDays ?? DEFAULT_API_KEY_TTL_DAYS;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
  const db = getDb();

  await db.insert(apikey).values({
    id,
    name: parsed.data.name,
    prefix: "pr_live_",
    start: rawKey.slice(0, 14),
    key: hash,
    userId: authUser.id,
    enabled: true,
    expiresAt,
    metadata: JSON.stringify({ workspaceId }),
  });

  return c.json(
    {
      apiKey: {
        id,
        name: parsed.data.name,
        token: rawKey,
        start: rawKey.slice(0, 14),
        expiresAt,
      },
    },
    201
  );
});

workspacesRoutes.delete("/:workspaceId/api-keys/:keyId", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const keyId = c.req.param("keyId");
  const access = await authorizeWorkspaceAccess(authUser, workspaceId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  if (!isValidUuid(keyId)) {
    return c.json({ error: "Invalid keyId format" }, 400);
  }

  const db = getDb();
  const [existing] = await db
    .select({
      id: apikey.id,
      userId: apikey.userId,
      metadata: apikey.metadata,
    })
    .from(apikey)
    .where(eq(apikey.id, keyId))
    .limit(1);

  if (!existing || parseApiKeyWorkspaceId(existing.metadata) !== workspaceId) {
    return c.json({ error: "API key not found" }, 404);
  }

  if (existing.userId !== authUser.id && access.membership.role !== "owner") {
    return c.json(
      { error: "Only the key owner or workspace owner can revoke this key" },
      403
    );
  }

  await db.delete(apikey).where(eq(apikey.id, keyId));

  return c.json({ deleted: true, id: keyId });
});
