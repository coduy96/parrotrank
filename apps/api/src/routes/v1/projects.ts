import crypto from "node:crypto";
import { Hono } from "hono";
import {
  createProjectSchema,
  createPromptSchema,
  getPlanLimits,
  isCloudMode,
  slugify,
  upsertMemorySchema,
  WORKFLOW_QUEUES,
  type PlanTier,
} from "@parrotrank/core";
import {
  actionQueue,
  and,
  botEvents,
  brandMemory,
  citationSources,
  count,
  desc,
  eq,
  getDb,
  projects,
  technicalAudits,
  trackedPrompts,
  visibilityChecks,
  workflowRuns,
  workspaceBilling,
} from "@parrotrank/db";
import {
  assertWorkspaceMember,
  requireAuth,
  type AppVariables,
} from "../../middleware/auth.js";
import { enqueueWorkflowJob } from "../../queue/boss.js";

export const projectsRoutes = new Hono<{ Variables: AppVariables }>();

projectsRoutes.use("*", requireAuth);

projectsRoutes.get("/workspaces/:workspaceId/projects", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const db = getDb();
  const list = await db
    .select()
    .from(projects)
    .where(eq(projects.workspaceId, workspaceId))
    .orderBy(desc(projects.createdAt));

  return c.json({ projects: list });
});

projectsRoutes.post("/workspaces/:workspaceId/projects", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const body = await c.req.json().catch(() => null);
  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const db = getDb();

  if (isCloudMode()) {
    const [billing] = await db
      .select()
      .from(workspaceBilling)
      .where(eq(workspaceBilling.workspaceId, workspaceId))
      .limit(1);
    const tier = (billing?.planTier ?? "starter") as PlanTier;
    const limits = getPlanLimits(tier);
    const [existing] = await db
      .select({ total: count() })
      .from(projects)
      .where(eq(projects.workspaceId, workspaceId));

    if ((existing?.total ?? 0) >= limits.maxDomains) {
      return c.json(
        {
          error: `Plan limit reached (${limits.maxDomains} domain(s) on ${limits.label}). Upgrade to add more domains.`,
        },
        402
      );
    }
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

  const [created] = await db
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

  return c.json({ project: created }, 201);
});

projectsRoutes.get("/projects/:projectId", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) return c.json({ error: "Project not found" }, 404);

  const membership = await assertWorkspaceMember(
    authUser.id,
    project.workspaceId
  );
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const [prompts, recentChecks, topCitations, latestAudits, pendingActions, recentBotEvents, runs] =
    await Promise.all([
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
    project,
    prompts,
    recentChecks,
    topCitations,
    latestAudit: latestAudits[0] ?? null,
    pendingActions,
    recentBotEvents,
    recentRuns: runs,
  });
});

projectsRoutes.post("/projects/:projectId/prompts", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project) return c.json({ error: "Project not found" }, 404);

  const membership = await assertWorkspaceMember(
    authUser.id,
    project.workspaceId
  );
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const body = await c.req.json().catch(() => null);
  const parsed = createPromptSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const [created] = await db
    .insert(trackedPrompts)
    .values({
      projectId,
      promptText: parsed.data.promptText,
      intentTag: parsed.data.intentTag,
      engines: parsed.data.engines,
      cadence: parsed.data.cadence,
    })
    .returning();

  return c.json({ prompt: created }, 201);
});

projectsRoutes.delete("/projects/:projectId/prompts/:promptId", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const promptId = c.req.param("promptId");
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project) return c.json({ error: "Project not found" }, 404);

  const membership = await assertWorkspaceMember(
    authUser.id,
    project.workspaceId
  );
  if (!membership) return c.json({ error: "Forbidden" }, 403);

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
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project) return c.json({ error: "Project not found" }, 404);

  const membership = await assertWorkspaceMember(
    authUser.id,
    project.workspaceId
  );
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const memories = await db
    .select()
    .from(brandMemory)
    .where(eq(brandMemory.projectId, projectId))
    .orderBy(desc(brandMemory.updatedAt));

  return c.json({ memories });
});

projectsRoutes.put("/projects/:projectId/memory", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project) return c.json({ error: "Project not found" }, 404);

  const membership = await assertWorkspaceMember(
    authUser.id,
    project.workspaceId
  );
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const body = await c.req.json().catch(() => null);
  const parsed = upsertMemorySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const [saved] = await db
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

  return c.json({ memory: saved });
});

projectsRoutes.post("/projects/:projectId/jobs/sweep", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project) return c.json({ error: "Project not found" }, 404);

  const membership = await assertWorkspaceMember(
    authUser.id,
    project.workspaceId
  );
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const [run] = await db
    .insert(workflowRuns)
    .values({
      projectId,
      workflowType: "daily_visibility_sweep",
      status: "queued",
      inputPayload: { triggeredBy: authUser.id, projectId },
    })
    .returning();

  const jobId = await enqueueWorkflowJob(WORKFLOW_QUEUES.VISIBILITY_SWEEP, {
    workflowRunId: run?.id,
    projectId,
  });

  if (run && jobId) {
    await db
      .update(workflowRuns)
      .set({ pgBossJobId: jobId })
      .where(eq(workflowRuns.id, run.id));
  }

  return c.json({ workflowRun: run, pgBossJobId: jobId }, 202);
});
