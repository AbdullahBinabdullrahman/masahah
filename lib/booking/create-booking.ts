"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { withSession } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/guards";
import { getActiveGateway } from "@/lib/payments/registry";

const VAT_PCT = 15;
const PLATFORM_COMMISSION_PCT = 12;

const Input = z.object({
  spaceId: z.string().uuid(),
  periodType: z.enum(["hour", "day", "month"]),
  startsAt: z.string().min(10), // ISO datetime; client sends a `<input type="datetime-local">` value
  units: z.coerce.number().int().min(1).max(120),
  guests: z.coerce.number().int().min(1).max(50),
  discountCode: z.string().trim().max(64).optional().or(z.literal("")),
  locale: z.enum(["ar", "en"]).default("ar"),
});

function endsAt(starts: Date, period: "hour" | "day" | "month", units: number) {
  const d = new Date(starts);
  if (period === "hour") d.setUTCHours(d.getUTCHours() + units);
  else if (period === "day") d.setUTCDate(d.getUTCDate() + units);
  else d.setUTCMonth(d.getUTCMonth() + units);
  return d;
}

export async function createBookingAction(formData: FormData) {
  const parsed = Input.safeParse({
    spaceId: formData.get("spaceId"),
    periodType: formData.get("periodType"),
    startsAt: formData.get("startsAt"),
    units: formData.get("units"),
    guests: formData.get("guests"),
    discountCode: formData.get("discountCode"),
    locale: formData.get("locale"),
  });
  if (!parsed.success) {
    throw new Error("invalid_input: " + JSON.stringify(parsed.error.format()));
  }
  const input = parsed.data;

  const user = await getCurrentUser();
  if (!user?.id) {
    redirect(`/${input.locale}/sign-in`);
  }

  const start = new Date(input.startsAt);
  const end = endsAt(start, input.periodType, input.units);

  // Resolve everything in a single transaction with the user's session GUC set,
  // so RLS policies kick in and discount validation reads the right user.
  const bookingId = await withSession(
    { userId: user.id, isAdmin: false },
    async (_db, c) => {
      // 1. Load space + branch + price
      const spaceQ = await c.query<{
        id: string;
        provider_org_id: string;
        branch_id: string;
        type: string;
        currency: string;
      }>(
        `select s.id, s.provider_org_id, s.branch_id, s.type::text, b.default_currency as currency
           from space s join branch b on b.id = s.branch_id
          where s.id = $1`,
        [input.spaceId],
      );
      if (spaceQ.rows.length === 0) throw new Error("space_not_found");
      const space = spaceQ.rows[0];

      const priceQ = await c.query<{ price_minor: number }>(
        `select min(price_minor) as price_minor
           from pricing_rule where space_id = $1 and period_type = $2::period_type`,
        [space.id, input.periodType],
      );
      const unitPrice = priceQ.rows[0]?.price_minor;
      if (unitPrice == null) throw new Error("no_price_for_period");

      const subtotal = unitPrice * input.units;

      // 2. Apply discount (server-side validation via SQL function)
      let discount = 0;
      let discountId: string | null = null;
      const code = (input.discountCode ?? "").trim();
      if (code) {
        const v = await c.query<{ ok: boolean; discount_minor: number; reason: string }>(
          `select ok, discount_minor, reason
             from validate_discount($1, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::space_type, $7::period_type, $8::int, $9)`,
          [
            code,
            user.id,
            space.provider_org_id,
            space.branch_id,
            space.id,
            space.type,
            input.periodType,
            subtotal,
            space.currency,
          ],
        );
        if (v.rows[0]?.ok) {
          discount = v.rows[0].discount_minor;
          const dq = await c.query<{ id: string }>(
            `select id from discount_code where provider_org_id = $1 and code = $2 and status = 'published' limit 1`,
            [space.provider_org_id, code],
          );
          discountId = dq.rows[0]?.id ?? null;
        }
      }

      const taxableBase = Math.max(0, subtotal - discount);
      const vat = Math.round((taxableBase * VAT_PCT) / 100);
      const total = taxableBase + vat;

      // 3. Insert booking (status pending_payment)
      const bookQ = await c.query<{ id: string }>(
        `insert into booking (
            renter_id, provider_org_id, branch_id, primary_space_id,
            period_type, starts_at, ends_at, guest_count,
            subtotal_minor, discount_minor, vat_minor, total_minor, currency,
            applied_discount_code_id, status, payment_state
         ) values ($1,$2,$3,$4,$5::period_type,$6,$7,$8,$9,$10,$11,$12,$13,$14,'pending_payment','none')
         returning id`,
        [
          user.id,
          space.provider_org_id,
          space.branch_id,
          space.id,
          input.periodType,
          start.toISOString(),
          end.toISOString(),
          input.guests,
          subtotal,
          discount,
          vat,
          total,
          space.currency,
          discountId,
        ],
      );
      const bookingId = bookQ.rows[0].id;

      // 4. Insert booking_resource (tier depends on space type)
      const range = `[${start.toISOString()},${end.toISOString()})`;
      if (space.type === "hot_desk" || space.type === "dedicated_desk") {
        const poolQ = await c.query<{ id: string }>(
          `select id from seat_pool where space_id = $1 limit 1`,
          [space.id],
        );
        if (poolQ.rows.length === 0) throw new Error("no_seat_pool");
        try {
          await c.query(
            `insert into booking_resource (booking_id, branch_id, space_id, seat_pool_id, seat_count, exclusivity, range)
             values ($1, $2, $3, $4, $5, 'seat', $6::tstzrange)`,
            [bookingId, space.branch_id, space.id, poolQ.rows[0].id, input.guests, range],
          );
        } catch (err: unknown) {
          // SQLSTATE 23P01 → exclusion violation OR pool overflow
          throw new Error("blocked");
        }
      } else if (space.type === "whole_venue") {
        try {
          await c.query(
            `insert into booking_resource (booking_id, branch_id, space_id, exclusivity, range)
             values ($1, $2, $3, 'branch', $4::tstzrange)`,
            [bookingId, space.branch_id, space.id, range],
          );
        } catch {
          throw new Error("blocked");
        }
      } else {
        // private_office, meeting_room
        try {
          await c.query(
            `insert into booking_resource (booking_id, branch_id, space_id, exclusivity, range)
             values ($1, $2, $3, 'space', $4::tstzrange)`,
            [bookingId, space.branch_id, space.id, range],
          );
        } catch {
          throw new Error("blocked");
        }
      }

      // 5. Discount redemption (if any)
      if (discountId && discount > 0) {
        await c.query(
          `insert into discount_redemption (discount_code_id, booking_id, renter_id, amount_applied_minor)
           values ($1, $2, $3, $4)`,
          [discountId, bookingId, user.id, discount],
        );
      }

      // 6. Payment via active gateway (Mock in Phase 1)
      const gateway = getActiveGateway();
      const intent = await gateway.createIntent({
        amountMinor: total,
        currency: space.currency,
        reference: bookingId,
        customer: { id: user.id, email: user.email ?? undefined },
        returnUrl: "",
        webhookUrl: "",
      });
      const captured = await gateway.capture(intent.intentId, total);

      await c.query(
        `insert into payment_intent (booking_id, gateway, gateway_intent_id, amount_minor, currency, state, captured_at, idempotency_key, raw)
         values ($1, $2, $3, $4, $5, $6, now(), $7, '{}'::jsonb)`,
        [bookingId, gateway.key, intent.intentId, total, space.currency, captured.state, `bk_${bookingId}`],
      );

      // 7. Ledger entries: charge → escrow, escrow → commission, escrow → provider_payable
      const commission = Math.round((total * PLATFORM_COMMISSION_PCT) / 100);
      const providerNet = total - commission;
      await c.query(
        `insert into ledger_entry (booking_id, kind, amount_minor, currency, account, description) values
          ($1, 'charge',              $2, $3, 'platform_escrow',  'renter charge'),
          ($1, 'platform_commission', $4, $3, 'platform_escrow',  'commission split'),
          ($1, 'provider_net',        $5, $3, 'provider_payable', 'provider net')`,
        [bookingId, total, space.currency, commission, providerNet],
      );

      // 8. Booking → confirmed (also writes booking_event)
      await c.query(
        `select transition_booking($1::uuid, 'confirmed'::booking_status, 'system', $2::uuid, 'auto_confirm_after_capture')`,
        [bookingId, user.id],
      );
      await c.query(
        `update booking set payment_state = 'captured' where id = $1`,
        [bookingId],
      );

      return bookingId;
    },
  );

  redirect(`/${input.locale}/booking/${bookingId}/confirmation`);
}
