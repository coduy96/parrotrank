import { Hono } from "hono";
import { z } from "zod";
import {
  getPlanLimits,
  isCloudMode,
  WORKFLOW_QUEUES,
  type PlanTier,
} from "@parrotrank/core";
import {
  actionQueue,
  and,
  brandMemory,
  desc,
  eq,
  getDb,
  projects,
  sql,
  workflowRuns,
  workspaceBilling,
} from "@parrotrank/db";
import {
  assertWorkspaceMember,
  requireAuth,
  type AppVariables,
} from "../../middleware/auth.js";
import { enqueueWorkflowJob } from "../../queue/boss.js";

const createComparisonJobSchema = z.object({
  competitorName: z.string().trim().min(1).max(120),
  competitorDomain: z.string().trim().max(255).optional(),
  pageType: z.enum(["comparison", "alternative"]).default("comparison"),
  targetPath: z.string().trim().max(300).optional(),
});

export const actionsRoutes = new Hono<{ Variables: AppVariables }>();

actionsRoutes.use("*", requireAuth);

async function authorizeProject(userId: string, projectId: string) {
  const db = getDb();
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project) return { error: "Project not found" as const, status: 404 as const };
  const membership = await assertWorkspaceMember(userId, project.workspaceId);
  if (!membership) return { error: "Forbidden" as const, status: 403 as const };
  return { project };
}

actionsRoutes.get("/projects/:projectId/actions", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProject(authUser.id, projectId);
  if ("error" in access) return c.json({ error: access.error }, access.status);

  const statusFilter = c.req.query("status");
  const db = getDb();
  const rows = await db
    .select()
    .from(actionQueue)
    .where(
      statusFilter
        ? and(
            eq(actionQueue.projectId, projectId),
            eq(actionQueue.status, statusFilter)
          )
        : eq(actionQueue.projectId, projectId)
    )
    .orderBy(desc(actionQueue.createdAt))
    .limit(100);

  return c.json({ actions: rows });
});

actionsRoutes.post("/projects/:projectId/jobs/comparison", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProject(authUser.id, projectId);
  if ("error" in access) return c.json({ error: access.error }, access.status);

  const body = await c.req.json().catch(() => null);
  const parsed = createComparisonJobSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  const db = getDb();

  if (isCloudMode()) {
    const [billing] = await db
      .select()
      .from(workspaceBilling)
      .where(eq(workspaceBilling.workspaceId, access.project.workspaceId))
      .limit(1);
    const tier = (billing?.planTier ?? "starter") as PlanTier;
    const limits = getPlanLimits(tier);
    const used = billing?.monthlyGenerationsUsed ?? 0;
    const burst = billing?.burstCreditsBalance ?? 0;

    if (used >= limits.monthlyContentGenerations) {
      if (burst > 0) {
        await db
          .update(workspaceBilling)
          .set({
            burstCreditsBalance: sql`${workspaceBilling.burstCreditsBalance} - 1`,
            updatedAt: new Date(),
          })
          .where(eq(workspaceBilling.workspaceId, access.project.workspaceId));
      } else {
        return c.json(
          {
            error: `Monthly content quota reached (${limits.monthlyContentGenerations}/${limits.monthlyContentGenerations}). Upgrade or add a Burst Credit Pack.`,
          },
          402
        );
      }
    } else {
      await db
        .update(workspaceBilling)
        .set({
          monthlyGenerationsUsed: sql`${workspaceBilling.monthlyGenerationsUsed} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(workspaceBilling.workspaceId, access.project.workspaceId));
    }
  }

  const [run] = await db
    .insert(workflowRuns)
    .values({
      projectId,
      workflowType: "generate_comparison_page",
      status: "queued",
      inputPayload: {
        triggeredBy: authUser.id,
        ...parsed.data,
      },
    })
    .returning();

  const jobId = await enqueueWorkflowJob(WORKFLOW_QUEUES.CONTENT_COMPARISON, {
    workflowRunId: run?.id,
    projectId,
    competitorName: parsed.data.competitorName,
    competitorDomain: parsed.data.competitorDomain,
    pageType: parsed.data.pageType,
    targetPath: parsed.data.targetPath,
  });

  if (run && jobId) {
    await db
      .update(workflowRuns)
      .set({ pgBossJobId: jobId })
      .where(eq(workflowRuns.id, run.id));
  }

  return c.json({ workflowRun: run, pgBossJobId: jobId }, 202);
});

actionsRoutes.post(
  "/projects/:projectId/actions/:actionId/approve",
  async (c) => {
    const authUser = c.get("authUser");
    const projectId = c.req.param("projectId");
    const actionId = c.req.param("actionId");
    const access = await authorizeProject(authUser.id, projectId);
    if ("error" in access) return c.json({ error: access.error }, access.status);

    const db = getDb();
    const [existing] = await db
      .select()
      .from(actionQueue)
      .where(
        and(eq(actionQueue.id, actionId), eq(actionQueue.projectId, projectId))
      )
      .limit(1);

    if (!existing) return c.json({ error: "Action not found" }, 404);
    if (existing.status !== "pending_approval") {
      return c.json(
        { error: `Action cannot be approved from status '${existing.status}'` },
        409
      );
    }

    const [updated] = await db
      .update(actionQueue)
      .set({
        status: "approved",
        approvedBy: authUser.id,
        approvedAt: new Date(),
      })
      .where(eq(actionQueue.id, actionId))
      .returning();

    const jobId = await enqueueWorkflowJob(WORKFLOW_QUEUES.ACTION_EXECUTE_PR, {
      actionId,
      projectId,
      workflowRunId: existing.workflowRunId ?? undefined,
    });

    return c.json({ action: updated, pgBossJobId: jobId }, 202);
  }
);

actionsRoutes.post(
  "/projects/:projectId/actions/:actionId/reject",
  async (c) => {
    const authUser = c.get("authUser");
    const projectId = c.req.param("projectId");
    const actionId = c.req.param("actionId");
    const access = await authorizeProject(authUser.id, projectId);
    if ("error" in access) return c.json({ error: access.error }, access.status);

    const db = getDb();
    const [updated] = await db
      .update(actionQueue)
      .set({
        status: "rejected",
        approvedBy: authUser.id,
        approvedAt: new Date(),
      })
      .where(
        and(eq(actionQueue.id, actionId), eq(actionQueue.projectId, projectId))
      )
      .returning();

    if (!updated) return c.json({ error: "Action not found" }, 404);

    if (updated.workflowRunId) {
      await db
        .update(workflowRuns)
        .set({
          status: "completed",
          outputPayload: { rejected: true, actionId },
          finishedAt: new Date(),
        })
        .where(eq(workflowRuns.id, updated.workflowRunId));
    }

    return c.json({ action: updated });
  }
);

actionsRoutes.delete(
  "/projects/:projectId/memory/:memoryId",
  async (c) => {
    const authUser = c.get("authUser");
    const projectId = c.req.param("projectId");
    const memoryId = c.req.param("memoryId");
    const access = await authorizeProject(authUser.id, projectId);
    if ("error" in access) return c.json({ error: access.error }, access.status);

    const db = getDb();
    await db
      .delete(brandMemory)
      .where(
        and(eq(brandMemory.id, memoryId), eq(brandMemory.projectId, projectId))
      );

    return c.json({ deleted: true });
  }
);
