import { getTranslations, getLocale } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { localeMeta, type Locale } from "@/lib/i18n/locales";

export async function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  const t = await getTranslations("nav");
  const locale = (await getLocale()) as Locale;
  const otherLocale: Locale = locale === "ar" ? "en" : "ar";

  return (
    <header
      className={
        overlay
          ? "absolute inset-x-0 top-0 z-30 text-white"
          : "sticky top-0 z-30 border-b border-border bg-surface/80 backdrop-blur-md"
      }
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link
          href="/"
          className={
            overlay
              ? "text-xl font-semibold tracking-tight text-white"
              : "text-xl font-semibold tracking-tight text-foreground"
          }
        >
          {locale === "ar" ? "مساحة" : "masahah"}
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          <Link
            href="/how-it-works"
            className={overlay ? "text-sm text-white/85 hover:text-white" : "text-sm text-foreground/80 hover:text-foreground"}
          >
            {t("howItWorks")}
          </Link>
          <Link
            href="/providers"
            className={overlay ? "text-sm text-white/85 hover:text-white" : "text-sm text-foreground/80 hover:text-foreground"}
          >
            {t("forProviders")}
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            locale={otherLocale}
            className={
              overlay
                ? "rounded-full border border-white/30 px-3 py-1 text-xs text-white/90 hover:bg-white/10"
                : "rounded-full border border-border px-3 py-1 text-xs text-foreground/80 hover:bg-secondary"
            }
            aria-label={`Switch to ${localeMeta[otherLocale].label}`}
          >
            {localeMeta[otherLocale].label}
          </Link>
          <Button asChild variant={overlay ? "outline" : "ghost"} size="sm">
            <Link href="/sign-in">{t("signIn")}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
