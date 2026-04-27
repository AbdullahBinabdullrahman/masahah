import "server-only";
import { Pool, type PoolClient } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

declare global {
  // eslint-disable-next-line no-var
  var __masahah_pg_pool: Pool | undefined;
}

function getPool() {
  if (!global.__masahah_pg_pool) {
    global.__masahah_pg_pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }
  return global.__masahah_pg_pool;
}

/**
 * Anonymous Drizzle client — no session GUCs set. Use only for marketing
 * queries that don't need RLS to know about the user (e.g. listing published
 * spaces for an unauthenticated visitor).
 */
export const db: NodePgDatabase<typeof schema> = drizzle(getPool(), { schema });

export type Drizzle = NodePgDatabase<typeof schema>;

/**
 * Run a query block under an authenticated session. The pg client checks out a
 * dedicated connection, sets `app.user_id` / `app.is_admin` / `app.current_org`
 * for the duration of the block (transaction-local via `set_config(..., true)`),
 * runs your callback, and releases.
 *
 * Use this for any query that should be filtered by RLS based on the caller.
 */
export async function withSession<T>(
  ctx: { userId?: string | null; isAdmin?: boolean; currentOrg?: string | null },
  fn: (tx: Drizzle, raw: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    if (ctx.userId) {
      await client.query("select set_config('app.user_id', $1, true)", [ctx.userId]);
    }
    await client.query("select set_config('app.is_admin', $1, true)", [
      ctx.isAdmin ? "true" : "false",
    ]);
    if (ctx.currentOrg) {
      await client.query("select set_config('app.current_org', $1, true)", [ctx.currentOrg]);
    }

    const tx = drizzle(client, { schema });
    const result = await fn(tx, client);
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Helpful for ad-hoc raw SQL.
export { sql };
