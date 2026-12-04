import test from "node:test";
import assert from "node:assert/strict";
import {
  authorizeWorkspaceAccess,
  billingErrorStatus,
  isTokenScopedOutsideWorkspace,
  isValidUuid,
  isWorkspaceAdminRole,
  redactProjectForRole,
} from "./v1/guards.js";
import { parseApiKeyWorkspaceId } from "./v1/workspaces.js";
import { createActionsRoutes } from "./v1/actions.js";
import type { AuthUserContext } from "../middleware/auth.js";

test("isValidUuid validates standard UUIDs and rejects malformed IDs that cause Postgres 22P02 500s", () => {
  assert.equal(isValidUuid("11111111-2222-4333-8444-555555555555"), true);
  assert.equal(isValidUuid("ABCDEF12-3456-7890-ABCD-EF1234567890"), true);
  assert.equal(isValidUuid("not-a-uuid"), false);
  assert.equal(isValidUuid("11111111-2222-4333-8444-55555555555"), false);
  assert.equal(isValidUuid("'; DROP TABLE projects;--"), false);
  assert.equal(isValidUuid(""), false);
  assert.equal(isValidUuid(undefined), false);
});

test("workspace scoping and RBAC helpers enforce isolation and redact edgeIngestToken for members", async () => {
  const wsA = "11111111-2222-4333-8444-555555555555";
  const wsB = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

  const scopedTokenUser: AuthUserContext = {
    id: "user_1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "oauth",
    workspaceId: wsA,
  };

  assert.equal(isTokenScopedOutsideWorkspace(scopedTokenUser, wsA), false);
  assert.equal(isTokenScopedOutsideWorkspace(scopedTokenUser, wsB), true);

  // Invalid UUID returns 400 immediately before DB lookup
  const badUuid = await authorizeWorkspaceAccess(scopedTokenUser, "not-a-uuid");
  assert.equal(badUuid.ok, false);
  if (!badUuid.ok) assert.equal(badUuid.status, 400);

  // Cross-workspace scoped token returns 403 immediately before DB lookup
  const crossWs = await authorizeWorkspaceAccess(scopedTokenUser, wsB);
  assert.equal(crossWs.ok, false);
  if (!crossWs.ok) assert.equal(crossWs.status, 403);

  // RBAC role check and edgeIngestToken redaction
  assert.equal(isWorkspaceAdminRole("owner"), true);
  assert.equal(isWorkspaceAdminRole("admin"), true);
  assert.equal(isWorkspaceAdminRole("member"), false);

  const project = {
    id: wsA,
    name: "Demo",
    edgeIngestToken: "pr_edge_secret_value",
  };
  assert.equal(
    redactProjectForRole(project, "owner").edgeIngestToken,
    "pr_edge_secret_value"
  );
  assert.equal(
    redactProjectForRole(project, "admin").edgeIngestToken,
    "pr_edge_secret_value"
  );
  assert.equal(redactProjectForRole(project, "member").edgeIngestToken, null);
});

test("billingErrorStatus maps spend caps to 429 and paywall/quota failures to 402", () => {
  assert.equal(billingErrorStatus("GLOBAL_SPEND_CAP_EXCEEDED"), 429);
  assert.equal(billingErrorStatus("WORKSPACE_SPEND_CAP_EXCEEDED"), 429);
  assert.equal(billingErrorStatus("PLAN_UPGRADE_REQUIRED"), 402);
  assert.equal(billingErrorStatus("SUBSCRIPTION_INACTIVE"), 402);
  assert.equal(billingErrorStatus("TRIAL_EXPIRED"), 402);
  assert.equal(billingErrorStatus("FEATURE_NOT_IN_PLAN"), 402);
  assert.equal(billingErrorStatus("QUOTA_EXCEEDED"), 402);
});

test("parseApiKeyWorkspaceId extracts workspaceId safely from apikey metadata JSON", () => {
  assert.equal(
    parseApiKeyWorkspaceId(JSON.stringify({ workspaceId: "ws_123" })),
    "ws_123"
  );
  assert.equal(parseApiKeyWorkspaceId("{malformed json"), null);
  assert.equal(parseApiKeyWorkspaceId(JSON.stringify({ other: true })), null);
  assert.equal(parseApiKeyWorkspaceId(null), null);
});

