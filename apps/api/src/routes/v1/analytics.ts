import crypto from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import {
  CITATION_SOURCE_TYPES,
  competitorSchema,
  githubRepoSchema,
  WORKFLOW_QUEUES,
} from "@parrotrank/core";
import {
  and,
  assertCloudEntitlement,
  citationSources,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  projects,
  technicalAudits,
  trackedPrompts,
  visibilityChecks,
  workflowRuns,
} from "@parrotrank/db";
import { requireAuth, type AppVariables } from "../../middleware/auth.js";
import { enqueueWorkflowJob } from "../../queue/boss.js";
import {
  authorizeProjectAccess,
  billingErrorStatus,
  isValidUuid,
  redactProjectForRole,
} from "./guards.js";

const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  brandName: z.string().trim().min(1).max(120).optional(),
  brandAliases: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  competitors: z.array(competitorSchema).max(20).optional(),
  githubRepo: githubRepoSchema.nullable().optional(),
  llmsTxtContent: z.string().max(100_000).optional(),
  llmsFullTxtContent: z.string().max(500_000).optional(),
  llmsAutoSync: z.boolean().optional(),
});

const updateCitationStatusSchema = z.object({
  status: z.enum(["open", "in_progress", "done", "ignored"]),
});

export const analyticsRoutes = new Hono<{ Variables: AppVariables }>();

analyticsRoutes.use("*", requireAuth);

analyticsRoutes.patch("/projects/:projectId", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const body = await c.req.json().catch(() => null);
  const parsed = updateProjectSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  const db = getDb();
  const [updated] = await db
    .update(projects)
    .set({
      ...parsed.data,
      updatedAt: new Date(),
    })
    .where(eq(projects.id, projectId))
    .returning();

  return c.json({
    project: updated
      ? redactProjectForRole(updated, access.membership.role)
      : null,
  });
});

analyticsRoutes.get("/projects/:projectId/edge-token", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  return c.json({ edgeIngestToken: access.project.edgeIngestToken });
});

analyticsRoutes.post("/projects/:projectId/edge-token/rotate", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId, {
    requireAdmin: true,
  });
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const nextToken = `pr_edge_${crypto.randomBytes(20).toString("hex")}`;
  const db = getDb();
  const [updated] = await db
    .update(projects)
    .set({
      edgeIngestToken: nextToken,
      updatedAt: new Date(),
    })
    .where(eq(projects.id, projectId))
    .returning({ edgeIngestToken: projects.edgeIngestToken });

  return c.json({ edgeIngestToken: updated?.edgeIngestToken ?? nextToken });
});

