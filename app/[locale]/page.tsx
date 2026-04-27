import Image from "next/image";
import { ArrowRight, Building2, Calendar, MapPin, Sparkles, ShieldCheck, Clock } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";
import { StickySearch } from "@/components/sticky-search";
import { isLocale } from "@/lib/i18n/locales";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=2400&q=80";

const COLLECTIONS = [
  {
    key: "quietRiyadh",
    image: "https://images.unsplash.com/photo-1604328698692-f76ea9498e76?auto=format&fit=crop&w=1200&q=80",
  },
  {
    key: "meetingHourly",
    image: "https://images.unsplash.com/photo-1497215842964-222b430dc094?auto=format&fit=crop&w=1200&q=80",
  },
  {
    key: "monthlyJeddah",
    image: "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=1200&q=80",
  },
] as const;

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const t = await getTranslations("home");
  const tNav = await getTranslations("nav");
  const tt = await getTranslations("home.spaceTypes");
  const tv = await getTranslations("home.valueProps");

  return (
    <>
      <StickySearch />
      <SiteHeader overlay />

      {/* ─── Editorial hero ─────────────────────────────────────────────── */}
      <section className="relative h-[100svh] min-h-[640px] w-full overflow-hidden">
        <Image
          src={HERO_IMAGE}
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover hero-drift"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/40 to-black/65" />

        <div className="relative mx-auto flex h-full max-w-5xl flex-col justify-end px-6 pb-24 text-white">
          <p className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs uppercase tracking-wide backdrop-blur-sm">
            <Sparkles className="size-3.5" />
            {t("heroEyebrow")}
          </p>
          <h1 className="max-w-3xl text-balance text-5xl font-semibold leading-[1.05] md:text-7xl">
            {t("heroTitle")}
          </h1>
          <p className="mt-4 max-w-xl text-lg text-white/85 md:text-xl">{t("heroSubtitle")}</p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild variant="accent" size="lg" className="rounded-full">
              <Link href="/search">
                {t("heroCta")} <ArrowRight className="size-4 rtl:-scale-x-100" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="rounded-full border-white/30 bg-transparent text-white hover:bg-white/10">
              <Link href="/providers">{tNav("forProviders")}</Link>
            </Button>
          </div>

          <p className="mt-12 text-xs uppercase tracking-[0.2em] text-white/60">↓ {t("search.stickyHint")}</p>
        </div>
      </section>

      {/* ─── Featured collections ───────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-10 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">{t("collections.title")}</h2>
            <p className="mt-2 text-muted-foreground">{t("collections.subtitle")}</p>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {COLLECTIONS.map(({ key, image }) => (
            <Link
              key={key}
              href="/search"
              className="group relative aspect-[4/5] overflow-hidden rounded-xl shadow-card"
            >
              <Image
                src={image}
                alt=""
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <h3 className="text-xl font-semibold">{t(`collections.${key}` as never)}</h3>
                <span className="mt-2 inline-flex items-center gap-1 text-sm text-white/85">
                  {tNav("browseSpaces")} <ArrowRight className="size-4 rtl:-scale-x-100" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ─── Space types row ────────────────────────────────────────────── */}
      <section className="bg-secondary/40 py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {(["hot_desk", "private_office", "meeting_room", "dedicated_desk"] as const).map((k) => (
              <Link
                key={k}
                href="/search"
                className="group rounded-lg border border-border bg-surface p-5 transition hover:border-primary/50"
              >
                <div className="mb-3 inline-flex size-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                  {k === "hot_desk" && <Building2 className="size-5" />}
                  {k === "private_office" && <ShieldCheck className="size-5" />}
                  {k === "meeting_room" && <Calendar className="size-5" />}
                  {k === "dedicated_desk" && <MapPin className="size-5" />}
                </div>
                <div className="font-medium text-foreground">{tt(k)}</div>
                <div className="mt-1 text-xs text-muted-foreground">{tNav("browseSpaces")} →</div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Value props ────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <h2 className="mb-12 text-center text-3xl font-semibold tracking-tight">{tv("title")}</h2>
        <div className="grid gap-8 md:grid-cols-3">
          {(["instant", "verified", "flexible"] as const).map((k) => (
            <div key={k} className="text-center">
              <div className="mx-auto mb-4 inline-flex size-12 items-center justify-center rounded-full bg-accent/15 text-accent">
                {k === "instant" && <Clock className="size-6" />}
                {k === "verified" && <ShieldCheck className="size-6" />}
                {k === "flexible" && <Sparkles className="size-6" />}
              </div>
              <h3 className="text-lg font-semibold">{tv(`${k}.title` as never)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{tv(`${k}.body` as never)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ─── Footer ─────────────────────────────────────────────────────── */}
      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-10 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
          <div className="font-semibold text-foreground">
            {locale === "ar" ? "مساحة" : "masahah"}
          </div>
          <div>© {new Date().getFullYear()} masahah</div>
        </div>
      </footer>
    </>
  );
}
