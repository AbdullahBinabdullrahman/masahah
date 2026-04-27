/**
 * Plain SQL migration runner. Runs files in /drizzle/*.sql in lexical order.
 *
 * Usage:  pnpm db:migrate
 *
 * We use this instead of drizzle-kit's `migrate` because our SQL files contain
 * features drizzle-kit can't emit cleanly (RLS policies, EXCLUDE constraints,
 * generated columns, custom triggers). Each file's filename is recorded in
 * `_migrations` so a re-run is idempotent.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. Did you copy .env.example to .env.local?");
    process.exit(1);
  }

  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();
  try {
    await client.query(`
      create table if not exists _migrations (
        filename text primary key,
        applied_at timestamptz not null default now()
      )
    `);

    const dir = join(process.cwd(), "drizzle");
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    const { rows } = await client.query<{ filename: string }>("select filename from _migrations");
    const applied = new Set(rows.map((r) => r.filename));

    for (const file of files) {
      if (applied.has(file)) {
        console.log(`✓ ${file} (already applied)`);
        continue;
      }
      const path = join(dir, file);
      const sql = readFileSync(path, "utf8");
      console.log(`→ ${file}`);
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into _migrations (filename) values ($1)", [file]);
        await client.query("commit");
        console.log(`✓ ${file}`);
      } catch (err) {
        await client.query("rollback");
        console.error(`✗ ${file}`);
        throw err;
      }
    }
    console.log("All migrations applied.");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