analyticsRoutes.get("/projects/:projectId/visibility", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const daysParam = Number(c.req.query("days") ?? 30);
  const days = Number.isFinite(daysParam)
    ? Math.min(Math.max(daysParam, 1), 90)
    : 30;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const db = getDb();
  const rows = await db
    .select({
      id: visibilityChecks.id,
      promptId: visibilityChecks.promptId,
      promptText: trackedPrompts.promptText,
      engine: visibilityChecks.engine,
      modelUsed: visibilityChecks.modelUsed,
      rawAnswer: visibilityChecks.rawAnswer,
      brandMentioned: visibilityChecks.brandMentioned,
      brandCited: visibilityChecks.brandCited,
      mentionRank: visibilityChecks.mentionRank,
      sentiment: visibilityChecks.sentiment,
      competitorsMentioned: visibilityChecks.competitorsMentioned,
      latencyMs: visibilityChecks.latencyMs,
      checkedAt: visibilityChecks.checkedAt,
    })
    .from(visibilityChecks)
    .leftJoin(trackedPrompts, eq(visibilityChecks.promptId, trackedPrompts.id))
    .where(
      and(
        eq(visibilityChecks.projectId, projectId),
        gte(visibilityChecks.checkedAt, since)
      )
    )
    .orderBy(desc(visibilityChecks.checkedAt))
    .limit(500);

  const totalChecks = rows.length;
  const mentionedCount = rows.filter((r) => r.brandMentioned).length;
  const citedCount = rows.filter((r) => r.brandCited).length;
  const ranked = rows
    .map((r) => r.mentionRank)
    .filter((n): n is number => typeof n === "number");
  const avgRank =
    ranked.length > 0
      ? Number((ranked.reduce((a, b) => a + b, 0) / ranked.length).toFixed(2))
      : null;

  const sentimentBreakdown = {
    positive: rows.filter((r) => r.sentiment === "positive").length,
    neutral: rows.filter((r) => r.sentiment === "neutral").length,
    negative: rows.filter((r) => r.sentiment === "negative").length,
  };

  // Daily Share-of-Voice trend
  const byDayMap = new Map<
    string,
    { checks: number; mentioned: number; cited: number }
  >();
  for (const r of rows) {
    const day = r.checkedAt.toISOString().slice(0, 10);
    const cur = byDayMap.get(day) ?? { checks: 0, mentioned: 0, cited: 0 };
    cur.checks += 1;
    if (r.brandMentioned) cur.mentioned += 1;
    if (r.brandCited) cur.cited += 1;
    byDayMap.set(day, cur);
  }
  const dailyTrend = Array.from(byDayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      checks: stats.checks,
      mentionRate: Math.round((stats.mentioned / stats.checks) * 100),
      citationRate: Math.round((stats.cited / stats.checks) * 100),
    }));

  // Per-engine breakdown
  const engineMap = new Map<
    string,
    { checks: number; mentioned: number; cited: number; totalLatency: number }
  >();
  for (const r of rows) {
    const cur = engineMap.get(r.engine) ?? {
      checks: 0,
      mentioned: 0,
      cited: 0,
      totalLatency: 0,
    };
    cur.checks += 1;
    if (r.brandMentioned) cur.mentioned += 1;
    if (r.brandCited) cur.cited += 1;
    cur.totalLatency += r.latencyMs;
    engineMap.set(r.engine, cur);
  }
  const byEngine = Array.from(engineMap.entries()).map(([engine, s]) => ({
    engine,
    checks: s.checks,
    mentionRate: Math.round((s.mentioned / s.checks) * 100),
    citationRate: Math.round((s.cited / s.checks) * 100),
    avgLatencyMs: Math.round(s.totalLatency / s.checks),
  }));

  // Competitor Share-of-Voice
  const compCounts = new Map<string, number>();
  for (const comp of access.project.competitors) {
    compCounts.set(comp.name, 0);
  }
  for (const r of rows) {
    for (const compName of r.competitorsMentioned ?? []) {
      compCounts.set(compName, (compCounts.get(compName) ?? 0) + 1);
    }
  }
  const competitorShare = Array.from(compCounts.entries())
    .map(([name, mentions]) => ({
      name,
      mentions,
      shareRate:
        totalChecks > 0 ? Math.round((mentions / totalChecks) * 100) : 0,
    }))
    .sort((a, b) => b.mentions - a.mentions);

  return c.json({
    days,
    summary: {
      totalChecks,
      mentionRate:
        totalChecks > 0 ? Math.round((mentionedCount / totalChecks) * 100) : 0,
      citationRate:
        totalChecks > 0 ? Math.round((citedCount / totalChecks) * 100) : 0,
      avgRank,
      sentimentBreakdown,
    },
    dailyTrend,
    byEngine,
    competitorShare,
    recentChecks: rows.slice(0, 40),
  });
});

