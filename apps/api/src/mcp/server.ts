import { Hono } from "hono";
import {
  isSafeRepoFilePath,
  publicDomainSchema,
  runTechnicalAeoAudit,
  upsertMemorySchema,
  WORKFLOW_QUEUES,
} from "@parrotrank/core";
import {
  actionQueue,
  and,
  assertCloudEntitlement,
  assertSpendWithinCap,
  brandMemory,
  citationSources,
  consumeContentGenerationQuota,
  count,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  member,
  projects,
  refundContentGenerationQuota,
  technicalAudits,
  visibilityChecks,
  workflowRuns,
} from "@parrotrank/db";
import {
  hasScope,
  resolveBearerUser,
  type AuthUserContext,
} from "../middleware/auth.js";
import { auth } from "../auth/index.js";
import { enqueueWorkflowJob } from "../queue/boss.js";

export const MAX_BRAND_MEMORY_CONTENT_LENGTH = 2000;
export const MAX_BRAND_MEMORY_ROWS_PER_PROJECT = 30;
export const SWEEP_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export const MCP_TOOLS = [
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
      "Enqueue an immediate multi-LLM visibility sweep across all tracked buyer prompts for a project (subject to plan entitlement, spend caps, and 15-minute cooldown).",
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
      "List or save persistent Brand Memory rules (voice, positioning, proof_points, winning_format, do_not_say; max 2,000 chars each, max 30 entries per project) used across drafts and agents.",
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
        content: {
          type: "string",
          description: "Rule content (max 2,000 characters)",
        },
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
        targetPath: {
          type: "string",
          description:
            "Optional safe repo-relative content path (.md, .mdx, .txt, .json, .jsonld)",
        },
      },
    },
  },
  {
    name: "review_action_queue",
    description:
      "List actions waiting in the Human-in-the-Loop Approval Queue, or reject an action. Approving actions to open GitHub PRs must be performed by a human in the ParrotRank web dashboard (/app).",
    inputSchema: {
      type: "object",
      required: ["project", "operation"],
      properties: {
        project: { type: "string", description: "Project slug or UUID" },
        operation: { type: "string", enum: ["list", "reject"] },
        actionId: { type: "string" },
      },
    },
  },
] as const;

export function getRequiredScopesForMcpTool(
  name: string,
  args: Record<string, unknown> = {}
): string[] {
  switch (name) {
    case "list_projects":
    case "get_visibility_report":
    case "get_offsite_citation_gaps":
      return ["mcp", "read"];
    case "manage_brand_memory":
      return String(args.operation ?? "list") === "set"
        ? ["mcp", "write"]
        : ["mcp", "read"];
    case "review_action_queue": {
      const op = String(args.operation ?? "list");
      return op === "list" ? ["mcp", "read"] : ["mcp", "write"];
    }
    case "run_visibility_check":
    case "run_technical_aeo_audit":
    case "generate_comparison_page":
      return ["mcp", "write"];
    default:
      return ["mcp"];
  }
}

export function assertMcpToolScopes(
  user: AuthUserContext,
  name: string,
  args: Record<string, unknown> = {}
): void {
  const required = getRequiredScopesForMcpTool(name, args);
  const missing = required.filter((scope) => !hasScope(user, scope));
  if (missing.length > 0) {
    throw new Error(
      `Forbidden: insufficient OAuth scope for tool '${name}' (missing: ${missing.join(", ")}).`
    );
  }
}

/**
 * Pure helper enforcing token-level workspace isolation when authUser.workspaceId is pinned.
 */
export function filterAccessibleWorkspaceIds(
  user: AuthUserContext,
  memberWorkspaceIds: string[]
): string[] {
  if (user.workspaceId) {
    return memberWorkspaceIds.includes(user.workspaceId)
      ? [user.workspaceId]
      : [];
  }
  return memberWorkspaceIds;
}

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

