-- ============================================================================
-- masahah · 0004_payments
-- Payment intents, the booking ledger, payouts, provider subscriptions, and
-- ZATCA-ready invoice tables. ZATCA signing/clearance is a Phase 3 cron job
-- that fills the (zatca_uuid, zatca_hash, zatca_qr) columns; the schema
-- exists today so we don't gut and re-pour later.
-- ============================================================================

-- ── Subscription tiers (provider SaaS) ──────────────────────────────────────
create table subscription_tier (
  id                   uuid primary key default uuid_generate_v4(),
  key                  text not null unique,            -- 'starter','growth','scale'
  name                 text not null,
  monthly_price_minor  integer not null,
  currency             text not null default 'SAR',
  commission_pct       numeric(5,2) not null,            -- override of platform default
  max_branches         integer,
  max_spaces           integer,
  features             jsonb not null default '{}'::jsonb,
  is_default           boolean not null default false,
  created_at           timestamptz not null default now()
);

alter table provider_org
  add constraint provider_org_subscription_tier_fk
  foreign key (subscription_tier_id) references subscription_tier(id);

create table provider_subscription (
  id                    uuid primary key default uuid_generate_v4(),
  provider_org_id       uuid not null references provider_org(id) on delete cascade,
  tier_id               uuid not null references subscription_tier(id),
  status                text not null default 'active',  -- active|past_due|cancelled
  current_period_start  timestamptz not null,
  current_period_end    timestamptz not null,
  mandate_id            text,
  gateway               text,                              -- 'edfapay'|'tap'|...
  cancel_at             timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index provider_sub_org_idx on provider_subscription (provider_org_id);
create trigger provider_sub_set_updated_at before update on provider_subscription
  for each row execute function set_updated_at();

-- ── Payment intents + events ────────────────────────────────────────────────
create table payment_intent (
  id                   uuid primary key default uuid_generate_v4(),
  booking_id           uuid references booking(id) on delete set null,
  subscription_id      uuid references provider_subscription(id) on delete set null,
  gateway              text not null,
  gateway_intent_id    text not null,
  amount_minor         integer not null,
  currency             text not null default 'SAR',
  state                text not null,                       -- requires_action|processing|captured|voided|failed
  captured_at          timestamptz,
  idempotency_key      text not null unique,
  raw                  jsonb not null default '{}'::jsonb,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (booking_id is not null or subscription_id is not null)
);
create index payment_intent_booking_idx on payment_intent (booking_id);
create index payment_intent_sub_idx     on payment_intent (subscription_id);
create unique index payment_intent_gateway_uq
  on payment_intent (gateway, gateway_intent_id);
create trigger payment_intent_set_updated_at before update on payment_intent
  for each row execute function set_updated_at();

create table payment_event (
  id                  uuid primary key default uuid_generate_v4(),
  payment_intent_id   uuid not null references payment_intent(id) on delete cascade,
  type                text not null,
  raw                 jsonb not null default '{}'::jsonb,
  received_at         timestamptz not null default now()
);
create index payment_event_intent_idx on payment_event (payment_intent_id, received_at);

-- ── Ledger ──────────────────────────────────────────────────────────────────
create type ledger_kind   as enum ('charge', 'platform_commission', 'provider_net', 'refund', 'chargeback', 'gateway_fee');
create type ledger_account as enum ('renter', 'platform_escrow', 'provider_payable', 'gateway_fee');

create table ledger_entry (
  id              uuid primary key default uuid_generate_v4(),
  booking_id      uuid references booking(id) on delete set null,
  payout_id       uuid,                                       -- fk added below
  kind            ledger_kind not null,
  amount_minor    integer not null,                            -- signed; debit/credit by sign convention
  currency        text not null default 'SAR',
  account         ledger_account not null,
  description     text,
  created_at      timestamptz not null default now()
);
create index ledger_booking_idx on ledger_entry (booking_id);
create index ledger_payout_idx  on ledger_entry (payout_id);
create index ledger_account_idx on ledger_entry (account);

-- ── Payouts ─────────────────────────────────────────────────────────────────
create table payout (
  id                   uuid primary key default uuid_generate_v4(),
  provider_org_id      uuid not null references provider_org(id) on delete restrict,
  period_start         timestamptz not null,
  period_end           timestamptz not null,
  amount_minor         integer not null,
  currency             text not null default 'SAR',
  status               text not null default 'scheduled',     -- scheduled|in_transit|paid|failed
  gateway_transfer_id  text,
  scheduled_at         timestamptz,
  paid_at              timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index payout_org_idx on payout (provider_org_id, period_end desc);
create trigger payout_set_updated_at before update on payout
  for each row execute function set_updated_at();

alter table ledger_entry
  add constraint ledger_payout_fk
  foreign key (payout_id) references payout(id) on delete set null;

create table payout_item (
  payout_id      uuid not null references payout(id) on delete cascade,
  booking_id     uuid not null references booking(id) on delete restrict,
  amount_minor   integer not null,
  primary key (payout_id, booking_id)
);

-- ── Invoices (ZATCA-ready) ──────────────────────────────────────────────────
create type invoice_kind as enum ('booking_receipt', 'provider_subscription', 'payout_statement');

-- Per-(org-or-platform, series, year) gapless counter. Postgres won't accept
-- an expression in PRIMARY KEY, so we use a unique index over the same shape.
create table invoice_sequence (
  id               uuid primary key default uuid_generate_v4(),
  provider_org_id  uuid references provider_org(id) on delete cascade,
  series           text not null,
  year             integer not null,
  last_number      integer not null default 0
);
create unique index invoice_sequence_scope_uq
  on invoice_sequence (coalesce(provider_org_id::text, '_platform'), series, year);

create table invoice (
  id                  uuid primary key default uuid_generate_v4(),
  provider_org_id     uuid references provider_org(id) on delete restrict,
  renter_id           uuid references users(id) on delete set null,
  booking_id          uuid references booking(id) on delete set null,
  subscription_id     uuid references provider_subscription(id) on delete set null,
  payout_id           uuid references payout(id) on delete set null,
  kind                invoice_kind not null,
  series              text not null default 'INV',
  number              integer not null,
  full_number         text generated always as (series || '-' || number::text) stored,
  issued_at           timestamptz not null default now(),
  total_minor         integer not null,
  vat_minor           integer not null default 0,
  currency            text not null default 'SAR',
  zatca_uuid          uuid,
  zatca_hash          text,
  zatca_qr            text,
  pdf_path            text,
  created_at          timestamptz not null default now(),
  unique (series, number, provider_org_id)
);
create index invoice_org_idx     on invoice (provider_org_id, issued_at desc);
create index invoice_booking_idx on invoice (booking_id);

create table invoice_line (
  id              uuid primary key default uuid_generate_v4(),
  invoice_id      uuid not null references invoice(id) on delete cascade,
  description     text not null,
  qty             numeric(10,2) not null default 1,
  unit_price_minor integer not null,
  vat_pct         numeric(5,2) not null default 15,                  -- KSA standard rate
  total_minor     integer not null
);
create index invoice_line_invoice_idx on invoice_line (invoice_id);

-- ── Helper: gapless sequence advance ────────────────────────────────────────
create or replace function next_invoice_number(
  p_provider_org_id uuid,
  p_series          text,
  p_year            integer
) returns integer as $$
declare n int;
begin
  insert into invoice_sequence (provider_org_id, series, year, last_number)
    values (p_provider_org_id, p_series, p_year, 0)
    on conflict (coalesce(provider_org_id::text, '_platform'), series, year) do nothing;

  update invoice_sequence
     set last_number = last_number + 1
   where coalesce(provider_org_id::text, '_platform') = coalesce(p_provider_org_id::text, '_platform')
     and series = p_series and year = p_year
   returning last_number into n;

  return n;
end;
$$ language plpgsql;

-- ── Seed default subscription tiers ─────────────────────────────────────────
insert into subscription_tier (key, name, monthly_price_minor, commission_pct, max_branches, max_spaces, is_default, features) values
  ('starter', 'Starter',     0,        12.00, 1,    20,   true,  '{"private_invites":false,"reports":"basic"}'::jsonb),
  ('growth',  'Growth',  49900,         9.00, 5,    100,  false, '{"private_invites":true,"reports":"advanced"}'::jsonb),
  ('scale',   'Scale',  149900,         6.00, null, null, false, '{"private_invites":true,"reports":"advanced","priority_support":true}'::jsonb);
