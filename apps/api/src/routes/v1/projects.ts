import crypto from "node:crypto";
import { Hono, type Context } from "hono";
import {
  createProjectSchema,
  createPromptSchema,
  isCloudMode,
  slugify,
  upsertMemorySchema,
  WORKFLOW_QUEUES,
} from "@parrotrank/core";
import {
  actionQueue,
  and,
  assertCloudEntitlement,
  assertSpendWithinCap,
  botEvents,
  brandMemory,
  citationSources,
  count,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  projects,
  sql,
  technicalAudits,
  trackedPrompts,
  visibilityChecks,
  workflowRuns,
} from "@parrotrank/db";
import { requireAuth, type AppVariables } from "../../middleware/auth.js";
import { enqueueWorkflowJob } from "../../queue/boss.js";
import {
  authorizeProjectAccess,
  authorizeWorkspaceAccess,
  billingErrorStatus,
  isValidUuid,
  redactProjectForRole,
} from "./guards.js";

export const MAX_BRAND_MEMORY_ROWS_PER_PROJECT = 30;
export const MANUAL_SWEEP_COOLDOWN_MS = 15 * 60 * 1000;

export const projectsRoutes = new Hono<{ Variables: AppVariables }>();

projectsRoutes.use("*", requireAuth);

projectsRoutes.get("/workspaces/:workspaceId/projects", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const access = await authorizeWorkspaceAccess(authUser, workspaceId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const db = getDb();
  const list = await db
    .select()
    .from(projects)
    .where(eq(projects.workspaceId, workspaceId))
    .orderBy(desc(projects.createdAt));

  return c.json({
    projects: list.map((p) => redactProjectForRole(p, access.membership.role)),
  });
});

projectsRoutes.post("/workspaces/:workspaceId/projects", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const access = await authorizeWorkspaceAccess(authUser, workspaceId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const body = await c.req.json().catch(() => null);
  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const db = getDb();

  const entitlement = await assertCloudEntitlement(
    workspaceId,
    "create_project"
  );
  if (!entitlement.allowed) {
    return c.json(
      {
        error:
          entitlement.reason ?? "Workspace billing does not permit new projects.",
        code: entitlement.code,
      },
      billingErrorStatus(entitlement.code)
    );
  }

  const baseSlug = parsed.data.slug ?? slugify(parsed.data.name);
  const slug = `${baseSlug || "project"}-${crypto.randomBytes(2).toString("hex")}`;
  const edgeIngestToken = `pr_edge_${crypto.randomBytes(20).toString("hex")}`;

  const starterLlmsTxt = [
    `# ${parsed.data.brandName}`,
    "",
    `> Official AI-readable summary for ${parsed.data.domain}, managed by ParrotRank.`,
    "",
    `## Primary Website`,
    `- https://${parsed.data.domain}`,
    "",
    `## Key Documentation`,
    `- https://${parsed.data.domain}/docs`,
  ].join("\n");

  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`proj_create:${workspaceId}`}))`
    );

    if (isCloudMode()) {
      const [existing] = await tx
        .select({ total: count() })
        .from(projects)
        .where(eq(projects.workspaceId, workspaceId));

      if ((existing?.total ?? 0) >= entitlement.limits.maxDomains) {
        return {
          ok: false as const,
          status: 402 as const,
          error: `Plan limit reached (${entitlement.limits.maxDomains} domain(s) on ${entitlement.limits.label}). Upgrade to add more domains.`,
        };
      }
    }

    const [created] = await tx
      .insert(projects)
      .values({
        workspaceId,
        name: parsed.data.name,
        slug,
        domain: parsed.data.domain,
        brandName: parsed.data.brandName,
        brandAliases: parsed.data.brandAliases,
        competitors: parsed.data.competitors,
        githubRepo: parsed.data.githubRepo,
        llmsTxtContent: starterLlmsTxt,
        edgeIngestToken,
      })
      .returning();

    return { ok: true as const, project: created! };
  });

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  return c.json(
    {
      project: redactProjectForRole(result.project, access.membership.role),
    },
    201
  );
});

projectsRoutes.get("/projects/:projectId", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const db = getDb();

  const [
    prompts,
    recentChecks,
    topCitations,
    latestAudits,
    pendingActions,
    recentBotEvents,
    runs,
  ] = await Promise.all([
    db
      .select()
      .from(trackedPrompts)
      .where(eq(trackedPrompts.projectId, projectId))
      .orderBy(desc(trackedPrompts.createdAt)),
    db
      .select()
      .from(visibilityChecks)
      .where(eq(visibilityChecks.projectId, projectId))
      .orderBy(desc(visibilityChecks.checkedAt))
      .limit(30),
    db
      .select()
      .from(citationSources)
      .where(eq(citationSources.projectId, projectId))
      .orderBy(desc(citationSources.opportunityScore))
      .limit(20),
    db
      .select()
      .from(technicalAudits)
      .where(eq(technicalAudits.projectId, projectId))
      .orderBy(desc(technicalAudits.createdAt))
      .limit(1),
    db
      .select()
      .from(actionQueue)
      .where(
        and(
          eq(actionQueue.projectId, projectId),
          eq(actionQueue.status, "pending_approval")
        )
      )
      .orderBy(desc(actionQueue.createdAt)),
    db
      .select()
      .from(botEvents)
      .where(eq(botEvents.projectId, projectId))
      .orderBy(desc(botEvents.createdAt))
      .limit(25),
    db
      .select()
      .from(workflowRuns)
      .where(eq(workflowRuns.projectId, projectId))
      .orderBy(desc(workflowRuns.createdAt))
      .limit(10),
  ]);

  return c.json({
    project: redactProjectForRole(access.project, access.membership.role),
    prompts,
    recentChecks,
    topCitations,
    latestAudit: latestAudits[0] ?? null,
    pendingActions,
    recentBotEvents,
    recentRuns: runs,
  });
});

projectsRoutes.delete("/projects/:projectId", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const db = getDb();
  await db.delete(projects).where(eq(projects.id, projectId));

  return c.json({ deleted: true, id: projectId });
});

projectsRoutes.post("/projects/:projectId/prompts", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const body = await c.req.json().catch(() => null);
  const parsed = createPromptSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const db = getDb();
  const entitlement = await assertCloudEntitlement(
    access.project.workspaceId,
    "ai_probe"
  );
  if (!entitlement.allowed) {
    return c.json(
      {
        error:
          entitlement.reason ??
          "Active paid plan required to add tracked AI visibility prompts.",
        code: entitlement.code,
      },
      billingErrorStatus(entitlement.code)
    );
  }

  const maxPrompts = entitlement.limits.maxDailyPrompts;
  if (isCloudMode() && maxPrompts <= 0) {
    return c.json(
      {
        error: `Prompt tracking is not enabled on the ${entitlement.limits.label} plan. Upgrade to track daily prompts.`,
        code: "PLAN_UPGRADE_REQUIRED",
      },
      402
    );
  }

  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`prompt_create:${access.project.workspaceId}`}))`
    );

    if (isCloudMode()) {
      const [existing] = await tx
        .select({ total: count() })
        .from(trackedPrompts)
        .innerJoin(projects, eq(trackedPrompts.projectId, projects.id))
        .where(eq(projects.workspaceId, access.project.workspaceId));

      if ((existing?.total ?? 0) >= maxPrompts) {
        return {
          ok: false as const,
          status: 402 as const,
          error: `Plan limit reached (${maxPrompts} tracked prompt(s) on ${entitlement.limits.label}). Upgrade to add more prompts.`,
        };
      }
    }

    const [created] = await tx
      .insert(trackedPrompts)
      .values({
        projectId,
        promptText: parsed.data.promptText,
        intentTag: parsed.data.intentTag,
        engines: parsed.data.engines,
        cadence: parsed.data.cadence,
      })
      .returning();

    return { ok: true as const, prompt: created! };
  });

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  return c.json({ prompt: result.prompt }, 201);
});

