import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SiteHeader } from "@/components/site-header";
import { isLocale } from "@/lib/i18n/locales";
import { getSpaceById } from "@/lib/queries/space";
import { getCurrentUser } from "@/lib/auth/guards";
import { createBookingAction } from "@/lib/booking/create-booking";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function BookPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);

  const space = await getSpaceById(id, locale);
  if (!space) notFound();

  const t = await getTranslations("book");
  const tt = await getTranslations("home.spaceTypes");
  const intlLocale = locale === "ar" ? "ar-SA" : "en-US";

  // Pick a sensible default period: hourly if available, then daily, then monthly.
  const defaultPeriod: "hour" | "day" | "month" =
    space.pricing.hourMinor != null ? "hour" : space.pricing.dayMinor != null ? "day" : "month";
  const defaultUnitPrice =
    defaultPeriod === "hour"
      ? space.pricing.hourMinor!
      : defaultPeriod === "day"
        ? space.pricing.dayMinor!
        : space.pricing.monthMinor!;

  // Default start: tomorrow at 09:00 local
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  const defaultStart = tomorrow.toISOString().slice(0, 16);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {space.name} · {tt(space.type)} · {space.branchName}
        </p>

        <form action={createBookingAction} className="mt-8 space-y-6">
          <input type="hidden" name="spaceId" value={space.id} />
          <input type="hidden" name="locale" value={locale} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="periodType">{t("period")}</Label>
              <select
                id="periodType"
                name="periodType"
                defaultValue={defaultPeriod}
                className="flex h-10 w-full rounded-md border border-input bg-surface px-3 py-2 text-sm"
              >
                {space.pricing.hourMinor != null && (
                  <option value="hour">
                    {t("hour")} · {formatCurrency(space.pricing.hourMinor, space.currency, intlLocale)}
                  </option>
                )}
                {space.pricing.dayMinor != null && (
                  <option value="day">
                    {t("day")} · {formatCurrency(space.pricing.dayMinor, space.currency, intlLocale)}
                  </option>
                )}
                {space.pricing.monthMinor != null && (
                  <option value="month">
                    {t("month")} · {formatCurrency(space.pricing.monthMinor, space.currency, intlLocale)}
                  </option>
                )}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="units">{t("units")}</Label>
              <Input id="units" name="units" type="number" min={1} max={120} defaultValue={1} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="startsAt">{t("start")}</Label>
              <Input id="startsAt" name="startsAt" type="datetime-local" defaultValue={defaultStart} dir="ltr" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="guests">{t("guests")}</Label>
              <Input id="guests" name="guests" type="number" min={1} max={50} defaultValue={1} />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="discountCode">{t("discountCode")}</Label>
            <Input id="discountCode" name="discountCode" placeholder="WELCOME10" dir="ltr" />
          </div>

          <div className="rounded-lg border border-border bg-surface p-4 text-sm">
            <SummaryRow label={t("subtotal")} amount={formatCurrency(defaultUnitPrice, space.currency, intlLocale)} />
            <SummaryRow label={t("vat")} amount={formatCurrency(Math.round((defaultUnitPrice * 15) / 100), space.currency, intlLocale)} />
            <div className="my-2 h-px bg-border" />
            <SummaryRow
              label={t("total")}
              amount={formatCurrency(defaultUnitPrice + Math.round((defaultUnitPrice * 15) / 100), space.currency, intlLocale)}
              bold
            />
            <p className="mt-2 text-xs text-muted-foreground">{/* Live recompute is a fast-follow — server is the source of truth. */}</p>
          </div>

          <Button type="submit" variant="accent" size="lg" className="w-full rounded-full">
            {t("confirm")}
          </Button>
        </form>
      </main>
    </>
  );
}

function SummaryRow({ label, amount, bold }: { label: string; amount: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className={bold ? "font-semibold text-foreground" : "text-muted-foreground"}>{label}</span>
      <span className={bold ? "font-semibold tabular text-foreground" : "tabular text-foreground"}>{amount}</span>
    </div>
  );
}
