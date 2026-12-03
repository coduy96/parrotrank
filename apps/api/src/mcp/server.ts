import { Hono } from "hono";
import {
  runTechnicalAeoAudit,
  WORKFLOW_QUEUES,
} from "@parrotrank/core";
import {
  actionQueue,
  and,
  brandMemory,
  citationSources,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  member,
  projects,
  technicalAudits,
  visibilityChecks,
  workflowRuns,
} from "@parrotrank/db";
import {
  resolveBearerUser,
  type AuthUserContext,
} from "../middleware/auth.js";
import { auth } from "../auth/index.js";
import { enqueueWorkflowJob } from "../queue/boss.js";

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const MCP_TOOLS = [
  {
    name: "list_projects",
    description:
      "List all ParrotRank projects accessible to the authenticated user with domain, slug, and hosted /llms.txt URL.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "get_visibility_report",
    description:
      "Get AI Search Share-of-Voice metrics, citation rate, per-engine breakdown, and competitor mentions for a project.",
    inputSchema: {
      type: "object",
      required: ["project"],
      properties: {
        project: {
          type: "string",
          description: "Project slug or UUID",
        },
        days: {
          type: "number",
          description: "Lookback window in days (1-90, default 30)",
        },
      },
    },
  },
  {
    name: "run_visibility_check",
    description:
      "Enqueue an immediate multi-LLM visibility sweep across all tracked buyer prompts for a project.",
    inputSchema: {
      type: "object",
      required: ["project"],
      properties: {
        project: { type: "string", description: "Project slug or UUID" },
      },
    },
  },
  {
    name: "get_offsite_citation_gaps",
    description:
      "Find high-opportunity off-site URLs (Reddit threads, GitHub awesome-lists, X posts, LinkedIn, G2) cited by AI engines where competitors appear and your brand is missing.",
    inputSchema: {
      type: "object",
      required: ["project"],
      properties: {
        project: { type: "string", description: "Project slug or UUID" },
        sourceType: {
          type: "string",
          enum: ["reddit", "github", "x", "linkedin", "review_site", "youtube"],
        },
        minScore: {
          type: "number",
          description: "Minimum opportunity score 0-100 (default 60)",
        },
      },
    },
  },
  {
    name: "run_technical_aeo_audit",
    description:
      "Run a live Technical AEO audit on the project domain (checks /llms.txt, robots.txt AI bots, JSON-LD schema, SSR metadata, sitemap comparison coverage) and return score plus unified diff patches.",
    inputSchema: {
      type: "object",
      required: ["project"],
      properties: {
        project: { type: "string", description: "Project slug or UUID" },
      },
    },
  },
  {
    name: "manage_brand_memory",
    description:
      "List or save persistent Brand Memory rules (voice, positioning, proof_points, winning_format, do_not_say) used across drafts and agents.",
    inputSchema: {
      type: "object",
      required: ["project", "operation"],
      properties: {
        project: { type: "string", description: "Project slug or UUID" },
        operation: { type: "string", enum: ["list", "set"] },
        category: {
          type: "string",
          enum: [
            "voice",
            "positioning",
            "proof_points",
            "winning_format",
            "do_not_say",
          ],
        },
        key: { type: "string" },
        content: { type: "string" },
      },
    },
  },
  {
    name: "generate_comparison_page",
    description:
      "Queue generation of a high-citation MDX comparison or alternative page targeting a competitor. Always pauses in the Human-in-the-Loop Approval Queue before opening a PR.",
    inputSchema: {
      type: "object",
      required: ["project", "competitorName"],
      properties: {
        project: { type: "string", description: "Project slug or UUID" },
        competitorName: { type: "string" },
        competitorDomain: { type: "string" },
        pageType: {
          type: "string",
          enum: ["comparison", "alternative"],
        },
      },
    },
  },
  {
    name: "review_action_queue",
    description:
      "List actions waiting in the Human-in-the-Loop Approval Queue, or approve/reject an action (approval requires explicit confirm=true).",
    inputSchema: {
      type: "object",
      required: ["project", "operation"],
      properties: {
        project: { type: "string", description: "Project slug or UUID" },
        operation: { type: "string", enum: ["list", "approve", "reject"] },
        actionId: { type: "string" },
        confirm: {
          type: "boolean",
          description: "Must be true to approve and execute an action",
        },
      },
    },
  },
] as const;

