-- ============================================================================
-- masahah · 0003_pricing_discounts
-- Rule-based pricing, blackouts, cancellation policies, discount codes,
-- and the validate_discount() function shared by checkout + server actions.
-- ============================================================================

-- ── Pricing rules ───────────────────────────────────────────────────────────
create table pricing_rule (
  id            uuid primary key default uuid_generate_v4(),
  space_id      uuid not null references space(id) on delete cascade,
  period_type   period_type not null,
  price_minor   integer not null check (price_minor >= 0),
  currency      text not null default 'SAR',
  weekday_mask  smallint not null default 127,    -- bit 0=Sun .. bit 6=Sat
  date_from     date,
  date_to       date,
  priority      integer not null default 0,
  min_units     integer not null default 1,
  max_units     integer,
  created_at    timestamptz not null default now()
);
create index pricing_rule_space_idx on pricing_rule (space_id, period_type, priority desc);

create table booking_mode_override (
  id            uuid primary key default uuid_generate_v4(),
  space_id      uuid not null references space(id) on delete cascade,
  period_type   period_type not null,
  mode          booking_mode not null,
  unique (space_id, period_type)
);

create table blackout (
  id          uuid primary key default uuid_generate_v4(),
  space_id    uuid references space(id) on delete cascade,
  branch_id   uuid references branch(id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null check (ends_at > starts_at),
  reason      text,
  created_at  timestamptz not null default now(),
  check (space_id is not null or branch_id is not null)
);
create index blackout_space_idx  on blackout (space_id);
create index blackout_branch_idx on blackout (branch_id);

-- ── Cancellation policy ladders ─────────────────────────────────────────────
create table cancellation_policy (
  id              uuid primary key default uuid_generate_v4(),
  provider_org_id uuid not null references provider_org(id) on delete cascade,
  name            text not null,
  is_default      boolean not null default false,
  created_at      timestamptz not null default now()
);

create table cancellation_rung (
  id                uuid primary key default uuid_generate_v4(),
  policy_id         uuid not null references cancellation_policy(id) on delete cascade,
  hours_before      integer not null,
  refund_pct        numeric(5,2) not null check (refund_pct >= 0 and refund_pct <= 100),
  unique (policy_id, hours_before)
);

alter table space
  add constraint space_cancellation_policy_fk
  foreign key (cancellation_policy_id) references cancellation_policy(id);

-- ── Discount codes ──────────────────────────────────────────────────────────
create type discount_kind as enum ('percent', 'fixed');

create table discount_code (
  id                 uuid primary key default uuid_generate_v4(),
  provider_org_id    uuid not null references provider_org(id) on delete cascade,
  code               citext not null,
  kind               discount_kind not null,
  value_minor        integer,                    -- for fixed
  pct                numeric(5,2),               -- for percent
  max_discount_minor integer,                    -- cap on percent discounts
  min_subtotal_minor integer,
  currency           text not null default 'SAR',
  scope_branch_id    uuid references branch(id) on delete cascade,
  scope_space_id     uuid references space(id) on delete cascade,
  scope_space_type   space_type,
  scope_period_type  period_type,
  starts_at          timestamptz,
  ends_at            timestamptz,
  max_redemptions    integer,
  max_per_renter     integer,
  is_private         boolean not null default false,
  target_renter_id   uuid references users(id) on delete cascade,
  status             publish_status not null default 'published',
  created_by         uuid references users(id),
  created_at         timestamptz not null default now(),
  check ((kind = 'percent' and pct is not null) or (kind = 'fixed' and value_minor is not null))
);

-- Unique active code per org, case-insensitive (citext + partial unique).
create unique index discount_code_org_code_active_uq
  on discount_code (provider_org_id, code)
  where status = 'published';

create table discount_redemption (
  id                  uuid primary key default uuid_generate_v4(),
  discount_code_id    uuid not null references discount_code(id) on delete restrict,
  booking_id          uuid not null references booking(id) on delete cascade,
  renter_id           uuid not null references users(id) on delete cascade,
  amount_applied_minor integer not null,
  redeemed_at         timestamptz not null default now()
);
create index discount_redemption_code_idx   on discount_redemption (discount_code_id);
create index discount_redemption_renter_idx on discount_redemption (renter_id);

alter table booking
  add constraint booking_applied_discount_fk
  foreign key (applied_discount_code_id) references discount_code(id);

-- ── validate_discount(): single source of truth ─────────────────────────────
-- Returns: (ok boolean, discount_minor int, reason text)
-- Used by server actions and the checkout API to ensure consistent rules.
create or replace function validate_discount(
  p_code              text,
  p_renter_id         uuid,
  p_provider_org_id   uuid,
  p_branch_id         uuid,
  p_space_id          uuid,
  p_space_type        space_type,
  p_period_type       period_type,
  p_subtotal_minor    integer,
  p_currency          text default 'SAR'
) returns table (ok boolean, discount_minor integer, reason text) as $$
declare
  d           discount_code;
  used_count  int;
  user_count  int;
  raw_disc    int;
  capped_disc int;
begin
  select * into d
    from discount_code
   where provider_org_id = p_provider_org_id
     and code = p_code
     and status = 'published'
   limit 1;
  if not found then
    return query select false, 0, 'unknown_code'; return;
  end if;

  if d.is_private and d.target_renter_id is not null and d.target_renter_id <> p_renter_id then
    return query select false, 0, 'private_code_not_yours'; return;
  end if;

  if d.starts_at is not null and now() < d.starts_at then
    return query select false, 0, 'not_yet_valid'; return;
  end if;
  if d.ends_at is not null and now() > d.ends_at then
    return query select false, 0, 'expired'; return;
  end if;

  if d.scope_branch_id    is not null and d.scope_branch_id    <> p_branch_id    then return query select false, 0, 'wrong_branch';     return; end if;
  if d.scope_space_id     is not null and d.scope_space_id     <> p_space_id     then return query select false, 0, 'wrong_space';      return; end if;
  if d.scope_space_type   is not null and d.scope_space_type   <> p_space_type   then return query select false, 0, 'wrong_space_type'; return; end if;
  if d.scope_period_type  is not null and d.scope_period_type  <> p_period_type  then return query select false, 0, 'wrong_period';     return; end if;

  if d.min_subtotal_minor is not null and p_subtotal_minor < d.min_subtotal_minor then
    return query select false, 0, 'below_min_subtotal'; return;
  end if;

  if d.max_redemptions is not null then
    select count(*) into used_count from discount_redemption where discount_code_id = d.id;
    if used_count >= d.max_redemptions then
      return query select false, 0, 'redemption_limit_reached'; return;
    end if;
  end if;

  if d.max_per_renter is not null then
    select count(*) into user_count
      from discount_redemption
     where discount_code_id = d.id and renter_id = p_renter_id;
    if user_count >= d.max_per_renter then
      return query select false, 0, 'per_renter_limit_reached'; return;
    end if;
  end if;

  if d.kind = 'fixed' then
    raw_disc := least(d.value_minor, p_subtotal_minor);
  else
    raw_disc := (p_subtotal_minor * d.pct / 100)::int;
  end if;

  capped_disc := raw_disc;
  if d.max_discount_minor is not null then
    capped_disc := least(raw_disc, d.max_discount_minor);
  end if;

  return query select true, capped_disc, 'ok';
end;
$$ language plpgsql stable;
