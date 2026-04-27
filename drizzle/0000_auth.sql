-- ============================================================================
-- masahah · 0000_auth
-- Auth.js v5 (NextAuth) tables — users, accounts, verification_tokens.
-- We use JWT sessions (Auth.js default after v5), so no `sessions` table is
-- needed today. Add it later if we move to database-backed sessions.
--
-- Column names match the Drizzle adapter's expectations (camelCase fields like
-- `userId`, `providerAccountId`, etc.). The Drizzle schema mirror in
-- lib/db/schema.ts maps these to camelCase TypeScript names.
-- ============================================================================

create extension if not exists "uuid-ossp";
create extension if not exists "citext";

-- ── users ───────────────────────────────────────────────────────────────────
create table users (
  id              uuid primary key default uuid_generate_v4(),
  name            text,
  email           citext not null unique,
  "emailVerified" timestamptz,
  image           text,
  -- masahah-specific extension fields:
  is_admin        boolean not null default false,
  preferred_locale text not null default 'ar',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index users_email_idx on users (email);

-- ── accounts (OAuth links — Google, Apple, etc.) ───────────────────────────
create table accounts (
  "userId"             uuid not null references users(id) on delete cascade,
  type                 text not null,
  provider             text not null,
  "providerAccountId"  text not null,
  refresh_token        text,
  access_token         text,
  expires_at           integer,
  token_type           text,
  scope                text,
  id_token             text,
  session_state        text,
  primary key (provider, "providerAccountId")
);
create index accounts_user_idx on accounts ("userId");

-- ── verification_tokens (email magic links) ─────────────────────────────────
create table verification_tokens (
  identifier  text not null,
  token       text not null,
  expires     timestamptz not null,
  primary key (identifier, token)
);

-- ── updated_at trigger (set_updated_at created in 0001) ────────────────────
-- We define it here too so 0000 is self-contained when applied first.
create or replace function set_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create trigger users_set_updated_at before update on users
  for each row execute function set_updated_at();
