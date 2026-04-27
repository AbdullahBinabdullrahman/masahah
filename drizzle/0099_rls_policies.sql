-- ============================================================================
-- masahah · 0099_rls_policies
-- Helpers + per-table policies. Applied last so all referenced columns/tables
-- exist. Pattern: every tenant table gets four policies (select/insert/update/
-- delete) referencing the helper functions, so adding a new role doesn't ripple.
-- ============================================================================

-- ── Helpers ─────────────────────────────────────────────────────────────────
-- Identity & org context come from per-request session GUCs that the Drizzle
-- DB wrapper sets on every connection check-out:
--    set_config('app.user_id',      <user uuid>, true)   ← from Auth.js session
--    set_config('app.is_admin',     'true'/'false', true)
--    set_config('app.current_org',  <org uuid>, true)   ← from dashboard switcher
-- See lib/db/client.ts for the wrapper.

create or replace function current_user_id() returns uuid as $$
  select nullif(current_setting('app.user_id', true), '')::uuid;
$$ language sql stable;

create or replace function current_org() returns uuid as $$
  select nullif(current_setting('app.current_org', true), '')::uuid;
$$ language sql stable;

create or replace function set_current_org(p_org uuid) returns void as $$
  select set_config('app.current_org', coalesce(p_org::text, ''), true);
$$ language sql;

create or replace function is_member_of(p_org uuid) returns boolean as $$
  select exists (
    select 1 from org_member
     where provider_org_id = p_org
       and user_id = current_user_id()
       and status = 'active'
  );
$$ language sql stable;

create or replace function has_perm(p_org uuid, p_perm text) returns boolean as $$
  select exists (
    select 1
      from org_member m
      join role_permission rp on rp.role_id = m.role_id
      join permission p       on p.id = rp.permission_id
     where m.provider_org_id = p_org
       and m.user_id = current_user_id()
       and m.status = 'active'
       and p.key = p_perm
  );
$$ language sql stable;

create or replace function is_org_owner(p_org uuid) returns boolean as $$
  -- Phase 1 fast-path: provider_org.owner_user_id is the de-facto owner before
  -- org_member rows exist. Phase 2 promotes everyone to row-level membership.
  select exists (select 1 from provider_org where id = p_org and owner_user_id = current_user_id())
    or is_member_of(p_org);
$$ language sql stable;

create or replace function is_platform_admin() returns boolean as $$
  select coalesce(nullif(current_setting('app.is_admin', true), '')::boolean, false);
$$ language sql stable;

-- ── Enable RLS ──────────────────────────────────────────────────────────────
alter table provider_org              enable row level security;
alter table org_member                enable row level security;
alter table org_member_branch_scope   enable row level security;
alter table org_invite                enable row level security;
alter table branch                    enable row level security;
alter table space                     enable row level security;
alter table seat_pool                 enable row level security;
alter table space_amenity             enable row level security;
alter table space_image               enable row level security;
alter table space_translation         enable row level security;
alter table pricing_rule              enable row level security;
alter table booking_mode_override     enable row level security;
alter table blackout                  enable row level security;
alter table cancellation_policy       enable row level security;
alter table cancellation_rung         enable row level security;
alter table discount_code             enable row level security;
alter table discount_redemption       enable row level security;
alter table booking                   enable row level security;
alter table booking_event             enable row level security;
alter table booking_resource          enable row level security;
alter table payment_intent            enable row level security;
alter table payment_event             enable row level security;
alter table ledger_entry              enable row level security;
alter table payout                    enable row level security;
alter table payout_item               enable row level security;
alter table provider_subscription     enable row level security;
alter table invoice                   enable row level security;
alter table invoice_line              enable row level security;

-- ── Public discovery (anon + authenticated renters) ─────────────────────────
-- Branches/spaces/translations: readable when published.
create policy branch_public_read on branch for select
  using (status = 'published' or is_org_owner(provider_org_id) or is_platform_admin());

create policy space_public_read on space for select
  using (
    (status = 'published' and exists (select 1 from branch b where b.id = space.branch_id and b.status = 'published'))
    or is_org_owner(provider_org_id)
    or is_platform_admin()
  );

create policy seat_pool_public_read on seat_pool for select
  using (exists (select 1 from space s where s.id = seat_pool.space_id and (s.published or is_org_owner(s.provider_org_id) or is_platform_admin())));

