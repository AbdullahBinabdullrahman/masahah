import { useTranslations } from "next-intl";
import { Link } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const t = useTranslations("nav");
  return (
    <main className="mx-auto flex min-h-[60svh] max-w-xl flex-col items-center justify-center px-6 text-center">
      <p className="text-6xl font-semibold text-primary">404</p>
      <p className="mt-2 text-muted-foreground">Page not found.</p>
      <Button asChild className="mt-6 rounded-full" variant="accent">
        <Link href="/">{t("browseSpaces")}</Link>
      </Button>
    </main>
  );
}
