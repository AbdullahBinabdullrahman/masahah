import { Building2, CalendarDays, Coins, MapPin } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireProviderOwner } from "@/lib/auth/provider";
import { withSession } from "@/lib/db/client";
import { isLocale } from "@/lib/i18n/locales";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const ctx = await requireProviderOwner();
  const t = await getTranslations("dashboard");
  const intlLocale = locale === "ar" ? "ar-SA" : "en-US";
  const fmt = new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeStyle: "short" });

  const stats = await withSession({ userId: ctx.userId, isAdmin: false }, async (_db, c) => {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const counts = await c.query<{
      spaces: number;
      branches: number;
      upcoming: number;
      revenue: number;
      currency: string;
    }>(
      `select
        (select count(*) from space  where provider_org_id = $1)::int           as spaces,
        (select count(*) from branch where provider_org_id = $1)::int           as branches,
        (select count(*) from booking
            where provider_org_id = $1
              and status in ('confirmed','in_progress')
              and starts_at >= now())::int                                       as upcoming,
        coalesce((select sum(total_minor) from booking
                   where provider_org_id = $1
                     and status in ('confirmed','in_progress','completed')
                     and starts_at >= $2), 0)::int                              as revenue,
        coalesce((select default_currency from branch where provider_org_id = $1 limit 1), 'SAR') as currency`,
      [ctx.orgId, monthStart.toISOString()],
    );
    const stats = counts.rows[0];

    const recent = await c.query<{
      id: string;
      starts_at: string;
      ends_at: string;
      status: string;
      total_minor: number;
      currency: string;
      space_name: string;
    }>(
      `select b.id, b.starts_at, b.ends_at, b.status::text, b.total_minor, b.currency,
              coalesce(t.name, te.name, s.name) as space_name
         from booking b
         join space s on s.id = b.primary_space_id
         left join space_translation t  on t.space_id = s.id and t.locale = $2
         left join space_translation te on te.space_id = s.id and te.locale = 'en'
        where b.provider_org_id = $1
        order by b.created_at desc
        limit 8`,
      [ctx.orgId, locale],
    );
    return { stats, recent: recent.rows };
  });

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">{t("title")}</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("stats.spaces")} value={stats.stats.spaces} icon={<Building2 className="size-4" />} />
        <Stat label={t("stats.branches")} value={stats.stats.branches} icon={<MapPin className="size-4" />} />
        <Stat label={t("stats.upcoming")} value={stats.stats.upcoming} icon={<CalendarDays className="size-4" />} />
        <Stat
          label={t("stats.revenue")}
          value={formatCurrency(stats.stats.revenue, stats.stats.currency, intlLocale)}
          icon={<Coins className="size-4" />}
        />
      </div>

      <h2 className="mb-3 mt-10 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {t("recent")}
      </h2>
      {stats.recent.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border bg-surface p-8 text-center text-sm text-muted-foreground">
          —
        </p>
      ) : (
        <ul className="space-y-2">
          {stats.recent.map((b) => (
            <li
              key={b.id}
              className="flex items-center justify-between gap-4 rounded-md border border-border bg-surface p-3 text-sm"
            >
              <div className="min-w-0">
                <div className="font-medium text-foreground">{b.space_name}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {fmt.format(new Date(b.starts_at))} → {fmt.format(new Date(b.ends_at))}
                </div>
              </div>
              <div className="text-end">
                <div className="font-semibold tabular text-foreground">
                  {formatCurrency(b.total_minor, b.currency, intlLocale)}
                </div>
                <span className="mt-0.5 inline-flex rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  {b.status}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Stat({ label, value, icon }: { label: string; value: number | string; icon: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4">
      <div className="inline-flex items-center gap-1 text-xs uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-2 text-2xl font-semibold tabular text-foreground">{value}</div>
    </div>
  );
}