create policy space_image_public_read on space_image for select
  using (exists (select 1 from space s where s.id = space_image.space_id and (s.published or is_org_owner(s.provider_org_id) or is_platform_admin())));

create policy space_amenity_public_read on space_amenity for select
  using (exists (select 1 from space s where s.id = space_amenity.space_id and (s.published or is_org_owner(s.provider_org_id) or is_platform_admin())));

create policy space_translation_public_read on space_translation for select
  using (exists (select 1 from space s where s.id = space_translation.space_id and (s.published or is_org_owner(s.provider_org_id) or is_platform_admin())));

create policy pricing_rule_public_read on pricing_rule for select
  using (exists (select 1 from space s where s.id = pricing_rule.space_id and (s.published or is_org_owner(s.provider_org_id) or is_platform_admin())));

-- ── Provider-scoped tables: 4-policy template ───────────────────────────────
-- Macro-style: same pattern repeated. is_platform_admin() bypass on every one.

-- provider_org: org_owner can read/update theirs; admin sees all.
create policy provider_org_select on provider_org for select
  using (is_org_owner(id) or is_platform_admin());
create policy provider_org_update on provider_org for update
  using (is_org_owner(id) or is_platform_admin())
  with check (is_org_owner(id) or is_platform_admin());

-- branches (writes)
create policy branch_owner_write on branch for all
  using (is_org_owner(provider_org_id) or is_platform_admin())
  with check (is_org_owner(provider_org_id) or is_platform_admin());

-- spaces, seat_pool, space_image, space_amenity, space_translation (writes)
create policy space_owner_write on space for all
  using (is_org_owner(provider_org_id) or is_platform_admin())
  with check (is_org_owner(provider_org_id) or is_platform_admin());

