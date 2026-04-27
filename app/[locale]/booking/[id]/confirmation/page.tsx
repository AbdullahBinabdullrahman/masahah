import { CheckCircle2 } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";
import { isLocale } from "@/lib/i18n/locales";
import { getCurrentUser } from "@/lib/auth/guards";
import { withSession } from "@/lib/db/client";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function BookingConfirmationPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);

  const booking = await withSession({ userId: user.id, isAdmin: false }, async (_db, c) => {
    const r = await c.query<{
      id: string;
      starts_at: string;
      ends_at: string;
      total_minor: number;
      currency: string;
      space_name: string;
      city: string;
    }>(
      `select b.id, b.starts_at, b.ends_at, b.total_minor, b.currency,
              coalesce(t.name, te.name, s.name) as space_name, br.city
         from booking b
         join space s on s.id = b.primary_space_id
         join branch br on br.id = b.branch_id
         left join space_translation t  on t.space_id = s.id and t.locale = $2
         left join space_translation te on te.space_id = s.id and te.locale = 'en'
        where b.id = $1`,
      [id, locale],
    );
    return r.rows[0];
  });
  if (!booking) notFound();

  const t = await getTranslations("book");
  const tm = await getTranslations("me");
  const intlLocale = locale === "ar" ? "ar-SA" : "en-US";
  const fmt = new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[60svh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div className="mb-6 inline-flex size-14 items-center justify-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="size-7" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("thanks")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("thanksBody")}</p>

        <dl className="mt-8 w-full space-y-2 rounded-lg border border-border bg-surface p-4 text-start text-sm">
          <Row label={booking.space_name} value={booking.city} />
          <Row label={tm("from")} value={fmt.format(new Date(booking.starts_at))} />
          <Row label={tm("to")} value={fmt.format(new Date(booking.ends_at))} />
          <Row label={t("total")} value={formatCurrency(booking.total_minor, booking.currency, intlLocale)} bold />
        </dl>

        <Button asChild variant="accent" size="lg" className="mt-8 rounded-full">
          <Link href="/me">{t("viewMyBookings")}</Link>
        </Button>
      </main>
    </>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={bold ? "font-semibold tabular text-foreground" : "tabular text-foreground"}>{value}</dd>
    </div>
  );
}
