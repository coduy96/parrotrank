import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import {
  isSafeRepoFilePath,
  publicDomainSchema,
  WORKFLOW_QUEUES,
} from "@parrotrank/core";
import {
  actionQueue,
  and,
  brandMemory,
  consumeContentGenerationQuota,
  desc,
  eq,
  getDb,
  refundContentGenerationQuota,
  workflowRuns,
} from "@parrotrank/db";
import { requireAuth, type AppVariables } from "../../middleware/auth.js";
import { enqueueWorkflowJob } from "../../queue/boss.js";
import {
  authorizeProjectAccess,
  billingErrorStatus,
  isValidUuid,
} from "./guards.js";

const optionalPublicDomain = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  publicDomainSchema.optional()
);

const optionalSafeTargetPath = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((v) => isSafeRepoFilePath(v), {
      message:
        "targetPath must be a safe repo-relative content file (.md, .mdx, .txt, .json, .jsonld) without '..' or hidden directories.",
    })
    .optional()
);

const createComparisonJobSchema = z.object({
  competitorName: z.string().trim().min(1).max(120),
  competitorDomain: optionalPublicDomain,
  pageType: z.enum(["comparison", "alternative"]).default("comparison"),
  targetPath: optionalSafeTargetPath,
});

export interface ActionsRouteDeps {
  authMiddleware?: MiddlewareHandler<{ Variables: AppVariables }>;
  authorizeProjectFn?: typeof authorizeProjectAccess;
  getDbFn?: typeof getDb;
  consumeQuotaFn?: typeof consumeContentGenerationQuota;
  refundQuotaFn?: typeof refundContentGenerationQuota;
  enqueueFn?: typeof enqueueWorkflowJob;
}

