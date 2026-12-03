import { PgBoss } from "pg-boss";
import { assertValidRuntimeEnv, getParrotRankMode } from "@parrotrank/core";
import { closeDb, getDatabaseUrl } from "@parrotrank/db";
import { registerWorkers } from "./jobs.js";

assertValidRuntimeEnv("parrotrank/worker");

const boss = new PgBoss({
  connectionString: getDatabaseUrl(),
});

boss.on("error", (err) => {
  console.error("[parrotrank/worker] pg-boss error:", err);
});

async function main() {
  console.log(
    `[parrotrank/worker] Starting pg-boss durable runner (mode=${getParrotRankMode()})...`
  );
  await boss.start();
  await registerWorkers(boss);
  console.log("[parrotrank/worker] All queues & daily schedules registered.");
}

async function shutdown(signal: string) {
  console.log(`[parrotrank/worker] Received ${signal}, stopping...`);
  await boss.stop();
  await closeDb();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

main().catch((err) => {
  console.error("[parrotrank/worker] Fatal startup error:", err);
  process.exit(1);
});
