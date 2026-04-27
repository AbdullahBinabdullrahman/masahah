-- ============================================================================
-- masahah · 0001_core_schema
-- Provider orgs, branches, spaces, seat pools, amenities. RBAC tables are
-- present from day one so Phase 2 can enable them without a migration churn.
-- ============================================================================

create extension if not exists "uuid-ossp";
create extension if not exists "btree_gist";
create extension if not exists "citext";

-- ── Enums ───────────────────────────────────────────────────────────────────
create type space_type        as enum ('hot_desk', 'private_office', 'meeting_room', 'whole_venue', 'dedicated_desk');
create type period_type       as enum ('hour', 'day', 'month');
create type booking_mode      as enum ('instant', 'request');
create type publish_status    as enum ('draft', 'published', 'archived');
create type org_status        as enum ('pending', 'active', 'suspended');
create type member_status     as enum ('invited', 'active', 'removed');
create type exclusivity_kind  as enum ('space', 'seat', 'branch');

-- ── Provider orgs + RBAC ────────────────────────────────────────────────────
create table provider_org (
  id                          uuid primary key default uuid_generate_v4(),
  slug                        citext not null unique,
  legal_name                  text not null,
  display_name                text not null,
  country                     text not null default 'SA',
  vat_number                  text,
  status                      org_status not null default 'pending',
  owner_user_id               uuid references users(id) on delete restrict,
  subscription_tier_id        uuid,                       -- fk added in 0004
  commission_override_pct     numeric(5,2),               -- null = use platform default
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);
create index provider_org_owner_idx on provider_org (owner_user_id);

create table role (
  id          uuid primary key default uuid_generate_v4(),
  key         text not null unique,         -- 'owner','manager','staff','finance','viewer'
  name        text not null,
  is_system   boolean not null default true
);

create table permission (
  id    uuid primary key default uuid_generate_v4(),
  key   text not null unique               -- 'space.write','booking.refund','payout.view',...
);

