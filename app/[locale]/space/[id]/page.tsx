import Image from "next/image";
import { notFound } from "next/navigation";
import { Check, Clock, MapPin, ShieldCheck, Users, Zap } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { isLocale } from "@/lib/i18n/locales";
import { getSpaceById } from "@/lib/queries/space";
import { formatCurrency, cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function SpaceDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const space = await getSpaceById(id, locale);
  if (!space) notFound();

  const t = await getTranslations("space");
  const tt = await getTranslations("home.spaceTypes");
  const intlLocale = locale === "ar" ? "ar-SA" : "en-US";
  const hero = space.images[0] ?? null;
  const gallery = space.images.slice(1, 5);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* Hero gallery */}
        <section className="grid grid-cols-1 gap-2 overflow-hidden rounded-xl md:grid-cols-4 md:grid-rows-2">
          <div className="relative aspect-[4/3] md:col-span-2 md:row-span-2 md:aspect-auto">
            {hero && <Image src={hero} alt="" fill priority sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" />}
          </div>
          {gallery.map((src, i) => (
            <div key={i} className="relative hidden aspect-[4/3] md:block">
              <Image src={src} alt="" fill sizes="25vw" className="object-cover" />
            </div>
          ))}
          {/* Pad with placeholders if fewer than 5 images */}
          {Array.from({ length: Math.max(0, 4 - gallery.length) }).map((_, i) => (
            <div key={`p-${i}`} className="hidden aspect-[4/3] bg-secondary md:block" />
          ))}
        </section>

        {/* Header strip */}
        <section className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[1fr_360px]">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-foreground">
              {tt(space.type)}
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight md:text-4xl">{space.name}</h1>
            <p className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-4" />
              {space.branchName} · {space.city}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Users className="size-4" /> {t("capacityShort", { count: space.capacity })}
              </span>
              {space.seatPoolTotal != null && (
                <span className="inline-flex items-center gap-1">
                  <Check className="size-4" /> {t("seatsAvailable", { count: space.seatPoolTotal })}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                {space.bookingMode === "instant" ? <Zap className="size-4" /> : <ShieldCheck className="size-4" />}
                {space.bookingMode === "instant" ? t("instant") : t("approval")}
              </span>
            </div>

            {space.description && (
              <div className="mt-10">
                <h2 className="text-lg font-semibold">{t("about")}</h2>
                <p className="mt-3 leading-relaxed text-foreground/85">{space.description}</p>
              </div>
            )}

            {space.amenities.length > 0 && (
              <div className="mt-10">
                <h2 className="text-lg font-semibold">{t("amenities")}</h2>
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {space.amenities.map((a) => (
                    <li key={a.key} className="inline-flex items-center gap-2 text-sm text-foreground/85">
                      <Check className="size-4 text-success" />
                      {a.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Sticky pricing card */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-xl border border-border bg-surface p-6 shadow-card">
              <h2 className="text-base font-semibold">{t("pricing")}</h2>
              <ul className="mt-4 divide-y divide-border">
                {space.pricing.hourMinor != null && (
                  <PriceRow
                    label={t("perHour")}
                    amount={formatCurrency(space.pricing.hourMinor, space.currency, intlLocale)}
                    icon={<Clock className="size-4" />}
                  />
                )}
                {space.pricing.dayMinor != null && (
                  <PriceRow
                    label={t("perDay")}
                    amount={formatCurrency(space.pricing.dayMinor, space.currency, intlLocale)}
                  />
                )}
                {space.pricing.monthMinor != null && (
                  <PriceRow
                    label={t("perMonth")}
                    amount={formatCurrency(space.pricing.monthMinor, space.currency, intlLocale)}
                  />
                )}
              </ul>
              <Button asChild variant="accent" size="lg" className="mt-6 w-full rounded-full">
                <Link href={`/book/${space.id}`}>{t("bookNow")}</Link>
              </Button>
            </div>
          </aside>
        </section>
      </main>
    </>
  );
}

function PriceRow({ label, amount, icon }: { label: string; amount: string; icon?: React.ReactNode }) {
  return (
    <li className={cn("flex items-center justify-between py-3 text-sm")}>
      <span className="inline-flex items-center gap-2 text-muted-foreground">
        {icon}
        {label}
      </span>
      <span className="font-semibold tabular text-foreground">{amount}</span>
    </li>
  );
}
