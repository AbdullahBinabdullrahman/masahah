import { ArrowLeft, Mail } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendMagicLink } from "@/lib/auth/sign-in-action";
import { isLocale } from "@/lib/i18n/locales";

export default async function SignInPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const t = await getTranslations("auth");
  const tc = await getTranslations("common");
  const googleEnabled = !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  const appleEnabled = !!(process.env.AUTH_APPLE_ID && process.env.AUTH_APPLE_SECRET);
  const anyProvider = googleEnabled || appleEnabled;

  return (
    <main className="mx-auto flex min-h-[100svh] max-w-md flex-col px-6 py-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4 rtl:-scale-x-100" />
        {tc("back")}
      </Link>

      <div className="my-auto">
        <Link
          href="/"
          className="mb-8 block text-2xl font-semibold tracking-tight"
          aria-label="masahah"
        >
          {locale === "ar" ? "مساحة" : "masahah"}
        </Link>

        <h1 className="text-3xl font-semibold tracking-tight">{t("signInTitle")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("signInSubtitle")}</p>

        <form action={sendMagicLink} className="mt-8 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">{t("emailLabel")}</Label>
            <Input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              dir="ltr"
              placeholder={t("emailPlaceholder")}
            />
          </div>
          <Button type="submit" variant="accent" size="lg" className="w-full rounded-full">
            <Mail className="size-4" /> {t("sendLink")}
          </Button>
        </form>

        {!anyProvider && (
          <p className="mt-6 text-center text-xs text-muted-foreground">
            {t("providersComingSoon")}
          </p>
        )}
      </div>
    </main>
  );
}
