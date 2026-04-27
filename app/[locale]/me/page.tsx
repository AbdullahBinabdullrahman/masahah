import { redirect } from "next/navigation";
import { CalendarClock } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";
import { isLocale } from "@/lib/i18n/locales";
import { getCurrentUser } from "@/lib/auth/guards";
import { withSession } from "@/lib/db/client";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function MyBookingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);

  const bookings = await withSession({ userId: user.id, isAdmin: false }, async (_db, c) => {
    const r = await c.query<{
      id: string;
      starts_at: string;
      ends_at: string;
      status: string;
      total_minor: number;
      currency: string;
      space_name: string;
      city: string;
    }>(
      `select b.id, b.starts_at, b.ends_at, b.status::text, b.total_minor, b.currency,
              coalesce(t.name, te.name, s.name) as space_name, br.city
         from booking b
         join space s on s.id = b.primary_space_id
         join branch br on br.id = b.branch_id
         left join space_translation t  on t.space_id = s.id and t.locale = $1
         left join space_translation te on te.space_id = s.id and te.locale = 'en'
        where b.renter_id = $2
        order by b.starts_at desc
        limit 50`,
      [locale, user.id],
    );
    return r.rows;
  });

  const t = await getTranslations("me");
  const intlLocale = locale === "ar" ? "ar-SA" : "en-US";
  const fmt = new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="mb-8 text-3xl font-semibold tracking-tight">{t("title")}</h1>

        {bookings.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface p-10 text-center">
            <CalendarClock className="mx-auto mb-3 size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
            <Button asChild variant="accent" className="mt-6 rounded-full">
              <Link href="/search">{t("browse")}</Link>
            </Button>
          </div>
        ) : (
          <ul className="space-y-3">
            {bookings.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4"
              >
                <div className="min-w-0">
                  <div className="font-medium text-foreground">{b.space_name}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {b.city} · {fmt.format(new Date(b.starts_at))} → {fmt.format(new Date(b.ends_at))}
                  </div>
                </div>
                <div className="text-end">
                  <div className="font-semibold tabular text-foreground">
                    {formatCurrency(b.total_minor, b.currency, intlLocale)}
                  </div>
                  <span className="mt-1 inline-flex rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-success">
                    {b.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
