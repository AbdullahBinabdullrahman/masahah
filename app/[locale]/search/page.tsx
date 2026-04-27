import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/site-header";
import { SpaceCard } from "@/components/space-card";
import { SearchFilters } from "@/components/search-filters";
import { searchSpaces, listCities, type SpaceCard as Card } from "@/lib/queries/search";
import { isLocale } from "@/lib/i18n/locales";

export const dynamic = "force-dynamic"; // search results depend on URL params

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const sp = await searchParams;
  const city = typeof sp.city === "string" ? sp.city : undefined;
  const type = (typeof sp.type === "string" ? sp.type : undefined) as Card["type"] | undefined;
  const minCapacity = typeof sp.cap === "string" ? Number(sp.cap) || undefined : undefined;

  const [spaces, cities, t, tt] = await Promise.all([
    searchSpaces({ city, type, minCapacity }, locale),
    listCities(),
    getTranslations("search"),
    getTranslations("home.spaceTypes"),
  ]);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("resultsCount", { count: spaces.length })}</p>
        </div>

        <SearchFilters cities={cities} />

        {spaces.length === 0 ? (
          <p className="mt-16 text-center text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {spaces.map((s) => (
              <SpaceCard key={s.id} space={s} locale={locale} typeLabel={tt(s.type)} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
