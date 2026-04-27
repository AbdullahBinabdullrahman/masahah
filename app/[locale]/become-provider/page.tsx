import { Building2 } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";
import { isLocale } from "@/lib/i18n/locales";

export default async function NoOrgPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const t = await getTranslations("dashboard");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[60svh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div className="mb-6 inline-flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Building2 className="size-7" />
        </div>
        <p className="text-sm text-muted-foreground">{t("noOrg")}</p>
        <Button asChild variant="ghost" className="mt-6">
          <Link href="/">←</Link>
        </Button>
      </main>
    </>
  );
}