test("actions routes block non-session tokens from HITL approve/reject, prevent path traversal, and refund quota on enqueue failure", async () => {
  const projectId = "11111111-2222-4333-8444-555555555555";
  const actionId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const workspaceId = "22222222-3333-4444-8555-666666666666";

  // 1. OAuth Bearer token MUST be blocked from approving or rejecting actions (403)
  const oauthRoutes = createActionsRoutes({
    authMiddleware: async (c, next) => {
      c.set("authUser", {
        id: "user_1",
        email: "a@example.com",
        name: "Alice",
        authMethod: "oauth",
        workspaceId,
      });
      await next();
    },
  });

  const oauthApprove = await oauthRoutes.request(
    `/projects/${projectId}/actions/${actionId}/approve`,
    { method: "POST" }
  );
  assert.equal(oauthApprove.status, 403);

  const oauthReject = await oauthRoutes.request(
    `/projects/${projectId}/actions/${actionId}/reject`,
    { method: "POST" }
  );
  assert.equal(oauthReject.status, 403);

  // 2. Comparison job rejects unsafe targetPath (.github/workflows) and refunds quota if enqueue fails
  const refunded: Array<{ wsId: string; source: string }> = [];
  const mockDb = {
    insert() {
      return {
        values() {
          return {
            async returning() {
              return [{ id: "run_1" }];
            },
          };
        },
      };
    },
    update() {
      return {
        set() {
          return {
            async where() {
              return [];
            },
          };
        },
      };
    },
  };

  const sessionRoutes = createActionsRoutes({
    authMiddleware: async (c, next) => {
      c.set("authUser", {
        id: "user_1",
        email: "a@example.com",
        name: "Alice",
        authMethod: "session",
      });
      await next();
    },
    authorizeProjectFn: async () => ({
      ok: true,
      project: {
        id: projectId,
        workspaceId,
      } as never,
      membership: { role: "owner" },
    }),
    getDbFn: () =>
      mockDb as unknown as ReturnType<typeof import("@parrotrank/db").getDb>,
    consumeQuotaFn: async () => ({
      allowed: true,
      source: "burst",
      code: "OK",
    }),
    refundQuotaFn: async (wsId, source) => {
      refunded.push({ wsId, source });
    },
    enqueueFn: async () => {
      throw new Error("pg-boss unavailable");
    },
  });

  // Unsafe GitHub workflow targetPath rejected with 400 before quota consumption
  const badPath = await sessionRoutes.request(
    `/projects/${projectId}/jobs/comparison`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        competitorName: "Rival",
        targetPath: ".github/workflows/ci.yml",
      }),
    }
  );
  assert.equal(badPath.status, 400);
  assert.equal(refunded.length, 0);

  // Safe targetPath where enqueue throws -> returns 503 AND refunds consumed burst credit!
  const enqueueFail = await sessionRoutes.request(
    `/projects/${projectId}/jobs/comparison`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        competitorName: "Rival",
        targetPath: "content/vs/rival.mdx",
      }),
    }
  );
  assert.equal(enqueueFail.status, 503);
  assert.deepEqual(refunded, [{ wsId: workspaceId, source: "burst" }]);
});

test("actions routes treat null jobId from enqueueWorkflowJob as failure: refunds quota and rolls back approval", async () => {
  const projectId = "11111111-2222-4333-8444-555555555555";
  const actionId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const workspaceId = "22222222-3333-4444-8555-666666666666";

  const refunded: Array<{ wsId: string; source: string }> = [];
  const updatePayloads: Array<Record<string, unknown>> = [];

  const mockDb = {
    insert() {
      return {
        values() {
          return {
            async returning() {
              return [{ id: "run_null_job" }];
            },
          };
        },
      };
    },
    update() {
      return {
        set(payload: Record<string, unknown>) {
          updatePayloads.push(payload);
          return {
            where() {
              const p = Promise.resolve([]);
              return Object.assign(p, {
                async returning() {
                  return [
                    {
                      id: actionId,
                      projectId,
                      status: "approved",
                      workflowRunId: "run_null_job",
                    },
                  ];
                },
              });
            },
          };
        },
      };
    },
  };

  const routes = createActionsRoutes({
    authMiddleware: async (c, next) => {
      c.set("authUser", {
        id: "user_owner",
        email: "owner@example.com",
        name: "Owner",
        authMethod: "session",
      });
      await next();
    },
    authorizeProjectFn: async () => ({
      ok: true,
      project: {
        id: projectId,
        workspaceId,
      } as never,
      membership: { role: "owner" },
    }),
    getDbFn: () =>
      mockDb as unknown as ReturnType<typeof import("@parrotrank/db").getDb>,
    consumeQuotaFn: async () => ({
      allowed: true,
      source: "monthly",
      code: "OK",
    }),
    refundQuotaFn: async (wsId, source) => {
      refunded.push({ wsId, source });
    },
    enqueueFn: async () => null,
  });

  // 1. Comparison job where enqueue returns null -> 503, quota refunded, workflow run marked failed
  const compRes = await routes.request(
    `/projects/${projectId}/jobs/comparison`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        competitorName: "Rival",
        targetPath: "content/vs/rival.mdx",
      }),
    }
  );
  assert.equal(compRes.status, 503);
  assert.deepEqual(refunded, [{ wsId: workspaceId, source: "monthly" }]);
  assert.ok(
    updatePayloads.some((p) => p.status === "failed"),
    "Expected workflow_runs status to be marked failed on null jobId"
  );

  // 2. Action approve where enqueue returns null -> 503 and action_queue rolled back to pending_approval
  updatePayloads.length = 0;
  const approveRes = await routes.request(
    `/projects/${projectId}/actions/${actionId}/approve`,
    { method: "POST" }
  );
  assert.equal(approveRes.status, 503);
  assert.ok(
    updatePayloads.some(
      (p) =>
        p.status === "pending_approval" &&
        p.approvedBy === null &&
        p.approvedAt === null
    ),
    "Expected action_queue to be rolled back to pending_approval on null jobId"
  );
});
