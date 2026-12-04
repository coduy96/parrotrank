import assert from "node:assert/strict";
import test from "node:test";
import type { AuthUserContext } from "../middleware/auth.js";
import {
  assertMcpToolScopes,
  createMcpRoutes,
  executeMcpTool,
  filterAccessibleWorkspaceIds,
  getRequiredScopesForMcpTool,
  MCP_TOOLS,
} from "./server.js";

test("MCP_TOOLS removes 'approve' from review_action_queue schema", () => {
  const reviewTool = MCP_TOOLS.find((t) => t.name === "review_action_queue");
  assert.ok(reviewTool);
  const opEnum = reviewTool.inputSchema.properties.operation.enum;
  assert.deepEqual(opEnum, ["list", "reject"]);
  assert.equal("confirm" in reviewTool.inputSchema.properties, false);
});

test("executeMcpTool blocks review_action_queue(operation='approve') with explicit HITL error", async () => {
  const user: AuthUserContext = {
    id: "user-1",
    email: "alice@example.com",
    name: "Alice",
    authMethod: "oauth",
    workspaceId: "ws-1",
    scopes: ["read", "write", "mcp"],
  };

  await assert.rejects(
    () =>
      executeMcpTool(user, "review_action_queue", {
        project: "demo-project",
        operation: "approve",
        actionId: "11111111-1111-4111-8111-111111111111",
        confirm: true,
      }),
    /Human-in-the-Loop.*\/app/i
  );
});

test("MCP scope enforcement requires 'mcp' plus 'read'/'write' per tool", async () => {
  assert.deepEqual(getRequiredScopesForMcpTool("list_projects"), [
    "mcp",
    "read",
  ]);
  assert.deepEqual(getRequiredScopesForMcpTool("get_visibility_report"), [
    "mcp",
    "read",
  ]);
  assert.deepEqual(getRequiredScopesForMcpTool("get_offsite_citation_gaps"), [
    "mcp",
    "read",
  ]);
  assert.deepEqual(getRequiredScopesForMcpTool("run_visibility_check"), [
    "mcp",
    "write",
  ]);
  assert.deepEqual(getRequiredScopesForMcpTool("generate_comparison_page"), [
    "mcp",
    "write",
  ]);
  assert.deepEqual(
    getRequiredScopesForMcpTool("manage_brand_memory", { operation: "list" }),
    ["mcp", "read"]
  );
  assert.deepEqual(
    getRequiredScopesForMcpTool("manage_brand_memory", { operation: "set" }),
    ["mcp", "write"]
  );
  assert.deepEqual(
    getRequiredScopesForMcpTool("review_action_queue", { operation: "reject" }),
    ["mcp", "write"]
  );

  const noMcpScopeUser: AuthUserContext = {
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "oauth",
    scopes: ["read", "write"],
  };
  assert.throws(
    () => assertMcpToolScopes(noMcpScopeUser, "list_projects"),
    /missing: mcp/
  );

  const readOnlyMcpUser: AuthUserContext = {
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "oauth",
    scopes: ["mcp", "read"],
  };
  assert.doesNotThrow(() =>
    assertMcpToolScopes(readOnlyMcpUser, "list_projects")
  );
  await assert.rejects(
    () =>
      executeMcpTool(readOnlyMcpUser, "run_visibility_check", {
        project: "demo",
      }),
    /missing: write/
  );
  await assert.rejects(
    () =>
      executeMcpTool(readOnlyMcpUser, "generate_comparison_page", {
        project: "demo",
        competitorName: "Acme",
      }),
    /missing: write/
  );

  const writeOnlyMcpUser: AuthUserContext = {
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "oauth",
    scopes: ["mcp", "write"],
  };
  await assert.rejects(
    () => executeMcpTool(writeOnlyMcpUser, "list_projects", {}),
    /missing: read/
  );
});

test("filterAccessibleWorkspaceIds strictly pins workspace-scoped tokens", () => {
  const scopedUser: AuthUserContext = {
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "oauth",
    workspaceId: "ws-1",
    scopes: ["mcp", "read"],
  };
  assert.deepEqual(
    filterAccessibleWorkspaceIds(scopedUser, ["ws-1", "ws-2", "ws-3"]),
    ["ws-1"]
  );
  assert.deepEqual(
    filterAccessibleWorkspaceIds(scopedUser, ["ws-2", "ws-3"]),
    []
  );

  const sessionUser: AuthUserContext = {
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "session",
  };
  assert.deepEqual(
    filterAccessibleWorkspaceIds(sessionUser, ["ws-1", "ws-2"]),
    ["ws-1", "ws-2"]
  );
});

test("POST /mcp enforces authentication, 'mcp' scope, and blocks approve over JSON-RPC", async () => {
  const unauthRoutes = createMcpRoutes({
    resolveUser: async () => null,
  });
  const unauthRes = await unauthRoutes.request("/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal(unauthRes.status, 401);
  assert.ok(unauthRes.headers.get("www-authenticate")?.includes("Bearer"));

  const missingMcpScopeRoutes = createMcpRoutes({
    resolveUser: async () => ({
      id: "u1",
      email: "a@example.com",
      name: "Alice",
      authMethod: "oauth",
      scopes: ["read", "write"],
    }),
  });
  const forbiddenRes = await missingMcpScopeRoutes.request("/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
  });
  assert.equal(forbiddenRes.status, 403);

  const authorizedMcpRoutes = createMcpRoutes({
    resolveUser: async () => ({
      id: "u1",
      email: "a@example.com",
      name: "Alice",
      authMethod: "oauth",
      workspaceId: "ws-1",
      scopes: ["read", "write", "mcp"],
    }),
  });
  const approveRes = await authorizedMcpRoutes.request("/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "review_action_queue",
        arguments: {
          project: "demo",
          operation: "approve",
          actionId: "11111111-1111-4111-8111-111111111111",
          confirm: true,
        },
      },
    }),
  });
  assert.equal(approveRes.status, 200);
  const rpcBody = (await approveRes.json()) as {
    result: { isError: boolean; content: Array<{ text: string }> };
  };
  assert.equal(rpcBody.result.isError, true);
  assert.match(rpcBody.result.content[0]?.text ?? "", /Human-in-the-Loop.*\/app/i);
});