async function resolveMcpUser(req: Request): Promise<AuthUserContext | null> {
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return resolveBearerUser(authHeader.slice(7).trim());
  }
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    authMethod: "session",
  };
}

async function getAccessibleWorkspaceIds(userId: string): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ organizationId: member.organizationId })
    .from(member)
    .where(eq(member.userId, userId));
  return rows.map((r) => r.organizationId);
}

async function resolveUserProject(userId: string, slugOrId: string) {
  const wsIds = await getAccessibleWorkspaceIds(userId);
  if (wsIds.length === 0) return null;
  const db = getDb();
  const list = await db
    .select()
    .from(projects)
    .where(inArray(projects.workspaceId, wsIds));
  return (
    list.find((p) => p.id === slugOrId || p.slug === slugOrId || p.domain === slugOrId) ??
    null
  );
}

async function executeMcpTool(
  user: AuthUserContext,
  name: string,
  args: Record<string, unknown>
): Promise<unknown> {
  const db = getDb();
  const apiBase = (process.env.BETTER_AUTH_URL ?? "http://localhost:4000").replace(
    /\/+$/,
    ""
  );

  if (name === "list_projects") {
    const wsIds = await getAccessibleWorkspaceIds(user.id);
    if (wsIds.length === 0) return { projects: [] };
    const list = await db
      .select()
      .from(projects)
      .where(inArray(projects.workspaceId, wsIds))
      .orderBy(desc(projects.createdAt));
    return {
      projects: list.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        domain: p.domain,
        brandName: p.brandName,
        hostedLlmsTxt: `${apiBase}/h/${p.slug}/llms.txt`,
      })),
    };
  }

  const projectRef = String(args.project ?? "");
  const project = await resolveUserProject(user.id, projectRef);
  if (!project) {
    throw new Error(`Project '${projectRef}' not found or not accessible.`);
  }

  switch (name) {
    case "get_visibility_report": {
      const days = Math.min(Math.max(Number(args.days ?? 30) || 30, 1), 90);
      const since = new Date(Date.now() - days * 86_400_000);
      const checks = await db
        .select()
        .from(visibilityChecks)
        .where(
          and(
            eq(visibilityChecks.projectId, project.id),
            gte(visibilityChecks.checkedAt, since)
          )
        )
        .orderBy(desc(visibilityChecks.checkedAt))
        .limit(300);

      const total = checks.length;
      const mentioned = checks.filter((c) => c.brandMentioned).length;
      const cited = checks.filter((c) => c.brandCited).length;
      return {
        project: project.slug,
        domain: project.domain,
        days,
        totalChecks: total,
        mentionRatePercent: total > 0 ? Math.round((mentioned / total) * 100) : 0,
        citationRatePercent: total > 0 ? Math.round((cited / total) * 100) : 0,
        latestChecks: checks.slice(0, 10).map((c) => ({
          engine: c.engine,
          brandMentioned: c.brandMentioned,
          brandCited: c.brandCited,
          mentionRank: c.mentionRank,
          competitorsMentioned: c.competitorsMentioned,
          checkedAt: c.checkedAt,
        })),
      };
    }

    case "run_visibility_check": {
      const [run] = await db
        .insert(workflowRuns)
        .values({
          projectId: project.id,
          workflowType: "daily_visibility_sweep",
          status: "queued",
          inputPayload: { triggeredBy: user.id, via: "mcp" },
        })
        .returning();
      const jobId = await enqueueWorkflowJob(WORKFLOW_QUEUES.VISIBILITY_SWEEP, {
        workflowRunId: run?.id,
        projectId: project.id,
      });
      return {
        queued: true,
        workflowRunId: run?.id,
        pgBossJobId: jobId,
      };
    }

    case "get_offsite_citation_gaps": {
      const sourceType =
        typeof args.sourceType === "string" ? args.sourceType : undefined;
      const minScore = Number(args.minScore ?? 60);
      const rows = await db
        .select()
        .from(citationSources)
        .where(eq(citationSources.projectId, project.id))
        .orderBy(desc(citationSources.opportunityScore))
        .limit(50);

      const gaps = rows.filter(
        (r) =>
          (!sourceType || r.sourceType === sourceType) &&
          r.opportunityScore >= minScore
      );

      return {
        project: project.slug,
        totalGaps: gaps.length,
        gaps: gaps.map((g) => ({
          id: g.id,
          sourceType: g.sourceType,
          opportunityScore: g.opportunityScore,
          url: g.url,
          pageTitle: g.pageTitle,
          citesCompetitors: g.citesCompetitors,
          status: g.status,
        })),
      };
    }

    case "run_technical_aeo_audit": {
      const report = await runTechnicalAeoAudit({
        domain: project.domain,
        brandName: project.brandName,
      });
      await db.insert(technicalAudits).values({
        projectId: project.id,
        score: report.score,
        checks: report.checks,
        suggestedPatches: report.suggestedPatches,
      });
      return report;
    }

    case "manage_brand_memory": {
      const op = String(args.operation ?? "list");
      if (op === "set") {
        const category = String(args.category ?? "");
        const key = String(args.key ?? "");
        const content = String(args.content ?? "");
        if (!category || !key || !content) {
          throw new Error("category, key, and content are required for operation=set");
        }
        const [saved] = await db
          .insert(brandMemory)
          .values({
            projectId: project.id,
            category,
            key,
            content,
            source: "agent",
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [brandMemory.projectId, brandMemory.category, brandMemory.key],
            set: { content, source: "agent", updatedAt: new Date() },
          })
          .returning();
        return { saved };
      }
      const memories = await db
        .select()
        .from(brandMemory)
        .where(eq(brandMemory.projectId, project.id))
        .orderBy(desc(brandMemory.updatedAt));
      return { memories };
    }

    case "generate_comparison_page": {
      const competitorName = String(args.competitorName ?? "").trim();
      if (!competitorName) throw new Error("competitorName is required");
      const pageType =
        args.pageType === "alternative" ? "alternative" : "comparison";
      const [run] = await db
        .insert(workflowRuns)
        .values({
          projectId: project.id,
          workflowType: "generate_comparison_page",
          status: "queued",
          inputPayload: {
            triggeredBy: user.id,
            via: "mcp",
            competitorName,
            pageType,
          },
        })
        .returning();
      const jobId = await enqueueWorkflowJob(WORKFLOW_QUEUES.CONTENT_COMPARISON, {
        workflowRunId: run?.id,
        projectId: project.id,
        competitorName,
        competitorDomain:
          typeof args.competitorDomain === "string"
            ? args.competitorDomain
            : undefined,
        pageType,
      });
      return {
        queued: true,
        status: "pending_approval_after_generation",
        workflowRunId: run?.id,
        pgBossJobId: jobId,
      };
    }

    case "review_action_queue": {
      const op = String(args.operation ?? "list");
      if (op === "list") {
        const rows = await db
          .select()
          .from(actionQueue)
          .where(eq(actionQueue.projectId, project.id))
          .orderBy(desc(actionQueue.createdAt))
          .limit(30);
        return {
          actions: rows.map((r) => ({
            id: r.id,
            actionType: r.actionType,
            title: r.title,
            summary: r.summary,
            status: r.status,
            filePath: r.payload.filePath,
            githubPrUrl: r.githubPrUrl,
          })),
        };
      }

      const actionId = String(args.actionId ?? "");
      if (!actionId) throw new Error("actionId is required");

      if (op === "approve") {
        if (args.confirm !== true) {
          throw new Error(
            "Explicit confirm=true is required to approve and execute an action."
          );
        }
        const [updated] = await db
          .update(actionQueue)
          .set({
            status: "approved",
            approvedBy: user.id,
            approvedAt: new Date(),
          })
          .where(
            and(
              eq(actionQueue.id, actionId),
              eq(actionQueue.projectId, project.id),
              eq(actionQueue.status, "pending_approval")
            )
          )
          .returning();
        if (!updated) {
          throw new Error("Pending action not found.");
        }
        const jobId = await enqueueWorkflowJob(
          WORKFLOW_QUEUES.ACTION_EXECUTE_PR,
          {
            actionId,
            projectId: project.id,
            workflowRunId: updated.workflowRunId ?? undefined,
          }
        );
        return { approved: true, actionId, pgBossJobId: jobId };
      }

      if (op === "reject") {
        const [updated] = await db
          .update(actionQueue)
          .set({
            status: "rejected",
            approvedBy: user.id,
            approvedAt: new Date(),
          })
          .where(
            and(
              eq(actionQueue.id, actionId),
              eq(actionQueue.projectId, project.id)
            )
          )
          .returning();
        if (!updated) throw new Error("Action not found.");
        return { rejected: true, actionId };
      }

      throw new Error(`Unsupported operation '${op}'`);
    }

    default:
      throw new Error(`Unknown MCP tool '${name}'`);
  }
}

