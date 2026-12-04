import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { compress } from "hono/compress";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { getDb, sql } from "@parrotrank/db";
import { auth } from "./auth/index.js";
import {
  enforceBearerScope,
  requireAuth,
  type AppVariables,
} from "./middleware/auth.js";
import {
  createCsrfOriginGuard,
  createRateLimiter,
  securityHeaders,
} from "./middleware/security.js";
import { workspacesRoutes } from "./routes/v1/workspaces.js";
import { projectsRoutes } from "./routes/v1/projects.js";
import { analyticsRoutes } from "./routes/v1/analytics.js";
import { actionsRoutes } from "./routes/v1/actions.js";
import { billingRoutes } from "./routes/v1/billing.js";
import { publicScanRoutes } from "./routes/public-scan.js";
import { oauthRoutes } from "./routes/oauth.js";
import { mcpRoutes } from "./mcp/server.js";
import { hostedRoutes } from "./routes/hosted.js";
import { webhooksRoutes } from "./routes/webhooks.js";

const DEFAULT_BODY_LIMIT_BYTES = 256 * 1024; // 256 KB
const PROJECT_PATCH_BODY_LIMIT_BYTES = 1024 * 1024; // 1 MB (llmsFullTxtContent up to 500 KB)

export function resolveCorsOrigins(
  env: Record<string, string | undefined> = process.env
): string[] {
  const configured = (env.CORS_ORIGINS ?? "")
    .split(",")
    .map((v) => v.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  const defaults: string[] = [];
  const appUrl = env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (appUrl) {
    defaults.push(appUrl);
  }
  if (env.NODE_ENV !== "production") {
    defaults.push("http://localhost:3000");
  }

  return Array.from(new Set([...defaults, ...configured]));
}

function resolveAllowedCsrfOrigins(): string[] {
  const origins = resolveCorsOrigins();
  const authUrl = process.env.BETTER_AUTH_URL?.trim().replace(/\/+$/, "");
  if (authUrl) {
    origins.push(authUrl);
  }
  if (process.env.NODE_ENV !== "production") {
    origins.push("http://localhost:4000");
  }
  return Array.from(new Set(origins));
}

function isPublicV1Path(pathname: string): boolean {
  return pathname === "/v1/public" || pathname.startsWith("/v1/public/");
}

export function createApp() {
  const app = new Hono<{ Variables: AppVariables }>();

  app.use("*", logger());
  app.use("*", securityHeaders());
  app.use("*", compress());
  app.use(
    "*",
    cors({
      origin: resolveCorsOrigins(),
      allowHeaders: [
        "Content-Type",
        "Authorization",
        "X-ParrotRank-Token",
      ],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
      maxAge: 86400,
    })
  );

  // Scoped rate limiters protecting public, webhook, health, and authenticated surfaces
  app.use(
    "/api/auth/*",
    createRateLimiter({ keyPrefix: "auth", max: 60, windowMs: 60_000 })
  );
  app.use(
    "/oauth/*",
    createRateLimiter({ keyPrefix: "oauth", max: 60, windowMs: 60_000 })
  );
  app.use(
    "/v1/public/*",
    createRateLimiter({ keyPrefix: "public", max: 30, windowMs: 60_000 })
  );
  app.use(
    "/v1/workspaces/*",
    createRateLimiter({ keyPrefix: "workspaces", max: 120, windowMs: 60_000 })
  );
  app.use(
    "/v1/projects/*",
    createRateLimiter({ keyPrefix: "projects", max: 120, windowMs: 60_000 })
  );
  app.use(
    "/mcp",
    createRateLimiter({ keyPrefix: "mcp", max: 120, windowMs: 60_000 })
  );
  app.use(
    "/ingest/*",
    createRateLimiter({ keyPrefix: "ingest", max: 300, windowMs: 60_000 })
  );
  app.use(
    "/h/*",
    createRateLimiter({ keyPrefix: "hosted", max: 120, windowMs: 60_000 })
  );
  app.use(
    "/webhooks/polar",
    createRateLimiter({ keyPrefix: "webhooks_polar", max: 120, windowMs: 60_000 })
  );
  app.use(
    "/health",
    createRateLimiter({ keyPrefix: "health", max: 60, windowMs: 60_000 })
  );

  // Request body size limits (1 MB for PATCH /v1/projects/*, 256 KB default globally)
  const projectPatchBodyLimit = bodyLimit({
    maxSize: PROJECT_PATCH_BODY_LIMIT_BYTES,
    onError: (c) =>
      c.json({ error: "Request body too large (max 1 MB)" }, 413),
  });
  const defaultBodyLimit = bodyLimit({
    maxSize: DEFAULT_BODY_LIMIT_BYTES,
    onError: (c) =>
      c.json({ error: "Request body too large (max 256 KB)" }, 413),
  });
  app.use("*", async (c, next) => {
    if (
      c.req.method.toUpperCase() === "PATCH" &&
      c.req.path.startsWith("/v1/projects/")
    ) {
      return projectPatchBodyLimit(c, next);
    }
    return defaultBodyLimit(c, next);
  });

  // CSRF / Origin protection for cookie-authenticated state-changing requests
  const csrfOriginGuard = createCsrfOriginGuard(resolveAllowedCsrfOrigins);
  app.use("/oauth/approve", csrfOriginGuard);
  app.use("/v1/*", csrfOriginGuard);
  app.use("/mcp", csrfOriginGuard);

  // Enforce Bearer OAuth scopes & workspace scoping on authenticated /v1/* routes
  const bearerScopeGuard = enforceBearerScope();
  app.use("/v1/*", async (c, next) => {
    if (isPublicV1Path(c.req.path)) {
      await next();
      return;
    }
    return requireAuth(c, next);
  });
  app.use("/v1/*", async (c, next) => {
    if (isPublicV1Path(c.req.path)) {
      await next();
      return;
    }
    return bearerScopeGuard(c, next);
  });

  app.get("/health", async (c) => {
    let dbOk = false;
    try {
      await getDb().execute(sql`SELECT 1`);
      dbOk = true;
    } catch {
      dbOk = false;
    }
    c.header("Cache-Control", "no-store");
    return c.json(
      {
        status: dbOk ? "ok" : "degraded",
        timestamp: new Date().toISOString(),
      },
      dbOk ? 200 : 503
    );
  });

  // Better Auth handler (Web sessions, Organizations)
  app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  // OAuth 2.1 Dynamic Client Registration + PKCE (ChatGPT/Claude Marketplace & CLI)
  app.route("/", oauthRoutes);

  // Remote Streamable HTTP MCP Server (/mcp)
  app.route("/", mcpRoutes);

  // Public hosted /llms.txt, AI bot ingest, and referral pixel
  app.route("/", hostedRoutes);

  // Versioned REST API v1 (Web UI, CLI, n8n, Billing & Public Free Tools)
  app.route("/v1", publicScanRoutes);
  app.route("/v1/workspaces", workspacesRoutes);
  app.route("/v1", projectsRoutes);
  app.route("/v1", analyticsRoutes);
  app.route("/v1", actionsRoutes);
  app.route("/v1", billingRoutes);

  // Webhooks (Polar.sh, GitHub App)
  app.route("/webhooks", webhooksRoutes);

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return err.getResponse();
    }
    console.error("[parrotrank/api] Unhandled error:", err);
    return c.json(
      {
        error:
          process.env.NODE_ENV === "production"
            ? "Internal server error"
            : err.message,
      },
      500
    );
  });

  return app;
}