async function getAccessibleWorkspaceIds(
  user: AuthUserContext
): Promise<string[]> {
  const db = getDb();
  if (user.workspaceId) {
    const [row] = await db
      .select({ organizationId: member.organizationId })
      .from(member)
      .where(
        and(
          eq(member.userId, user.id),
          eq(member.organizationId, user.workspaceId)
        )
      )
      .limit(1);
    return row ? [row.organizationId] : [];
  }

  const rows = await db
    .select({ organizationId: member.organizationId })
    .from(member)
    .where(eq(member.userId, user.id));
  return filterAccessibleWorkspaceIds(
    user,
    rows.map((r) => r.organizationId)
  );
}

async function resolveUserProject(user: AuthUserContext, slugOrId: string) {
  const wsIds = await getAccessibleWorkspaceIds(user);
  if (wsIds.length === 0) return null;
  const db = getDb();
  const list = await db
    .select()
    .from(projects)
    .where(inArray(projects.workspaceId, wsIds));
  return (
    list.find(
      (p) => p.id === slugOrId || p.slug === slugOrId || p.domain === slugOrId
    ) ?? null
  );
}

export async function executeMcpTool(
  user: AuthUserContext,
  name: string,
  args: Record<string, unknown>
): Promise<unknown> {
  // Enforce MCP & read/write OAuth scopes on every tool call
  assertMcpToolScopes(user, name, args);

  // Hard Human-in-the-Loop policy: never allow AI agents to self-approve actions over MCP
  if (
    name === "review_action_queue" &&
    String(args.operation ?? "").trim() === "approve"
  ) {
    throw new Error(
      "Human-in-the-Loop policy: AI agents cannot approve actions via MCP. Approval must be performed by a human in the ParrotRank web dashboard (/app) using a browser session."
    );
  }

  const db = getDb();
  const apiBase = (process.env.BETTER_AUTH_URL ?? "http://localhost:4000").replace(
    /\/+$/,
    ""
  );

  if (name === "list_projects") {
    const wsIds = await getAccessibleWorkspaceIds(user);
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
  const project = await resolveUserProject(user, projectRef);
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
      const entitlement = await assertCloudEntitlement(
        project.workspaceId,
        "ai_probe"
      );
      if (!entitlement.allowed) {
        throw new Error(
          entitlement.reason ??
            `Visibility sweep blocked (${entitlement.code}).`
        );
      }

      const spendCheck = await assertSpendWithinCap(
        project.workspaceId,
        entitlement.planTier
      );
      if (!spendCheck.allowed) {
        throw new Error(
          spendCheck.reason ??
            `Daily AI spend protection cap reached (${spendCheck.code}).`
        );
      }

      // Enforce active-run lock (no overlapping sweeps on the same project)
      const [activeSweep] = await db
        .select({ id: workflowRuns.id, status: workflowRuns.status })
        .from(workflowRuns)
        .where(
          and(
            eq(workflowRuns.projectId, project.id),
            eq(workflowRuns.workflowType, "daily_visibility_sweep"),
            inArray(workflowRuns.status, ["queued", "running"])
          )
        )
        .limit(1);

      if (activeSweep) {
        throw new Error(
          `A visibility sweep (${activeSweep.id}) is already ${activeSweep.status} for this project. Wait for it to finish before queueing another.`
        );
      }

      // Enforce 15-minute cooldown between manual sweeps per project
      const [latestSweep] = await db
        .select({ id: workflowRuns.id, createdAt: workflowRuns.createdAt })
        .from(workflowRuns)
        .where(
          and(
            eq(workflowRuns.projectId, project.id),
            eq(workflowRuns.workflowType, "daily_visibility_sweep")
          )
        )
        .orderBy(desc(workflowRuns.createdAt))
        .limit(1);

      if (latestSweep) {
        const elapsedMs = Date.now() - latestSweep.createdAt.getTime();
        if (elapsedMs < SWEEP_COOLDOWN_MS) {
          const waitMinutes = Math.max(
            1,
            Math.ceil((SWEEP_COOLDOWN_MS - elapsedMs) / 60_000)
          );
          throw new Error(
            `Visibility sweep cooldown active. Please wait ~${waitMinutes} minute(s) before triggering another sweep for this project.`
          );
        }
      }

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

      if (!jobId) {
        if (run) {
          await db
            .update(workflowRuns)
            .set({
              status: "failed",
              errorMessage: "Failed to enqueue visibility sweep job",
              finishedAt: new Date(),
            })
            .where(eq(workflowRuns.id, run.id));
        }
        throw new Error(
          "Failed to enqueue visibility sweep job. Please retry shortly."
        );
      }

      if (run) {
        await db
          .update(workflowRuns)
          .set({ pgBossJobId: jobId })
          .where(eq(workflowRuns.id, run.id));
      }

      return {
        queued: true,
        workflowRunId: run?.id,
        pgBossJobId: jobId,
      };
    }

    case "get_offsite_citation_gaps": {
      const entitlement = await assertCloudEntitlement(
        project.workspaceId,
        "offsite_radar"
      );
      if (!entitlement.allowed) {
        throw new Error(
          entitlement.reason ??
            `Off-Site Citation Radar is not enabled for this workspace (${entitlement.code}).`
        );
      }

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
        const rawContent =
          typeof args.content === "string" ? args.content.trim() : "";
        if (rawContent.length > MAX_BRAND_MEMORY_CONTENT_LENGTH) {
          throw new Error(
            `Brand memory content exceeds maximum length of ${MAX_BRAND_MEMORY_CONTENT_LENGTH} characters.`
          );
        }

        const parsed = upsertMemorySchema.safeParse({
          category: args.category,
          key: args.key,
          content: rawContent,
          source: "agent",
        });
        if (!parsed.success) {
          throw new Error(
            `Invalid brand memory input: ${parsed.error.issues.map((i) => i.message).join("; ")}`
          );
        }

        const { category, key, content } = parsed.data;

        // Enforce max 30 brand_memory rows per project for new entries (updates to existing keys stay allowed)
        const [existingEntry] = await db
          .select({ id: brandMemory.id })
          .from(brandMemory)
          .where(
            and(
              eq(brandMemory.projectId, project.id),
              eq(brandMemory.category, category),
              eq(brandMemory.key, key)
            )
          )
          .limit(1);

        if (!existingEntry) {
          const [rowCount] = await db
            .select({ total: count() })
            .from(brandMemory)
            .where(eq(brandMemory.projectId, project.id));

          if ((rowCount?.total ?? 0) >= MAX_BRAND_MEMORY_ROWS_PER_PROJECT) {
            throw new Error(
              `Brand memory limit reached (max ${MAX_BRAND_MEMORY_ROWS_PER_PROJECT} entries per project). Update or delete an existing rule before adding a new one.`
            );
          }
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

      if (op !== "list") {
        throw new Error(`Unsupported operation '${op}'`);
      }

      const memories = await db
        .select()
        .from(brandMemory)
        .where(eq(brandMemory.projectId, project.id))
        .orderBy(desc(brandMemory.updatedAt))
        .limit(MAX_BRAND_MEMORY_ROWS_PER_PROJECT);
      return { memories };
    }

    case "generate_comparison_page": {
      const competitorName = String(args.competitorName ?? "").trim();
      if (!competitorName || competitorName.length > 120) {
        throw new Error("competitorName is required (1-120 characters)");
      }

      let competitorDomain: string | undefined;
      if (
        typeof args.competitorDomain === "string" &&
        args.competitorDomain.trim().length > 0
      ) {
        const parsedDomain = publicDomainSchema.safeParse(args.competitorDomain);
        if (!parsedDomain.success) {
          throw new Error(
            "Invalid competitorDomain: must be a valid public hostname."
          );
        }
        competitorDomain = parsedDomain.data;
      }

      let targetPath: string | undefined;
      if (args.targetPath !== undefined && args.targetPath !== null) {
        const candidatePath = String(args.targetPath).trim();
        if (candidatePath.length > 0) {
          if (!isSafeRepoFilePath(candidatePath)) {
            throw new Error(
              "Invalid targetPath: must be a safe repo-relative .md/.mdx/.txt/.json/.jsonld path without '..' or hidden directories."
            );
          }
          targetPath = candidatePath;
        }
      }

      const pageType =
        args.pageType === "alternative" ? "alternative" : "comparison";

      const quota = await consumeContentGenerationQuota(project.workspaceId);
      if (!quota.allowed) {
        throw new Error(
          quota.reason ?? `Content generation blocked (${quota.code}).`
        );
      }

      let runId: string | undefined;
      try {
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
              competitorDomain,
              pageType,
              targetPath,
            },
          })
          .returning();
        runId = run?.id;

        const jobId = await enqueueWorkflowJob(
          WORKFLOW_QUEUES.CONTENT_COMPARISON,
          {
            workflowRunId: runId,
            projectId: project.id,
            competitorName,
            competitorDomain,
            pageType,
            targetPath,
          }
        );

        if (!jobId) {
          throw new Error("Queue returned null job ID");
        }

        if (runId) {
          await db
            .update(workflowRuns)
            .set({ pgBossJobId: jobId })
            .where(eq(workflowRuns.id, runId));
        }

        return {
          queued: true,
          status: "pending_approval_after_generation",
          workflowRunId: runId,
          pgBossJobId: jobId,
        };
      } catch (err) {
        if (quota.source) {
          await refundContentGenerationQuota(
            project.workspaceId,
            quota.source
          ).catch(() => {});
        }
        if (runId) {
          await db
            .update(workflowRuns)
            .set({
              status: "failed",
              errorMessage: "Failed to enqueue comparison page job",
              finishedAt: new Date(),
            })
            .where(eq(workflowRuns.id, runId))
            .catch(() => {});
        }
        throw new Error(
          `Failed to enqueue comparison page generation (quota refunded): ${err instanceof Error ? err.message : String(err)}`
        );
      }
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

      if (op === "reject") {
        const actionId = String(args.actionId ?? "").trim();
        if (!actionId || !UUID_REGEX.test(actionId)) {
          throw new Error("A valid UUID actionId is required");
        }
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
              eq(actionQueue.projectId, project.id),
              eq(actionQueue.status, "pending_approval")
            )
          )
          .returning();
        if (!updated) {
          throw new Error("Pending action not found.");
        }
        return { rejected: true, actionId };
      }

      throw new Error(`Unsupported operation '${op}'`);
    }

    default:
      throw new Error(`Unknown MCP tool '${name}'`);
  }
}