export const mcpRoutes = new Hono();

mcpRoutes.get("/mcp", (c) => {
  const issuer = (process.env.BETTER_AUTH_URL ?? "http://localhost:4000").replace(
    /\/+$/,
    ""
  );
  return c.json({
    name: "ParrotRank Remote MCP Server",
    protocol: "streamable-http",
    protocolVersion: "2025-03-26",
    oauthProtectedResource: `${issuer}/.well-known/oauth-protected-resource`,
    toolsCount: MCP_TOOLS.length,
  });
});

mcpRoutes.delete("/mcp", (c) => c.body(null, 204));

mcpRoutes.post("/mcp", async (c) => {
  const issuer = (process.env.BETTER_AUTH_URL ?? "http://localhost:4000").replace(
    /\/+$/,
    ""
  );
  const user = await resolveMcpUser(c.req.raw);
  if (!user) {
    c.header(
      "WWW-Authenticate",
      `Bearer resource_metadata="${issuer}/.well-known/oauth-protected-resource"`
    );
    return c.json(
      {
        jsonrpc: "2.0",
        error: { code: -32001, message: "Unauthorized — OAuth 2.1 Bearer token required" },
        id: null,
      },
      401
    );
  }

  const body = (await c.req.json().catch(() => null)) as JsonRpcRequest | null;
  if (!body || body.jsonrpc !== "2.0" || !body.method) {
    return c.json(
      {
        jsonrpc: "2.0",
        error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" },
        id: body?.id ?? null,
      },
      400
    );
  }

  const id = body.id ?? null;

  if (body.method === "initialize") {
    return c.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: { listChanged: false } },
        serverInfo: {
          name: "parrotrank",
          version: "0.1.0",
        },
      },
    });
  }

  if (body.method === "notifications/initialized") {
    return c.body(null, 202);
  }

  if (body.method === "ping") {
    return c.json({ jsonrpc: "2.0", id, result: {} });
  }

  if (body.method === "tools/list") {
    return c.json({
      jsonrpc: "2.0",
      id,
      result: { tools: MCP_TOOLS },
    });
  }

  if (body.method === "tools/call") {
    const toolName = String(body.params?.name ?? "");
    const toolArgs =
      (body.params?.arguments as Record<string, unknown> | undefined) ?? {};
    try {
      const output = await executeMcpTool(user, toolName, toolArgs);
      return c.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
          isError: false,
        },
      });
    } catch (err) {
      return c.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: err instanceof Error ? err.message : String(err),
            },
          ],
          isError: true,
        },
      });
    }
  }

  return c.json(
    {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${body.method}` },
    },
    404
  );
});