projectsRoutes.delete("/projects/:projectId/prompts/:promptId", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const promptId = c.req.param("promptId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  if (!isValidUuid(promptId)) {
    return c.json({ error: "Invalid promptId format" }, 400);
  }

  const db = getDb();
  await db
    .delete(trackedPrompts)
    .where(
      and(
        eq(trackedPrompts.id, promptId),
        eq(trackedPrompts.projectId, projectId)
      )
    );

  return c.json({ deleted: true });
});

projectsRoutes.get("/projects/:projectId/memory", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const db = getDb();
  const memories = await db
    .select()
    .from(brandMemory)
    .where(eq(brandMemory.projectId, projectId))
    .orderBy(desc(brandMemory.updatedAt))
    .limit(MAX_BRAND_MEMORY_ROWS_PER_PROJECT);

  return c.json({ memories });
});

async function handleUpsertBrandMemory(
  c: Context<{ Variables: AppVariables }, "/projects/:projectId/memory">
) {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const body = await c.req.json().catch(() => null);
  const parsed = upsertMemorySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const db = getDb();

  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`memory:${projectId}`}))`
    );

    const [existingRow] = await tx
      .select({ id: brandMemory.id })
      .from(brandMemory)
      .where(
        and(
          eq(brandMemory.projectId, projectId),
          eq(brandMemory.category, parsed.data.category),
          eq(brandMemory.key, parsed.data.key)
        )
      )
      .limit(1);

    if (!existingRow) {
      const [rowCount] = await tx
        .select({ total: count() })
        .from(brandMemory)
        .where(eq(brandMemory.projectId, projectId));

      if ((rowCount?.total ?? 0) >= MAX_BRAND_MEMORY_ROWS_PER_PROJECT) {
        return {
          ok: false as const,
          status: 400 as const,
          error: `Brand memory limit reached (maximum ${MAX_BRAND_MEMORY_ROWS_PER_PROJECT} entries per project). Delete an existing rule before adding a new one.`,
        };
      }
    }

    const [saved] = await tx
      .insert(brandMemory)
      .values({
        projectId,
        category: parsed.data.category,
        key: parsed.data.key,
        content: parsed.data.content,
        source: parsed.data.source,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [brandMemory.projectId, brandMemory.category, brandMemory.key],
        set: {
          content: parsed.data.content,
          source: parsed.data.source,
          updatedAt: new Date(),
        },
      })
      .returning();

    return { ok: true as const, memory: saved! };
  });

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  return c.json({ memory: result.memory });
}

projectsRoutes.put("/projects/:projectId/memory", handleUpsertBrandMemory);
projectsRoutes.post("/projects/:projectId/memory", handleUpsertBrandMemory);

projectsRoutes.post("/projects/:projectId/jobs/sweep", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const entitlement = await assertCloudEntitlement(
    access.project.workspaceId,
    "ai_probe"
  );
  if (!entitlement.allowed) {
    return c.json(
      {
        error:
          entitlement.reason ??
          "Active paid plan required to run live AI visibility sweeps.",
        code: entitlement.code,
      },
      billingErrorStatus(entitlement.code)
    );
  }

  const spendCheck = await assertSpendWithinCap(
    access.project.workspaceId,
    entitlement.planTier
  );
  if (!spendCheck.allowed) {
    return c.json(
      {
        error:
          spendCheck.reason ??
          "Daily AI usage cap reached. Please retry after the 24h window resets.",
        code: spendCheck.code,
      },
      billingErrorStatus(spendCheck.code)
    );
  }

  const db = getDb();
  const cooldownCutoff = new Date(Date.now() - MANUAL_SWEEP_COOLDOWN_MS);

  const reservation = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`sweep:${projectId}`}))`
    );

    const [activeRun] = await tx
      .select({ id: workflowRuns.id, status: workflowRuns.status })
      .from(workflowRuns)
      .where(
        and(
          eq(workflowRuns.projectId, projectId),
          eq(workflowRuns.workflowType, "daily_visibility_sweep"),
          inArray(workflowRuns.status, ["queued", "running"])
        )
      )
      .limit(1);

    if (activeRun) {
      return {
        ok: false as const,
        status: 409 as const,
        error:
          "A visibility sweep is already queued or running for this project.",
      };
    }

    const [recentRun] = await tx
      .select({ id: workflowRuns.id, createdAt: workflowRuns.createdAt })
      .from(workflowRuns)
      .where(
        and(
          eq(workflowRuns.projectId, projectId),
          eq(workflowRuns.workflowType, "daily_visibility_sweep"),
          gte(workflowRuns.createdAt, cooldownCutoff)
        )
      )
      .orderBy(desc(workflowRuns.createdAt))
      .limit(1);

    if (recentRun) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(
          (recentRun.createdAt.getTime() + MANUAL_SWEEP_COOLDOWN_MS - Date.now()) /
            1000
        )
      );
      return {
        ok: false as const,
        status: 429 as const,
        error:
          "Manual visibility sweeps are limited to once every 15 minutes per project.",
        retryAfterSeconds,
      };
    }

    const [run] = await tx
      .insert(workflowRuns)
      .values({
        projectId,
        workflowType: "daily_visibility_sweep",
        status: "queued",
        inputPayload: { triggeredBy: authUser.id, projectId },
      })
      .returning();

    return { ok: true as const, run: run! };
  });

  if (!reservation.ok) {
    if ("retryAfterSeconds" in reservation && reservation.retryAfterSeconds) {
      c.header("Retry-After", String(reservation.retryAfterSeconds));
      return c.json(
        {
          error: reservation.error,
          retryAfterSeconds: reservation.retryAfterSeconds,
        },
        reservation.status
      );
    }
    return c.json({ error: reservation.error }, reservation.status);
  }

  try {
    const jobId = await enqueueWorkflowJob(WORKFLOW_QUEUES.VISIBILITY_SWEEP, {
      workflowRunId: reservation.run.id,
      projectId,
    });

    if (!jobId) {
      throw new Error("Failed to enqueue background job");
    }

    await db
      .update(workflowRuns)
      .set({ pgBossJobId: jobId })
      .where(eq(workflowRuns.id, reservation.run.id));

    return c.json({ workflowRun: reservation.run, pgBossJobId: jobId }, 202);
  } catch {
    await db
      .update(workflowRuns)
      .set({
        status: "failed",
        errorMessage: "Failed to enqueue visibility sweep job.",
        finishedAt: new Date(),
      })
      .where(eq(workflowRuns.id, reservation.run.id))
      .catch(() => {});
    return c.json({ error: "Failed to enqueue visibility sweep job." }, 503);
  }
});