create policy seat_pool_owner_write on seat_pool for all
  using (exists (select 1 from space s where s.id = seat_pool.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin())
  with check (exists (select 1 from space s where s.id = seat_pool.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin());

create policy space_image_owner_write on space_image for all
  using (exists (select 1 from space s where s.id = space_image.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin())
  with check (exists (select 1 from space s where s.id = space_image.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin());

create policy space_amenity_owner_write on space_amenity for all
  using (exists (select 1 from space s where s.id = space_amenity.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin())
  with check (exists (select 1 from space s where s.id = space_amenity.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin());

create policy space_translation_owner_write on space_translation for all
  using (exists (select 1 from space s where s.id = space_translation.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin())
  with check (exists (select 1 from space s where s.id = space_translation.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin());

create policy pricing_rule_owner_write on pricing_rule for all
  using (exists (select 1 from space s where s.id = pricing_rule.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin())
  with check (exists (select 1 from space s where s.id = pricing_rule.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin());

create policy booking_mode_override_owner on booking_mode_override for all
  using (exists (select 1 from space s where s.id = booking_mode_override.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin())
  with check (exists (select 1 from space s where s.id = booking_mode_override.space_id and is_org_owner(s.provider_org_id)) or is_platform_admin());

create policy blackout_owner on blackout for all
  using (
    (space_id  is not null and exists (select 1 from space s where s.id = blackout.space_id and is_org_owner(s.provider_org_id))) or
    (branch_id is not null and exists (select 1 from branch b where b.id = blackout.branch_id and is_org_owner(b.provider_org_id))) or
    is_platform_admin()
  )
  with check (
    (space_id  is not null and exists (select 1 from space s where s.id = blackout.space_id and is_org_owner(s.provider_org_id))) or
    (branch_id is not null and exists (select 1 from branch b where b.id = blackout.branch_id and is_org_owner(b.provider_org_id))) or
    is_platform_admin()
  );

create policy cancellation_policy_owner on cancellation_policy for all
  using (is_org_owner(provider_org_id) or is_platform_admin())
  with check (is_org_owner(provider_org_id) or is_platform_admin());

create policy cancellation_rung_owner on cancellation_rung for all
  using (exists (select 1 from cancellation_policy p where p.id = cancellation_rung.policy_id and is_org_owner(p.provider_org_id)) or is_platform_admin())
  with check (exists (select 1 from cancellation_policy p where p.id = cancellation_rung.policy_id and is_org_owner(p.provider_org_id)) or is_platform_admin());

create policy discount_code_owner on discount_code for all
  using (is_org_owner(provider_org_id) or is_platform_admin())
  with check (is_org_owner(provider_org_id) or is_platform_admin());

-- ── Members & invites ───────────────────────────────────────────────────────
create policy org_member_self_read on org_member for select
  using (user_id = current_user_id() or is_org_owner(provider_org_id) or is_platform_admin());

create policy org_member_owner_write on org_member for all
  using (is_org_owner(provider_org_id) or is_platform_admin())
  with check (is_org_owner(provider_org_id) or is_platform_admin());

create policy org_member_branch_scope_owner on org_member_branch_scope for all
  using (exists (select 1 from org_member m where m.id = org_member_branch_scope.org_member_id and is_org_owner(m.provider_org_id)) or is_platform_admin())
  with check (exists (select 1 from org_member m where m.id = org_member_branch_scope.org_member_id and is_org_owner(m.provider_org_id)) or is_platform_admin());

create policy org_invite_owner on org_invite for all
  using (is_org_owner(provider_org_id) or is_platform_admin())
  with check (is_org_owner(provider_org_id) or is_platform_admin());

-- ── Bookings (renter sees own; provider sees their org's; admin sees all) ───
create policy booking_self_read on booking for select
  using (renter_id = current_user_id() or is_org_owner(provider_org_id) or is_platform_admin());

create policy booking_renter_insert on booking for insert
  with check (renter_id = current_user_id());

create policy booking_owner_update on booking for update
  using (is_org_owner(provider_org_id) or renter_id = current_user_id() or is_platform_admin())
  with check (is_org_owner(provider_org_id) or renter_id = current_user_id() or is_platform_admin());

create policy booking_event_read on booking_event for select
  using (exists (select 1 from booking b where b.id = booking_event.booking_id and (b.renter_id = current_user_id() or is_org_owner(b.provider_org_id))) or is_platform_admin());

create policy booking_resource_read on booking_resource for select
  using (exists (select 1 from booking b where b.id = booking_resource.booking_id and (b.renter_id = current_user_id() or is_org_owner(b.provider_org_id))) or is_platform_admin());

create policy booking_resource_write on booking_resource for all
  using (exists (select 1 from booking b where b.id = booking_resource.booking_id and (b.renter_id = current_user_id() or is_org_owner(b.provider_org_id))) or is_platform_admin())
  with check (exists (select 1 from booking b where b.id = booking_resource.booking_id and (b.renter_id = current_user_id() or is_org_owner(b.provider_org_id))) or is_platform_admin());

-- ── Discount redemptions: renter sees their own; provider sees theirs ───────
create policy discount_redemption_read on discount_redemption for select
  using (
    renter_id = current_user_id()
    or exists (select 1 from discount_code d where d.id = discount_redemption.discount_code_id and is_org_owner(d.provider_org_id))
    or is_platform_admin()
  );

-- ── Money tables: renters see relevant rows for their bookings; providers see theirs ──
create policy payment_intent_read on payment_intent for select
  using (
    (booking_id is not null and exists (select 1 from booking b where b.id = payment_intent.booking_id and (b.renter_id = current_user_id() or is_org_owner(b.provider_org_id))))
    or (subscription_id is not null and exists (select 1 from provider_subscription s where s.id = payment_intent.subscription_id and is_org_owner(s.provider_org_id)))
    or is_platform_admin()
  );

create policy payment_event_read on payment_event for select
  using (exists (select 1 from payment_intent p where p.id = payment_event.payment_intent_id) and is_platform_admin());
-- Webhook ingestion uses service-role and bypasses RLS; no insert policy here.

create policy ledger_entry_read on ledger_entry for select
  using (exists (select 1 from booking b where b.id = ledger_entry.booking_id and (is_org_owner(b.provider_org_id) or b.renter_id = current_user_id())) or is_platform_admin());

create policy payout_read on payout for select
  using (is_org_owner(provider_org_id) or is_platform_admin());

create policy payout_item_read on payout_item for select
  using (exists (select 1 from payout p where p.id = payout_item.payout_id and is_org_owner(p.provider_org_id)) or is_platform_admin());

create policy provider_subscription_read on provider_subscription for select
  using (is_org_owner(provider_org_id) or is_platform_admin());

create policy invoice_read on invoice for select
  using (
    (provider_org_id is not null and is_org_owner(provider_org_id))
    or renter_id = current_user_id()
    or is_platform_admin()
  );

create policy invoice_line_read on invoice_line for select
  using (exists (select 1 from invoice i where i.id = invoice_line.invoice_id and (
    (i.provider_org_id is not null and is_org_owner(i.provider_org_id)) or i.renter_id = current_user_id() or is_platform_admin()
  )));
