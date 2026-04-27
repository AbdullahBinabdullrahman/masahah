import type { Config } from "drizzle-kit";

export default {
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  // We hand-write SQL migrations alongside drizzle-kit's snapshot output.
  // `drizzle-kit studio` and introspection still work; `drizzle-kit push` is
  // intentionally unused — all schema changes go through the numbered .sql
  // files in /drizzle so RLS, EXCLUDE constraints, and seed data are explicit.
  strict: true,
  verbose: true,
} satisfies Config;
