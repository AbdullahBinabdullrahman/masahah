import "server-only";
import { db } from "@/lib/db/client";
import { sql } from "drizzle-orm";

export type SpaceCard = {
  id: string;
  name: string;
  branchName: string;
  city: string;
  type: "hot_desk" | "private_office" | "meeting_room" | "whole_venue" | "dedicated_desk";
  capacity: number;
  imageUrl: string | null;
  hourMinor: number | null;
  dayMinor: number | null;
  monthMinor: number | null;
  currency: string;
};

export type SearchFilters = {
  city?: string;
  type?: SpaceCard["type"];
  minCapacity?: number;
};

/**
 * Search published spaces. Returns the localized name + cheapest price per
 * period type + the first image. Joins translation rows by locale, falling
 * back to English.
 */
export async function searchSpaces(filters: SearchFilters, locale: "ar" | "en"): Promise<SpaceCard[]> {
  const result = await db.execute<SpaceCard>(sql`
    select
      s.id,
      coalesce(t.name, te.name, s.name)            as "name",
      coalesce(bt.name, b.name)                    as "branchName",
      b.city                                       as "city",
      s.type::text                                 as "type",
      s.capacity                                   as "capacity",
      (select storage_path from space_image where space_id = s.id order by sort_order limit 1) as "imageUrl",
      (select min(price_minor) from pricing_rule where space_id = s.id and period_type = 'hour')  as "hourMinor",
      (select min(price_minor) from pricing_rule where space_id = s.id and period_type = 'day')   as "dayMinor",
      (select min(price_minor) from pricing_rule where space_id = s.id and period_type = 'month') as "monthMinor",
      b.default_currency                           as "currency"
    from space s
    join branch b           on b.id = s.branch_id and b.status = 'published'
    left join space_translation t  on t.space_id = s.id and t.locale = ${locale}
    left join space_translation te on te.space_id = s.id and te.locale = 'en'
    left join space_translation bt on bt.space_id = s.id and bt.locale = ${locale}
    where s.status = 'published'
      and (${filters.city ?? null}::text is null or b.city = ${filters.city ?? null}::text)
      and (${filters.type ?? null}::text is null or s.type::text = ${filters.type ?? null}::text)
      and (${filters.minCapacity ?? null}::int is null or s.capacity >= ${filters.minCapacity ?? null}::int)
    order by s.created_at desc
    limit 60
  `);

  return result.rows as SpaceCard[];
}

export async function listCities(): Promise<string[]> {
  const result = await db.execute<{ city: string }>(sql`
    select distinct city from branch where status = 'published' order by city
  `);
  return result.rows.map((r) => r.city);
}
