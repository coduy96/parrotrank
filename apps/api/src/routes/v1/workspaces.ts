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
  workspaceBilling,
  workspaceSecrets,
} from "@parrotrank/db";
import {
  assertWorkspaceMember,
  requireAuth,
  type AppVariables,
} from "../../middleware/auth.js";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(64).optional(),
});

const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
});

export const workspacesRoutes = new Hono<{ Variables: AppVariables }>();

workspacesRoutes.use("*", requireAuth);

workspacesRoutes.get("/", async (c) => {
  const authUser = c.get("authUser");
  const db = getDb();
  const mode = getParrotRankMode();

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
    .where(eq(member.userId, authUser.id));

  // Auto-bootstrap a default personal workspace on first sign-in
  if (rows.length === 0) {
    const workspaceId = crypto.randomUUID();
    const baseSlug = slugify(authUser.name || authUser.email.split("@")[0] || "workspace");
    const uniqueSlug = `${baseSlug || "workspace"}-${crypto.randomBytes(2).toString("hex")}`;
    const defaultTier: PlanTier = isCloudMode() ? "starter" : "self_hosted";
    const defaultStatus = isCloudMode() ? "trialing" : "active";

    await db.transaction(async (tx) => {
      await tx.insert(organization).values({
        id: workspaceId,
        name: `${authUser.name || "Personal"} Workspace`,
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
      });
    });

    rows = [
      {
        id: workspaceId,
        name: `${authUser.name || "Personal"} Workspace`,
        slug: uniqueSlug,
        role: "owner",
        createdAt: new Date(),
        planTier: defaultTier,
        billingStatus: defaultStatus,
        trialEndsAt: null,
        burstCreditsBalance: 0,
      },
    ];
  }

  return c.json({
    mode,
    workspaces: rows.map((row) => {
      const tier = (row.planTier ??
        (isCloudMode() ? "starter" : "self_hosted")) as PlanTier;
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        role: row.role,
        createdAt: row.createdAt,
        billing: {
          planTier: tier,
          status: row.billingStatus ?? "active",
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
  const body = await c.req.json().catch(() => null);
  const parsed = createWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const db = getDb();
  const workspaceId = crypto.randomUUID();
  const slug =
    parsed.data.slug
      ? slugify(parsed.data.slug)
      : `${slugify(parsed.data.name)}-${crypto.randomBytes(2).toString("hex")}`;
  const defaultTier: PlanTier = isCloudMode() ? "starter" : "self_hosted";

  await db.transaction(async (tx) => {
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
      status: isCloudMode() ? "trialing" : "active",
    });
  });

  return c.json(
    {
      workspace: {
        id: workspaceId,
        name: parsed.data.name,
        slug,
        planTier: defaultTier,
      },
    },
    201
  );
});

workspacesRoutes.get("/:workspaceId/secrets", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) return c.json({ error: "Forbidden" }, 403);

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
    const hasEnvFallback = Boolean(process.env[meta.envVar]);
    return {
      ...meta,
      configured: Boolean(row?.isActive) || hasEnvFallback,
      source: row?.isActive ? "workspace" : hasEnvFallback ? "env" : "none",
      keyPreview: row?.keyPreview ?? (hasEnvFallback ? "Configured via .env" : null),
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
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = upsertSecretSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const { encryptedKey, iv } = encryptSecret(parsed.data.apiKey);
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
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return c.json({ error: "Forbidden" }, 403);
  }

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
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const db = getDb();
  const keys = await db
    .select({
      id: apikey.id,
      name: apikey.name,
      prefix: apikey.prefix,
      start: apikey.start,
      enabled: apikey.enabled,
      createdAt: apikey.createdAt,
      lastRequest: apikey.lastRequest,
    })
    .from(apikey)
    .where(eq(apikey.userId, authUser.id));

  return c.json({ apiKeys: keys });
});

workspacesRoutes.post("/:workspaceId/api-keys", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const body = await c.req.json().catch(() => null);
  const parsed = createApiKeySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const rawKey = `pr_live_${crypto.randomBytes(24).toString("hex")}`;
  const hash = crypto.createHash("sha256").update(rawKey).digest("hex");
  const id = crypto.randomUUID();
  const db = getDb();

  await db.insert(apikey).values({
    id,
    name: parsed.data.name,
    prefix: "pr_live_",
    start: rawKey.slice(0, 14),
    key: hash,
    userId: authUser.id,
    enabled: true,
    metadata: JSON.stringify({ workspaceId }),
  });

  return c.json(
    {
      apiKey: {
        id,
        name: parsed.data.name,
        token: rawKey,
        start: rawKey.slice(0, 14),
      },
    },
    201
  );
});