analyticsRoutes.get("/projects/:projectId/citations", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const entitlement = await assertCloudEntitlement(
    access.project.workspaceId,
    "offsite_radar"
  );
  if (!entitlement.allowed) {
    return c.json(
      {
        error:
          entitlement.reason ??
          "Off-Site Citation Radar requires a Growth or Agency plan.",
        code: entitlement.code,
      },
      billingErrorStatus(entitlement.code)
    );
  }

  const sourceType = c.req.query("sourceType");
  const status = c.req.query("status");
  const minScore = Number(c.req.query("minScore") ?? 0);

  const db = getDb();
  const allRows = await db
    .select()
    .from(citationSources)
    .where(eq(citationSources.projectId, projectId))
    .orderBy(
      desc(citationSources.opportunityScore),
      desc(citationSources.lastSeenAt)
    )
    .limit(200);

  const countsBySource: Record<string, number> = {};
  for (const st of CITATION_SOURCE_TYPES) countsBySource[st] = 0;
  for (const row of allRows) {
    countsBySource[row.sourceType] = (countsBySource[row.sourceType] ?? 0) + 1;
  }

  const filtered = allRows.filter((row) => {
    if (sourceType && row.sourceType !== sourceType) return false;
    if (status && row.status !== status) return false;
    if (Number.isFinite(minScore) && row.opportunityScore < minScore) return false;
    return true;
  });

  return c.json({
    total: allRows.length,
    openHighPriority: allRows.filter(
      (r) => r.status === "open" && r.opportunityScore >= 65
    ).length,
    countsBySource,
    citations: filtered,
  });
});

analyticsRoutes.patch(
  "/projects/:projectId/citations/:citationId",
  async (c) => {
    const authUser = c.get("authUser");
    const projectId = c.req.param("projectId");
    const citationId = c.req.param("citationId");
    const access = await authorizeProjectAccess(authUser, projectId);
    if (!access.ok) return c.json({ error: access.error }, access.status);

    if (!isValidUuid(citationId)) {
      return c.json({ error: "Invalid citationId format" }, 400);
    }

    const entitlement = await assertCloudEntitlement(
      access.project.workspaceId,
      "offsite_radar"
    );
    if (!entitlement.allowed) {
      return c.json(
        {
          error:
            entitlement.reason ??
            "Off-Site Citation Radar requires a Growth or Agency plan.",
          code: entitlement.code,
        },
        billingErrorStatus(entitlement.code)
      );
    }

    const body = await c.req.json().catch(() => null);
    const parsed = updateCitationStatusSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

    const db = getDb();
    const [updated] = await db
      .update(citationSources)
      .set({ status: parsed.data.status })
      .where(
        and(
          eq(citationSources.id, citationId),
          eq(citationSources.projectId, projectId)
        )
      )
      .returning();

    if (!updated) return c.json({ error: "Citation not found" }, 404);
    return c.json({ citation: updated });
  }
);

analyticsRoutes.post("/projects/:projectId/jobs/audit", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const db = getDb();
  const [activeAudit] = await db
    .select({ id: workflowRuns.id })
    .from(workflowRuns)
    .where(
      and(
        eq(workflowRuns.projectId, projectId),
        eq(workflowRuns.workflowType, "technical_audit"),
        inArray(workflowRuns.status, ["queued", "running"])
      )
    )
    .limit(1);

  if (activeAudit) {
    return c.json(
      { error: "A technical AEO audit is already queued or running for this project." },
      409
    );
  }

  const [run] = await db
    .insert(workflowRuns)
    .values({
      projectId,
      workflowType: "technical_audit",
      status: "queued",
      inputPayload: { triggeredBy: authUser.id, projectId },
    })
    .returning();

  try {
    const jobId = await enqueueWorkflowJob(WORKFLOW_QUEUES.AUDIT_TECHNICAL, {
      workflowRunId: run?.id,
      projectId,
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
    if (run) {
      await db
        .update(workflowRuns)
        .set({
          status: "failed",
          errorMessage: "Failed to enqueue technical audit job.",
          finishedAt: new Date(),
        })
        .where(eq(workflowRuns.id, run.id))
        .catch(() => {});
    }
    return c.json({ error: "Failed to enqueue technical audit job." }, 503);
  }
});

analyticsRoutes.get("/projects/:projectId/audits", async (c) => {
  const authUser = c.get("authUser");
  const projectId = c.req.param("projectId");
  const access = await authorizeProjectAccess(authUser, projectId);
  if (!access.ok) return c.json({ error: access.error }, access.status);

  const db = getDb();
  const audits = await db
    .select()
    .from(technicalAudits)
    .where(eq(technicalAudits.projectId, projectId))
    .orderBy(desc(technicalAudits.createdAt))
    .limit(10);

  return c.json({ audits });
});