create table role_permission (
  role_id        uuid not null references role(id) on delete cascade,
  permission_id  uuid not null references permission(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table org_member (
  id                uuid primary key default uuid_generate_v4(),
  provider_org_id   uuid not null references provider_org(id) on delete cascade,
  user_id           uuid not null references users(id) on delete cascade,
  role_id           uuid not null references role(id) on delete restrict,
  status            member_status not null default 'invited',
  invited_by        uuid references users(id),
  joined_at         timestamptz,
  unique (provider_org_id, user_id)
);
create index org_member_user_idx on org_member (user_id);

create table org_member_branch_scope (
  org_member_id  uuid not null references org_member(id) on delete cascade,
  branch_id      uuid not null,                -- fk added below after branch exists
  primary key (org_member_id, branch_id)
);

create table org_invite (
  id              uuid primary key default uuid_generate_v4(),
  provider_org_id uuid not null references provider_org(id) on delete cascade,
  email           citext,
  phone           text,
  role_id         uuid not null references role(id) on delete restrict,
  token           text not null unique,
  expires_at      timestamptz not null,
  accepted_at     timestamptz,
  invited_by      uuid references users(id),
  created_at      timestamptz not null default now(),
  check (email is not null or phone is not null)
);

-- ── Branches ────────────────────────────────────────────────────────────────
create table branch (
  id                  uuid primary key default uuid_generate_v4(),
  provider_org_id     uuid not null references provider_org(id) on delete cascade,
  name                text not null,
  city                text not null,
  country             text not null default 'SA',
  lat                 numeric(9,6),
  lng                 numeric(9,6),
  timezone            text not null default 'Asia/Riyadh',
  address             text,
  opening_hours       jsonb not null default '{}'::jsonb,
  default_currency    text not null default 'SAR',
  status              publish_status not null default 'draft',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index branch_org_idx  on branch (provider_org_id);
create index branch_city_idx on branch (city);

alter table org_member_branch_scope
  add constraint org_member_branch_scope_branch_fk
  foreign key (branch_id) references branch(id) on delete cascade;

-- ── Spaces + counted inventory ──────────────────────────────────────────────
create table space (
  id                      uuid primary key default uuid_generate_v4(),
  provider_org_id         uuid not null references provider_org(id) on delete cascade,
  branch_id               uuid not null references branch(id) on delete cascade,
  type                    space_type not null,
  name                    text not null,
  capacity                integer not null default 1,
  is_exclusive            boolean not null default false,         -- true for whole_venue
  booking_mode            booking_mode not null default 'instant',
  min_period              period_type not null default 'hour',
  max_period              period_type not null default 'month',
  cancellation_policy_id  uuid,                                    -- fk in 0003
  opening_hours           jsonb,                                   -- null = inherit branch
  status                  publish_status not null default 'draft',
  published               boolean generated always as (status = 'published') stored,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index space_branch_idx     on space (branch_id);
create index space_org_idx        on space (provider_org_id);
create index space_type_idx       on space (type);
create index space_published_idx  on space (published) where published;

create table seat_pool (
  id            uuid primary key default uuid_generate_v4(),
  space_id      uuid not null unique references space(id) on delete cascade,
  total_seats   integer not null check (total_seats > 0)
);

-- ── Amenities ───────────────────────────────────────────────────────────────
create table amenity (
  id    uuid primary key default uuid_generate_v4(),
  key   text not null unique,           -- 'wifi','printer','coffee','parking','prayer_room','quiet'
  icon  text                            -- lucide icon name
);

create table space_amenity (
  space_id    uuid not null references space(id) on delete cascade,
  amenity_id  uuid not null references amenity(id) on delete cascade,
  primary key (space_id, amenity_id)
);

create table space_image (
  id          uuid primary key default uuid_generate_v4(),
  space_id    uuid not null references space(id) on delete cascade,
  storage_path text not null,
  alt         text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
create index space_image_space_idx on space_image (space_id, sort_order);

-- ── Seed default roles + permissions ────────────────────────────────────────
insert into role (key, name) values
  ('owner','Owner'), ('manager','Manager'), ('staff','Staff'),
  ('finance','Finance'), ('viewer','Viewer');

insert into permission (key) values
  ('org.manage'),
  ('member.invite'), ('member.manage'),
  ('branch.write'),
  ('space.write'), ('space.publish'),
  ('booking.view'), ('booking.write'), ('booking.refund'),
  ('discount.write'),
  ('payout.view'), ('payout.export'),
  ('subscription.manage');

-- Owner gets everything; manager gets day-to-day ops; finance gets money read-mostly.
insert into role_permission (role_id, permission_id)
  select r.id, p.id from role r cross join permission p where r.key = 'owner';

insert into role_permission (role_id, permission_id)
  select r.id, p.id from role r join permission p on p.key in
    ('member.invite','branch.write','space.write','space.publish',
     'booking.view','booking.write','booking.refund','discount.write','payout.view')
  where r.key = 'manager';

insert into role_permission (role_id, permission_id)
  select r.id, p.id from role r join permission p on p.key in
    ('booking.view','booking.write')
  where r.key = 'staff';

insert into role_permission (role_id, permission_id)
  select r.id, p.id from role r join permission p on p.key in
    ('booking.view','payout.view','payout.export','subscription.manage')
  where r.key = 'finance';

insert into role_permission (role_id, permission_id)
  select r.id, p.id from role r join permission p on p.key = 'booking.view'
  where r.key = 'viewer';

-- ── Seed core amenities (translations live in 0005) ─────────────────────────
insert into amenity (key, icon) values
  ('wifi','wifi'), ('printer','printer'), ('coffee','coffee'),
  ('parking','car'), ('prayer_room','heart'), ('quiet','volume-x'),
  ('whiteboard','presentation'), ('video_conference','video'),
  ('reception','concierge-bell'), ('mail_handling','mailbox');

-- ── updated_at triggers ─────────────────────────────────────────────────────
create or replace function set_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create trigger provider_org_set_updated_at before update on provider_org
  for each row execute function set_updated_at();
create trigger branch_set_updated_at before update on branch
  for each row execute function set_updated_at();
create trigger space_set_updated_at before update on space
  for each row execute function set_updated_at();
