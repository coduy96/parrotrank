import { serve } from "@hono/node-server";
import { closeDb } from "@parrotrank/db";
import { assertValidRuntimeEnv, getParrotRankMode } from "@parrotrank/core";
import { createApp } from "./app.js";
import { stopQueueBoss } from "./queue/boss.js";

const envReport = assertValidRuntimeEnv("parrotrank/api");
if (envReport.configuredAuthProviders.length === 0) {
  console.warn(
    "[parrotrank/api] ENV WARN: No OAuth providers (GOOGLE_CLIENT_* or GITHUB_CLIENT_*) configured — browser sign-in will remain disabled until at least one provider is set."
  );
}

const port = Number(process.env.API_PORT ?? 4000);
const app = createApp();

const server = serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    console.log(
      `[parrotrank/api] Listening on http://localhost:${info.port} (mode=${getParrotRankMode()}, auth=${envReport.configuredAuthProviders.join(",") || "none"}, providers=${envReport.configuredProviders.join(",") || "byok"})`
    );
  }
);

async function shutdown(signal: string) {
  console.log(`[parrotrank/api] Received ${signal}, shutting down cleanly...`);
  server.close();
  await stopQueueBoss();
  await closeDb();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
