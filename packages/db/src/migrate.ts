import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb } from "./client.js";

export async function runMigrations(databaseUrl?: string): Promise<void> {
  const { pool, db } = createDb(databaseUrl);
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const migrationsFolder = path.resolve(currentDir, "../drizzle");
  try {
    await migrate(db, { migrationsFolder });
    console.log("[parrotrank/db] Migrations applied successfully.");
  } finally {
    await pool.end();
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  runMigrations().catch((err) => {
    console.error("[parrotrank/db] Migration failed:", err);
    process.exit(1);
  });
}
