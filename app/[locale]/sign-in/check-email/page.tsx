import { MailCheck } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { isLocale } from "@/lib/i18n/locales";

export default async function CheckEmailPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const t = await getTranslations("auth");

  return (
    <main className="mx-auto flex min-h-[80svh] max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="mb-6 inline-flex size-14 items-center justify-center rounded-full bg-accent/15 text-accent">
        <MailCheck className="size-7" />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">{t("checkEmailTitle")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{t("checkEmailBody")}</p>

      <p className="mt-8 text-xs text-muted-foreground">
        {t("didntReceive")}{" "}
        <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
          {t("tryAgain")}
        </Link>
      </p>

      <Button asChild variant="ghost" size="sm" className="mt-6">
        <Link href="/">← masahah</Link>
      </Button>
    </main>
  );
}
