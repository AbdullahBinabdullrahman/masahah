/**
 * Seed script for masahah dev. Wipes + reinserts a small but realistic set of
 * provider/branch/space rows so /search has something to render.
 *
 *   pnpm db:seed
 */
import { Pool } from "pg";

const DEMO_PROVIDER_OWNER_EMAIL = "demo@masahah.local";

const HERO_IMAGES = {
  riyadh: [
    "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1600&q=80",
    "https://images.unsplash.com/photo-1604328698692-f76ea9498e76?auto=format&fit=crop&w=1600&q=80",
  ],
  jeddah: [
    "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=1600&q=80",
    "https://images.unsplash.com/photo-1497215842964-222b430dc094?auto=format&fit=crop&w=1600&q=80",
  ],
  dammam: [
    "https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&w=1600&q=80",
  ],
} as const;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL not set.");
    process.exit(1);
  }

  const pool = new Pool({ connectionString: url });
  const c = await pool.connect();
  try {
    await c.query("begin");

    console.log("→ wiping prior seed data");
    await c.query(`
      truncate table
        booking_resource, booking_event, booking,
        discount_redemption, discount_code, blackout, booking_mode_override, pricing_rule,
        space_amenity, space_image, space_translation, seat_pool, space,
        cancellation_rung, cancellation_policy, branch,
        org_member_branch_scope, org_invite, org_member,
        provider_subscription, provider_org
      restart identity cascade
    `);

    console.log("→ ensuring demo user exists");
    const { rows: userRows } = await c.query<{ id: string }>(
      `insert into users (email, name, preferred_locale)
       values ($1, $2, 'ar')
       on conflict (email) do update set name = excluded.name
       returning id`,
      [DEMO_PROVIDER_OWNER_EMAIL, "Demo Provider"],
    );
    const ownerId = userRows[0].id;

    console.log("→ creating provider org");
    const { rows: orgRows } = await c.query<{ id: string }>(
      `insert into provider_org (slug, legal_name, display_name, country, status, owner_user_id)
       values ('riyadh-collective', 'Riyadh Collective Spaces', 'Riyadh Collective', 'SA', 'active', $1)
       returning id`,
      [ownerId],
    );
    const orgId = orgRows[0].id;

    console.log("→ creating branches");
    const branches = [
      {
        key: "olaya",
        name: "Olaya Tower",
        nameAr: "برج العليا",
        city: "Riyadh",
        cityAr: "الرياض",
        lat: 24.6951,
        lng: 46.6856,
      },
      {
        key: "tahliyah",
        name: "Tahliyah Loft",
        nameAr: "لوفت التحلية",
        city: "Jeddah",
        cityAr: "جدة",
        lat: 21.5810,
        lng: 39.1601,
      },
      {
        key: "corniche",
        name: "Corniche Studio",
        nameAr: "ستوديو الكورنيش",
        city: "Dammam",
        cityAr: "الدمام",
        lat: 26.4282,
        lng: 50.0888,
      },
    ];
    const branchIds: Record<string, string> = {};
    for (const b of branches) {
      const { rows } = await c.query<{ id: string }>(
        `insert into branch (provider_org_id, name, city, country, lat, lng, status, opening_hours)
         values ($1, $2, $3, 'SA', $4, $5, 'published', '{"mon":[["08:00","22:00"]]}'::jsonb)
         returning id`,
        [orgId, b.name, b.city, b.lat, b.lng],
      );
      branchIds[b.key] = rows[0].id;
    }

    console.log("→ creating spaces");
    type SpaceSeed = {
      branchKey: keyof typeof branchIds;
      type: "hot_desk" | "private_office" | "meeting_room" | "dedicated_desk";
      name: string;
      nameAr: string;
      descriptionEn: string;
      descriptionAr: string;
      capacity: number;
      seats?: number; // for hot_desk + dedicated_desk
      hourMinor: number; // SAR halalas
      dayMinor: number;
      monthMinor?: number;
      images: readonly string[];
      amenities: string[];
    };

    const spaces: SpaceSeed[] = [
      {
        branchKey: "olaya",
        type: "hot_desk",
        name: "Olaya Hot Desks",
        nameAr: "مقاعد مشتركة في العليا",
        descriptionEn: "Open seating with fast Wi-Fi and a quiet work zone in the heart of Olaya.",
        descriptionAr: "مقاعد مفتوحة مع إنترنت سريع وزاوية عمل هادئة في قلب العليا.",
        capacity: 1,
        seats: 24,
        hourMinor: 1500,
        dayMinor: 8000,
        monthMinor: 99000,
        images: HERO_IMAGES.riyadh,
        amenities: ["wifi", "coffee", "prayer_room", "quiet"],
      },
      {
        branchKey: "olaya",
        type: "private_office",
        name: "Olaya Executive Office",
        nameAr: "مكتب تنفيذي في العليا",
        descriptionEn: "Private 4-person office with floor-to-ceiling glass and a city view.",
        descriptionAr: "مكتب خاص لأربعة أشخاص بإطلالة على المدينة وزجاج من الأرض إلى السقف.",
        capacity: 4,
        hourMinor: 6500,
        dayMinor: 38000,
        monthMinor: 590000,
        images: [HERO_IMAGES.riyadh[1]],
        amenities: ["wifi", "coffee", "whiteboard", "video_conference", "reception"],
      },
      {
        branchKey: "olaya",
        type: "meeting_room",
        name: "Olaya Boardroom",
        nameAr: "قاعة اجتماعات العليا",
        descriptionEn: "Boardroom for 8 with a 75” display and conference phone.",
        descriptionAr: "قاعة اجتماعات لثمانية أشخاص بشاشة 75 بوصة وهاتف مؤتمرات.",
        capacity: 8,
        hourMinor: 12000,
        dayMinor: 70000,
        images: [HERO_IMAGES.riyadh[0]],
        amenities: ["wifi", "whiteboard", "video_conference", "coffee"],
      },
      {
        branchKey: "tahliyah",
        type: "hot_desk",
        name: "Tahliyah Lounge",
        nameAr: "لوفت التحلية المشترك",
        descriptionEn: "Casual lounge seating with espresso bar and natural light.",
        descriptionAr: "جلسات مريحة مع بار قهوة وإضاءة طبيعية.",
        capacity: 1,
        seats: 18,
        hourMinor: 1200,
        dayMinor: 6500,
        monthMinor: 79000,
        images: HERO_IMAGES.jeddah,
        amenities: ["wifi", "coffee", "parking"],
      },
      {
        branchKey: "tahliyah",
        type: "private_office",
        name: "Tahliyah Studio Suite",
        nameAr: "جناح التحلية الخاص",
        descriptionEn: "Bright 2-person studio with a balcony.",
        descriptionAr: "جناح خاص لشخصين بإطلالة على شرفة مفتوحة.",
        capacity: 2,
        hourMinor: 4500,
        dayMinor: 26000,
        monthMinor: 380000,
        images: [HERO_IMAGES.jeddah[0]],
        amenities: ["wifi", "coffee", "parking", "quiet"],
      },
      {
        branchKey: "tahliyah",
        type: "meeting_room",
        name: "Tahliyah Workshop Room",
        nameAr: "غرفة ورش التحلية",
        descriptionEn: "Workshop space for 12 with movable furniture and a long whiteboard wall.",
        descriptionAr: "غرفة لورش العمل تتسع لاثني عشر شخصاً مع أثاث متحرك وجدار سبورة طويل.",
        capacity: 12,
        hourMinor: 14000,
        dayMinor: 80000,
        images: [HERO_IMAGES.jeddah[1]],
        amenities: ["wifi", "whiteboard", "coffee", "video_conference"],
      },
      {
        branchKey: "corniche",
        type: "hot_desk",
        name: "Corniche Open Floor",
        nameAr: "الطابق المفتوح في الكورنيش",
        descriptionEn: "Sea-facing open floor with a long shared table.",
        descriptionAr: "طابق مفتوح يطل على البحر مع طاولة مشتركة طويلة.",
        capacity: 1,
        seats: 14,
        hourMinor: 1000,
        dayMinor: 6000,
        monthMinor: 69000,
        images: HERO_IMAGES.dammam,
        amenities: ["wifi", "coffee", "quiet"],
      },
      {
        branchKey: "corniche",
        type: "dedicated_desk",
        name: "Corniche Dedicated Desk",
        nameAr: "مكتب شهري في الكورنيش",
        descriptionEn: "Your own desk with locker, monthly only.",
        descriptionAr: "مكتبك الخاص مع خزانة، حجز شهري فقط.",
        capacity: 1,
        seats: 6,
        hourMinor: 0,
        dayMinor: 0,
        monthMinor: 120000,
        images: HERO_IMAGES.dammam,
        amenities: ["wifi", "coffee", "parking", "mail_handling", "reception"],
      },
    ];

    for (const s of spaces) {
      const { rows } = await c.query<{ id: string }>(
        `insert into space (provider_org_id, branch_id, type, name, capacity, is_exclusive, status)
         values ($1, $2, $3::space_type, $4, $5, false, 'published')
         returning id`,
        [orgId, branchIds[s.branchKey], s.type, s.name, s.capacity],
      );
      const spaceId = rows[0].id;

      // seat pool for counted-inventory types
      if (s.seats) {
        await c.query(`insert into seat_pool (space_id, total_seats) values ($1, $2)`, [
          spaceId,
          s.seats,
        ]);
      }

      // pricing rules
      if (s.hourMinor > 0) {
        await c.query(
          `insert into pricing_rule (space_id, period_type, price_minor) values ($1, 'hour', $2)`,
          [spaceId, s.hourMinor],
        );
      }
      if (s.dayMinor > 0) {
        await c.query(
          `insert into pricing_rule (space_id, period_type, price_minor) values ($1, 'day', $2)`,
          [spaceId, s.dayMinor],
        );
      }
      if (s.monthMinor) {
        await c.query(
          `insert into pricing_rule (space_id, period_type, price_minor) values ($1, 'month', $2)`,
          [spaceId, s.monthMinor],
        );
      }

      // translations
      await c.query(
        `insert into space_translation (space_id, locale, name, description) values
          ($1, 'en', $2, $3),
          ($1, 'ar', $4, $5)`,
        [spaceId, s.name, s.descriptionEn, s.nameAr, s.descriptionAr],
      );

      // images
      for (let i = 0; i < s.images.length; i++) {
        await c.query(
          `insert into space_image (space_id, storage_path, sort_order) values ($1, $2, $3)`,
          [spaceId, s.images[i], i],
        );
      }

      // amenities
      for (const key of s.amenities) {
        await c.query(
          `insert into space_amenity (space_id, amenity_id)
             select $1, id from amenity where key = $2`,
          [spaceId, key],
        );
      }
    }

    await c.query("commit");
    console.log("✓ seed complete:");
    console.log(`  user:  ${DEMO_PROVIDER_OWNER_EMAIL}`);
    console.log(`  org:   Riyadh Collective`);
    console.log(`  ${branches.length} branches, ${spaces.length} spaces`);
  } catch (err) {
    await c.query("rollback").catch(() => {});
    console.error(err);
    process.exit(1);
  } finally {
    c.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
