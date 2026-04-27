import {
  pgTable,
  text,
  uuid,
  boolean,
  timestamp,
  integer,
  primaryKey,
  index,
  uniqueIndex,
  numeric,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Drizzle schema mirror for masahah.
 *
 * The authoritative schema is the hand-written SQL migrations in /drizzle/*.sql
 * (RLS, EXCLUDE constraints, generated columns, triggers — none of which Drizzle
 * emits cleanly today). This file mirrors them so we get type-safe queries.
 *
 * Phase 1 only needs auth + a few core tenant tables for the search page and
 * provider dashboard. We add more tables as features land.
 *
 * Columns declared as `citext` in SQL are typed as `text` here — the
 * Auth.js Drizzle adapter rejects `customType` columns, and case-insensitivity
 * is enforced at the database layer either way.
 */

// ─── Auth.js tables ──────────────────────────────────────────────────────────
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name"),
    email: text("email").notNull(),
    emailVerified: timestamp("emailVerified", { mode: "date", withTimezone: true }),
    image: text("image"),
    isAdmin: boolean("is_admin").notNull().default(false),
    preferredLocale: text("preferred_locale").notNull().default("ar"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    emailUnique: uniqueIndex("users_email_unique").on(t.email),
  }),
);

export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.provider, t.providerAccountId] }),
    userIdx: index("accounts_user_idx").on(t.userId),
  }),
);

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.identifier, t.token] }),
  }),
);

// ─── masahah core (subset — added to as features land) ───────────────────────
export const providerOrg = pgTable("provider_org", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull(),
  legalName: text("legal_name").notNull(),
  displayName: text("display_name").notNull(),
  country: text("country").notNull().default("SA"),
  vatNumber: text("vat_number"),
  status: text("status").notNull().default("pending"),
  ownerUserId: uuid("owner_user_id").references(() => users.id, { onDelete: "restrict" }),
  subscriptionTierId: uuid("subscription_tier_id"),
  commissionOverridePct: numeric("commission_override_pct", { precision: 5, scale: 2 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const branch = pgTable(
  "branch",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerOrgId: uuid("provider_org_id")
      .notNull()
      .references(() => providerOrg.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    city: text("city").notNull(),
    country: text("country").notNull().default("SA"),
    timezone: text("timezone").notNull().default("Asia/Riyadh"),
    address: text("address"),
    openingHours: text("opening_hours").default(sql`'{}'::jsonb`),
    defaultCurrency: text("default_currency").notNull().default("SAR"),
    status: text("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("branch_org_idx").on(t.providerOrgId),
    cityIdx: index("branch_city_idx").on(t.city),
  }),
);

export const space = pgTable(
  "space",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerOrgId: uuid("provider_org_id")
      .notNull()
      .references(() => providerOrg.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branch.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    name: text("name").notNull(),
    capacity: integer("capacity").notNull().default(1),
    isExclusive: boolean("is_exclusive").notNull().default(false),
    bookingMode: text("booking_mode").notNull().default("instant"),
    status: text("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    branchIdx: index("space_branch_idx_d").on(t.branchId),
    orgIdx: index("space_org_idx_d").on(t.providerOrgId),
    typeIdx: index("space_type_idx_d").on(t.type),
  }),
);

// Inferred row types — convenient for query helpers downstream.
export type User = typeof users.$inferSelect;
export type ProviderOrg = typeof providerOrg.$inferSelect;
export type Branch = typeof branch.$inferSelect;
export type Space = typeof space.$inferSelect;