export interface McpRouteDependencies {
  resolveUser?: (req: Request) => Promise<AuthUserContext | null>;
  executeTool?: (
    user: AuthUserContext,
    name: string,
    args: Record<string, unknown>
  ) => Promise<unknown>;
}

export function createMcpRoutes(deps: McpRouteDependencies = {}) {
  const resolveUser = deps.resolveUser ?? resolveMcpUser;
  const executeTool = deps.executeTool ?? executeMcpTool;

  const router = new Hono();

  router.get("/mcp", (c) => {
    const issuer = (
      process.env.BETTER_AUTH_URL ?? "http://localhost:4000"
    ).replace(/\/+$/, "");
    return c.json({
      name: "ParrotRank Remote MCP Server",
      protocol: "streamable-http",
      protocolVersion: "2025-03-26",
      oauthProtectedResource: `${issuer}/.well-known/oauth-protected-resource`,
      toolsCount: MCP_TOOLS.length,
    });
  });

  router.delete("/mcp", (c) => c.body(null, 204));

  router.post("/mcp", async (c) => {
    const issuer = (
      process.env.BETTER_AUTH_URL ?? "http://localhost:4000"
    ).replace(/\/+$/, "");
    const user = await resolveUser(c.req.raw);
    if (!user) {
      c.header(
        "WWW-Authenticate",
        `Bearer resource_metadata="${issuer}/.well-known/oauth-protected-resource"`
      );
      return c.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32001,
            message: "Unauthorized — OAuth 2.1 Bearer token required",
          },
          id: null,
        },
        401
      );
    }

    if (!hasScope(user, "mcp")) {
      return c.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32003,
            message: "Forbidden — OAuth token missing required 'mcp' scope",
          },
          id: null,
        },
        403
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
        const output = await executeTool(user, toolName, toolArgs);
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

  return router;
}

export const mcpRoutes = createMcpRoutes();
