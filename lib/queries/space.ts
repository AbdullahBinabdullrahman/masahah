import "server-only";
import { db } from "@/lib/db/client";
import { sql } from "drizzle-orm";

export type SpaceDetail = {
  id: string;
  type: "hot_desk" | "private_office" | "meeting_room" | "whole_venue" | "dedicated_desk";
  capacity: number;
  bookingMode: "instant" | "request";
  isExclusive: boolean;
  status: string;
  branchId: string;
  branchName: string;
  city: string;
  country: string;
  timezone: string;
  currency: string;
  name: string;
  description: string | null;
  images: string[];
  amenities: { key: string; label: string; icon: string | null }[];
  pricing: { hourMinor: number | null; dayMinor: number | null; monthMinor: number | null };
  seatPoolTotal: number | null;
};

export async function getSpaceById(id: string, locale: "ar" | "en"): Promise<SpaceDetail | null> {
  const detail = await db.execute<{
    id: string;
    type: SpaceDetail["type"];
    capacity: number;
    booking_mode: "instant" | "request";
    is_exclusive: boolean;
    status: string;
    branch_id: string;
    branch_name: string;
    city: string;
    country: string;
    timezone: string;
    currency: string;
    name: string;
    description: string | null;
  }>(sql`
    select
      s.id,
      s.type::text as type,
      s.capacity,
      s.booking_mode::text as booking_mode,
      s.is_exclusive,
      s.status::text as status,
      b.id as branch_id,
      b.name as branch_name,
      b.city,
      b.country,
      b.timezone,
      b.default_currency as currency,
      coalesce(t.name, te.name, s.name) as name,
      coalesce(t.description, te.description) as description
    from space s
    join branch b on b.id = s.branch_id
    left join space_translation t  on t.space_id = s.id and t.locale = ${locale}
    left join space_translation te on te.space_id = s.id and te.locale = 'en'
    where s.id = ${id}
      and (s.status = 'published' or true)
    limit 1
  `);

  if (detail.rows.length === 0) return null;
  const row = detail.rows[0];

  const [imgs, ams, prices, pool] = await Promise.all([
    db.execute<{ storage_path: string }>(sql`
      select storage_path from space_image where space_id = ${id} order by sort_order
    `),
    db.execute<{ key: string; icon: string | null; label: string }>(sql`
      select a.key, a.icon, coalesce(at.label, ate.label, a.key) as label
        from space_amenity sa
        join amenity a on a.id = sa.amenity_id
        left join amenity_translation at  on at.amenity_id = a.id and at.locale = ${locale}
        left join amenity_translation ate on ate.amenity_id = a.id and ate.locale = 'en'
       where sa.space_id = ${id}
       order by a.key
    `),
    db.execute<{ period_type: string; price_minor: number }>(sql`
      select period_type::text, min(price_minor) as price_minor
        from pricing_rule where space_id = ${id}
       group by period_type
    `),
    db.execute<{ total_seats: number }>(sql`
      select total_seats from seat_pool where space_id = ${id} limit 1
    `),
  ]);

  const pricing = {
    hourMinor: prices.rows.find((r) => r.period_type === "hour")?.price_minor ?? null,
    dayMinor: prices.rows.find((r) => r.period_type === "day")?.price_minor ?? null,
    monthMinor: prices.rows.find((r) => r.period_type === "month")?.price_minor ?? null,
  };

  return {
    id: row.id,
    type: row.type,
    capacity: row.capacity,
    bookingMode: row.booking_mode,
    isExclusive: row.is_exclusive,
    status: row.status,
    branchId: row.branch_id,
    branchName: row.branch_name,
    city: row.city,
    country: row.country,
    timezone: row.timezone,
    currency: row.currency,
    name: row.name,
    description: row.description,
    images: imgs.rows.map((r) => r.storage_path),
    amenities: ams.rows.map((r) => ({ key: r.key, label: r.label, icon: r.icon })),
    pricing,
    seatPoolTotal: pool.rows[0]?.total_seats ?? null,
  };
}