export function createActionsRoutes(deps: ActionsRouteDeps = {}) {
  const authMiddleware = deps.authMiddleware ?? requireAuth;
  const authorizeProjectFn = deps.authorizeProjectFn ?? authorizeProjectAccess;
  const getDbFn = deps.getDbFn ?? getDb;
  const consumeQuotaFn = deps.consumeQuotaFn ?? consumeContentGenerationQuota;
  const refundQuotaFn = deps.refundQuotaFn ?? refundContentGenerationQuota;
  const enqueueFn = deps.enqueueFn ?? enqueueWorkflowJob;

  const routes = new Hono<{ Variables: AppVariables }>();

  routes.use("*", authMiddleware);

  routes.get("/projects/:projectId/actions", async (c) => {
    const authUser = c.get("authUser");
    const projectId = c.req.param("projectId");
    const access = await authorizeProjectFn(authUser, projectId);
    if (!access.ok) return c.json({ error: access.error }, access.status);

    const statusFilter = c.req.query("status");
    const db = getDbFn();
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

  routes.post("/projects/:projectId/jobs/comparison", async (c) => {
    const authUser = c.get("authUser");
    const projectId = c.req.param("projectId");
    const access = await authorizeProjectFn(authUser, projectId);
    if (!access.ok) return c.json({ error: access.error }, access.status);

    const body = await c.req.json().catch(() => null);
    const parsed = createComparisonJobSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

    if (parsed.data.targetPath && !isSafeRepoFilePath(parsed.data.targetPath)) {
      return c.json(
        { error: "Invalid targetPath: must be a safe repo-relative content file." },
        400
      );
    }

    // Atomic entitlement check + daily spend circuit breaker + monthly/burst quota deduction
    const quota = await consumeQuotaFn(access.project.workspaceId);
    if (!quota.allowed) {
      return c.json(
        {
          error: quota.reason ?? "Content generation quota or billing requirement not met.",
          code: quota.code,
        },
        billingErrorStatus(quota.code)
      );
    }

    const db = getDbFn();
    let runId: string | undefined;

    try {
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

      runId = run?.id;

      const jobId = await enqueueFn(WORKFLOW_QUEUES.CONTENT_COMPARISON, {
        workflowRunId: run?.id,
        projectId,
        competitorName: parsed.data.competitorName,
        competitorDomain: parsed.data.competitorDomain,
        pageType: parsed.data.pageType,
        targetPath: parsed.data.targetPath,
      });

      if (!jobId) {
        throw new Error("Failed to enqueue background job");
      }

      if (run) {
        await db
          .update(workflowRuns)
          .set({ pgBossJobId: jobId })
          .where(eq(workflowRuns.id, run.id));
      }

      return c.json({ workflowRun: run, pgBossJobId: jobId }, 202);
    } catch {
      if (quota.source) {
        await refundQuotaFn(
          access.project.workspaceId,
          quota.source
        ).catch(() => {});
      }
      if (runId) {
        await db
          .update(workflowRuns)
          .set({
            status: "failed",
            errorMessage: "Failed to enqueue comparison generation job.",
            finishedAt: new Date(),
          })
          .where(eq(workflowRuns.id, runId))
          .catch(() => {});
      }
      return c.json(
        { error: "Failed to enqueue comparison generation job." },
        503
      );
    }
  });

  routes.post(
    "/projects/:projectId/actions/:actionId/approve",
    async (c) => {
      const authUser = c.get("authUser");

      // Human-in-the-Loop enforcement: OAuth, MCP, and API key bearer tokens may NEVER approve PR actions
      if (authUser.authMethod !== "session") {
        return c.json(
          {
            error:
              "Human-in-the-Loop approval requires an interactive browser session. OAuth, MCP, and API key tokens cannot approve actions.",
          },
          403
        );
      }

      const projectId = c.req.param("projectId");
      const actionId = c.req.param("actionId");

      if (!isValidUuid(actionId)) {
        return c.json({ error: "Invalid actionId format" }, 400);
      }

      const access = await authorizeProjectFn(authUser, projectId, {
        requireAdmin: true,
      });
      if (!access.ok) return c.json({ error: access.error }, access.status);

      const db = getDbFn();

      // Atomic state transition prevents TOCTOU double-approval & duplicate PR enqueue
      const [updated] = await db
        .update(actionQueue)
        .set({
          status: "approved",
          approvedBy: authUser.id,
          approvedAt: new Date(),
        })
        .where(
          and(
            eq(actionQueue.id, actionId),
            eq(actionQueue.projectId, projectId),
            eq(actionQueue.status, "pending_approval")
          )
        )
        .returning();

      if (!updated) {
        const [existing] = await db
          .select({ status: actionQueue.status })
          .from(actionQueue)
          .where(
            and(
              eq(actionQueue.id, actionId),
              eq(actionQueue.projectId, projectId)
            )
          )
          .limit(1);

        if (!existing) return c.json({ error: "Action not found" }, 404);
        return c.json(
          { error: `Action cannot be approved from status '${existing.status}'` },
          409
        );
      }

      try {
        const jobId = await enqueueFn(
          WORKFLOW_QUEUES.ACTION_EXECUTE_PR,
          {
            actionId,
            projectId,
            workflowRunId: updated.workflowRunId ?? undefined,
          }
        );

        if (!jobId) {
          throw new Error("Failed to enqueue background job");
        }

        return c.json({ action: updated, pgBossJobId: jobId }, 202);
      } catch {
        await db
          .update(actionQueue)
          .set({
            status: "pending_approval",
            approvedBy: null,
            approvedAt: null,
          })
          .where(
            and(
              eq(actionQueue.id, actionId),
              eq(actionQueue.projectId, projectId),
              eq(actionQueue.status, "approved")
            )
          )
          .catch(() => {});
        return c.json({ error: "Failed to enqueue GitHub PR job." }, 503);
      }
    }
  );

  routes.post(
    "/projects/:projectId/actions/:actionId/reject",
    async (c) => {
      const authUser = c.get("authUser");

      // Human-in-the-Loop enforcement: require authenticated browser session + admin/owner RBAC
      if (authUser.authMethod !== "session") {
        return c.json(
          {
            error:
              "Human-in-the-Loop action review requires an interactive browser session.",
          },
          403
        );
      }

      const projectId = c.req.param("projectId");
      const actionId = c.req.param("actionId");

      if (!isValidUuid(actionId)) {
        return c.json({ error: "Invalid actionId format" }, 400);
      }

      const access = await authorizeProjectFn(authUser, projectId, {
        requireAdmin: true,
      });
      if (!access.ok) return c.json({ error: access.error }, access.status);

      const db = getDbFn();
      const [updated] = await db
        .update(actionQueue)
        .set({
          status: "rejected",
          approvedBy: authUser.id,
          approvedAt: new Date(),
        })
        .where(
          and(
            eq(actionQueue.id, actionId),
            eq(actionQueue.projectId, projectId),
            eq(actionQueue.status, "pending_approval")
          )
        )
        .returning();

      if (!updated) {
        const [existing] = await db
          .select({ status: actionQueue.status })
          .from(actionQueue)
          .where(
            and(
              eq(actionQueue.id, actionId),
              eq(actionQueue.projectId, projectId)
            )
          )
          .limit(1);

        if (!existing) return c.json({ error: "Action not found" }, 404);
        return c.json(
          { error: `Action cannot be rejected from status '${existing.status}'` },
          409
        );
      }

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

  routes.delete(
    "/projects/:projectId/memory/:memoryId",
    async (c) => {
      const authUser = c.get("authUser");
      const projectId = c.req.param("projectId");
      const memoryId = c.req.param("memoryId");
      const access = await authorizeProjectFn(authUser, projectId);
      if (!access.ok) return c.json({ error: access.error }, access.status);

      if (!isValidUuid(memoryId)) {
        return c.json({ error: "Invalid memoryId format" }, 400);
      }

      const db = getDbFn();
      await db
        .delete(brandMemory)
        .where(
          and(eq(brandMemory.id, memoryId), eq(brandMemory.projectId, projectId))
        );

      return c.json({ deleted: true });
    }
  );

  return routes;
}

export const actionsRoutes = createActionsRoutes();
