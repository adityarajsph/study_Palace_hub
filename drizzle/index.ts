import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Db = PostgresJsDatabase<typeof schema>;

/**
 * One connection pool per server process. It is cached on `globalThis` (not a
 * module variable) so Next's dev hot-reload does not open a new pool on every
 * edit. Created lazily so importing this file never needs DATABASE_URL - routes
 * that cannot reach the DB fail inside their own try/catch instead of at build.
 */
declare global {
  var __spDb: Db | undefined;
}

/**
 * Neon's pooled endpoint (host "<endpoint>-pooler.<region>…neon.tech") is PgBouncer in transaction mode, used by
 * serverless deployments (Vercel). There, consecutive queries may run on different server connections, so named
 * prepared statements are disabled, and idle client connections are closed promptly because a frozen serverless
 * instance cannot keep them alive. Direct and local URLs keep postgres.js defaults. Only transaction-scoped
 * advisory locks are used in this codebase, which transaction pooling supports.
 */
function pooledOptions(url: string): { prepare?: boolean; idle_timeout?: number } {
  let host = "";
  try { host = new URL(url).hostname; } catch { return {}; }
  return /-pooler\./i.test(host) ? { prepare: false, idle_timeout: 20 } : {};
}

export function getDb(): Db {
  if (!globalThis.__spDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not configured");
    const client = postgres(url, { max: 5, ...pooledOptions(url) });
    // query logging is off: logged parameters would include password hashes
    globalThis.__spDb = drizzle(client, { schema });
  }
  return globalThis.__spDb;
}
