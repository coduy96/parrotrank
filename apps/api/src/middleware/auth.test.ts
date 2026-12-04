import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import {
  enforceBearerScope,
  hasScope,
  type AppVariables,
  type AuthUserContext,
} from "./auth.js";

function createTestApp(
  authUser: AuthUserContext,
  projectWorkspaces: Record<string, string> = {}
) {
  const app = new Hono<{ Variables: AppVariables }>();
  app.use("*", async (c, next) => {
    c.set("authUser", authUser);
    await next();
  });
  app.use(
    "/v1/*",
    enforceBearerScope({
      lookupProjectWorkspaceId: async (projectId) =>
        projectWorkspaces[projectId] ?? null,
    })
  );
  app.get("/v1/workspaces/:workspaceId/projects", (c) => c.json({ ok: true }));
  app.post("/v1/workspaces/:workspaceId/projects", (c) => c.json({ ok: true }));
  app.get("/v1/projects/:projectId", (c) => c.json({ ok: true }));
  app.post("/v1/projects/:projectId/prompts", (c) => c.json({ ok: true }));
  return app;
}

test("hasScope checks OAuth scopes fail-closed while allowing session and unrestricted api_key", () => {
  const sessionUser: AuthUserContext = {
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "session",
  };
  assert.equal(hasScope(sessionUser, "read"), true);
  assert.equal(hasScope(sessionUser, "write"), true);
  assert.equal(hasScope(sessionUser, "mcp"), true);

  const apiKeyUser: AuthUserContext = {
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "api_key",
    workspaceId: "ws-1",
  };
  assert.equal(hasScope(apiKeyUser, "read"), true);
  assert.equal(hasScope(apiKeyUser, "mcp"), true);

  const readOnlyOAuth: AuthUserContext = {
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "oauth",
    scopes: ["read"],
  };
  assert.equal(hasScope(readOnlyOAuth, "read"), true);
  assert.equal(hasScope(readOnlyOAuth, "write"), false);
  assert.equal(hasScope(readOnlyOAuth, "mcp"), false);

  const emptyOAuth: AuthUserContext = {
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "oauth",
  };
  assert.equal(hasScope(emptyOAuth, "read"), false);
});

test("enforceBearerScope enforces OAuth read/write scopes per HTTP method", async () => {
  const readOnlyApp = createTestApp({
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "oauth",
    scopes: ["read"],
    workspaceId: "ws-1",
  });

  const getRes = await readOnlyApp.request("/v1/workspaces/ws-1/projects");
  assert.equal(getRes.status, 200);

  const postRes = await readOnlyApp.request("/v1/workspaces/ws-1/projects", {
    method: "POST",
  });
  assert.equal(postRes.status, 403);

  const writeOnlyApp = createTestApp({
    id: "u1",
    email: "a@example.com",
    name: "Alice",
    authMethod: "oauth",
    scopes: ["write"],
    workspaceId: "ws-1",
  });

  const blockedGet = await writeOnlyApp.request("/v1/workspaces/ws-1/projects");
  assert.equal(blockedGet.status, 403);

  const allowedPost = await writeOnlyApp.request(
    "/v1/workspaces/ws-1/projects",
    { method: "POST" }
  );
  assert.equal(allowedPost.status, 200);
});

test("enforceBearerScope blocks cross-workspace access for workspace-pinned Bearer tokens", async () => {
  const projWs1 = "11111111-1111-4111-8111-111111111111";
  const projWs2 = "22222222-2222-4222-8222-222222222222";

  const app = createTestApp(
    {
      id: "u1",
      email: "a@example.com",
      name: "Alice",
      authMethod: "oauth",
      scopes: ["read", "write", "mcp"],
      workspaceId: "ws-1",
    },
    {
      [projWs1]: "ws-1",
      [projWs2]: "ws-2",
    }
  );

  // Matching workspace passes
  assert.equal(
    (await app.request("/v1/workspaces/ws-1/projects")).status,
    200
  );
  assert.equal((await app.request(`/v1/projects/${projWs1}`)).status, 200);

  // Mismatched workspace URL blocked immediately with 403
  assert.equal(
    (await app.request("/v1/workspaces/ws-2/projects")).status,
    403
  );
  assert.equal(
    (
      await app.request("/v1/workspaces/ws-2/projects", {
        method: "POST",
      })
    ).status,
    403
  );

  // Mismatched project belonging to ws-2 blocked immediately with 403
  assert.equal((await app.request(`/v1/projects/${projWs2}`)).status, 403);
  assert.equal(
    (
      await app.request(`/v1/projects/${projWs2}/prompts`, {
        method: "POST",
      })
    ).status,
    403
  );
});
