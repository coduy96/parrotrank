import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { getParrotRankMode, validateRuntimeEnv } from "@parrotrank/core";
import { getDb, sql } from "@parrotrank/db";
import { auth } from "./auth/index.js";
import { createRateLimiter, securityHeaders } from "./middleware/security.js";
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

const BOOT_TIME = Date.now();

function resolveCorsOrigins(): string[] {
  const configured = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  const defaults = [
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    "http://localhost:3000",
  ];
  return Array.from(new Set([...defaults, ...configured]));
}

export function createApp() {
  const app = new Hono();

  app.use("*", logger());
  app.use("*", securityHeaders());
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
    })
  );

  // Scoped rate limiters protecting public & sensitive surfaces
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
    "/mcp",
    createRateLimiter({ keyPrefix: "mcp", max: 120, windowMs: 60_000 })
  );
  app.use(
    "/ingest/*",
    createRateLimiter({ keyPrefix: "ingest", max: 300, windowMs: 60_000 })
  );

  app.get("/health", async (c) => {
    let dbOk = false;
    try {
      await getDb().execute(sql`SELECT 1`);
      dbOk = true;
    } catch {
      dbOk = false;
    }
    const envReport = validateRuntimeEnv();
    return c.json(
      {
        status: dbOk ? "ok" : "degraded",
        service: "parrotrank-api",
        version: "0.1.0",
        mode: getParrotRankMode(),
        billing:
          envReport.mode === "cloud" && envReport.polarConfigured
            ? "polar_cloud"
            : "self_hosted_byok",
        database: dbOk ? "connected" : "unreachable",
        providersConfigured: envReport.configuredProviders,
        githubAppReady: envReport.githubAppConfigured,
        uptimeSeconds: Math.floor((Date.now() - BOOT_TIME) / 1000),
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
