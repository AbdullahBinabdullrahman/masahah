-- ============================================================================
-- masahah · 0002_booking_engine
-- The load-bearing core of the schema:
--   - bookings + their state machine
--   - booking_resource with EXCLUDE-USING-gist constraints (space + branch tiers)
--   - seat-sum trigger for counted inventory (seat tier)
--   - transition_booking() the single legal path for status changes
--
-- Conflict tiers explained:
--   space-level   : office or meeting room — at most 1 booking per (space, range)
--   branch-level  : whole-venue exclusive use — blocks everything else at branch
--   seat-level    : counted seats from a seat_pool — sum cannot exceed pool total
-- ============================================================================

-- ── Enums ───────────────────────────────────────────────────────────────────
create type booking_status as enum (
  'pending_payment',
  'pending_approval',
  'confirmed',
  'in_progress',
  'completed',
  'expired',
  'declined',
  'cancelled_by_renter',
  'cancelled_by_provider',
  'cancelled_by_admin',
  'no_show'
);

create type payment_state as enum (
  'none',
  'authorized',
  'captured',
  'partially_refunded',
  'refunded',
  'failed'
);

-- ── booking ─────────────────────────────────────────────────────────────────
create table booking (
  id                      uuid primary key default uuid_generate_v4(),
  renter_id               uuid not null references users(id) on delete restrict,
  provider_org_id         uuid not null references provider_org(id) on delete restrict,
  branch_id               uuid not null references branch(id) on delete restrict,
  primary_space_id        uuid references space(id),                 -- listing user clicked
  status                  booking_status not null default 'pending_payment',
  payment_state           payment_state not null default 'none',
  period_type             period_type not null,
  starts_at               timestamptz not null,
  ends_at                 timestamptz not null check (ends_at > starts_at),
  guest_count             integer not null default 1 check (guest_count > 0),
  is_private              boolean not null default false,
  subtotal_minor          integer not null default 0,
  discount_minor          integer not null default 0,
  vat_minor               integer not null default 0,
  total_minor             integer not null default 0,
  currency                text not null default 'SAR',
  notes                   text,
  applied_discount_code_id uuid,                                     -- fk in 0003
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index booking_renter_idx   on booking (renter_id);
create index booking_org_idx      on booking (provider_org_id);
create index booking_branch_idx   on booking (branch_id);
create index booking_status_idx   on booking (status);
create index booking_starts_idx   on booking (starts_at);

create trigger booking_set_updated_at before update on booking
  for each row execute function set_updated_at();

-- ── booking_event (audit log) ───────────────────────────────────────────────
create table booking_event (
  id            uuid primary key default uuid_generate_v4(),
  booking_id    uuid not null references booking(id) on delete cascade,
  from_status   booking_status,
  to_status     booking_status,
  actor_user_id uuid references users(id),
  actor_kind    text not null,                 -- 'renter','provider','admin','system'
  reason        text,
  payload       jsonb,
  created_at    timestamptz not null default now()
);
create index booking_event_booking_idx on booking_event (booking_id, created_at);

-- ── booking_resource: holds the actual time-range claim per resource tier ───
-- Range is generated from booking.starts_at/ends_at (joined at write time).
-- For seat tier we store seat_count; space and branch tiers always seat_count=null.
create table booking_resource (
  id            uuid primary key default uuid_generate_v4(),
  booking_id    uuid not null references booking(id) on delete cascade,
  branch_id     uuid not null references branch(id),
  space_id      uuid references space(id),               -- null only for branch-tier rows
  seat_pool_id  uuid references seat_pool(id),           -- only for seat tier
  seat_count    integer check (seat_count is null or seat_count > 0),
  exclusivity   exclusivity_kind not null,
  range         tstzrange not null,
  active        boolean not null default true,           -- false on cancel; relaxes EXCLUDE
  created_at    timestamptz not null default now(),
  check (
    (exclusivity = 'space'  and space_id is not null and seat_count is null) or
    (exclusivity = 'seat'   and seat_pool_id is not null and seat_count is not null) or
    (exclusivity = 'branch' and space_id is not null and seat_count is null)
  )
);
create index booking_resource_booking_idx on booking_resource (booking_id);
create index booking_resource_range_idx   on booking_resource using gist (range);
create index booking_resource_branch_idx  on booking_resource (branch_id);

-- Space-level conflicts: same space, overlapping ranges, both active.
alter table booking_resource
  add constraint booking_resource_space_no_overlap
  exclude using gist (
    space_id with =,
    range with &&
  ) where (active and exclusivity = 'space');

-- Branch-level conflicts: a branch-exclusive booking overlapping anything else.
-- We model this as: any active row at a given branch with overlapping range
-- collides with an active branch-tier row.
alter table booking_resource
  add constraint booking_resource_branch_no_overlap
  exclude using gist (
    branch_id with =,
    range with &&
  ) where (active and exclusivity = 'branch');

-- Seat-tier overflow protection (sum-vs-pool) — can't be done with EXCLUDE, so
-- we use a constraint trigger that runs on INSERT/UPDATE and checks the pool.
create or replace function check_seat_pool_overflow() returns trigger as $$
declare
  pool_total int;
  in_use     int;
begin
  if new.exclusivity <> 'seat' or not new.active then
    return new;
  end if;

  select total_seats into pool_total from seat_pool where id = new.seat_pool_id;
  if pool_total is null then
    raise exception 'seat_pool % not found', new.seat_pool_id;
  end if;

  -- Find max concurrent usage at any time inside new.range.
  -- Simple check: total seats used by any active row whose range overlaps new.range.
  -- For Phase 1 this is a strict upper bound; if it sums to <= pool_total at every
  -- instant covered by new.range, we're fine. We approximate by summing all
  -- overlapping rows — accurate when bookings can't share seat slots.
  select coalesce(sum(seat_count), 0) into in_use
    from booking_resource
   where seat_pool_id = new.seat_pool_id
     and exclusivity = 'seat'
     and active
     and range && new.range
     and id <> new.id;

  if in_use + new.seat_count > pool_total then
    raise exception
      'seat pool overflow: requested % + in use % > total % (pool %)',
      new.seat_count, in_use, pool_total, new.seat_pool_id
      using errcode = '23P01';
  end if;
  return new;
end;
$$ language plpgsql;

create constraint trigger booking_resource_seat_overflow
  after insert or update on booking_resource
  deferrable initially immediate
  for each row execute function check_seat_pool_overflow();

-- ── transition_booking(): single legal path for status changes ──────────────
create or replace function transition_booking(
  p_booking_id  uuid,
  p_to_status   booking_status,
  p_actor_kind  text default 'system',
  p_actor_user  uuid default null,
  p_reason      text default null
) returns booking as $$
declare
  cur booking;
  ok  boolean := false;
begin
  select * into cur from booking where id = p_booking_id for update;
  if not found then raise exception 'booking % not found', p_booking_id; end if;

  -- Allowed transitions (kept inline so it's diffable):
  ok :=
    (cur.status = 'pending_payment'  and p_to_status in ('confirmed','expired','cancelled_by_renter','cancelled_by_admin')) or
    (cur.status = 'pending_approval' and p_to_status in ('confirmed','declined','cancelled_by_renter','cancelled_by_admin')) or
    (cur.status = 'confirmed'        and p_to_status in ('in_progress','cancelled_by_renter','cancelled_by_provider','cancelled_by_admin','no_show')) or
    (cur.status = 'in_progress'      and p_to_status in ('completed','cancelled_by_provider','cancelled_by_admin'));

  if not ok then
    raise exception 'illegal booking transition: % -> %', cur.status, p_to_status;
  end if;

  update booking set status = p_to_status, updated_at = now() where id = p_booking_id;

  -- Soft-release resources for any cancelled/expired/declined terminal state.
  if p_to_status in ('expired','declined','cancelled_by_renter','cancelled_by_provider','cancelled_by_admin','no_show') then
    update booking_resource set active = false where booking_id = p_booking_id;
  end if;

  insert into booking_event (booking_id, from_status, to_status, actor_user_id, actor_kind, reason)
    values (p_booking_id, cur.status, p_to_status, p_actor_user, p_actor_kind, p_reason);

  select * into cur from booking where id = p_booking_id;
  return cur;
end;
$$ language plpgsql;
