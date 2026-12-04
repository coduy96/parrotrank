import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema/index.js";

export type ParrotRankDb = NodePgDatabase<typeof schema>;

let cachedPool: Pool | null = null;
let cachedDb: ParrotRankDb | null = null;

export function getDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ??
    "postgresql://parrotrank:parrotrank@localhost:5432/parrotrank"
  );
}

export function createDb(databaseUrl = getDatabaseUrl()): {
  pool: Pool;
  db: ParrotRankDb;
} {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 15,
    statement_timeout: 15_000,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

export function getDb(): ParrotRankDb {
  if (!cachedDb) {
    const created = createDb();
    cachedPool = created.pool;
    cachedDb = created.db;
  }
  return cachedDb;
}

export async function closeDb(): Promise<void> {
  if (cachedPool) {
    await cachedPool.end();
    cachedPool = null;
    cachedDb = null;
  }
}
