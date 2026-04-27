import { ShieldCheck, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { requireAdmin } from "@/lib/auth/guards";
import { SiteHeader } from "@/components/site-header";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const t = await getTranslations("admin");

  return (
    <>
      <SiteHeader />
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[200px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="mb-3 inline-flex items-center gap-2 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <ShieldCheck className="size-4" />
            {t("title")}
          </div>
          <nav className="flex flex-col gap-1 text-sm">
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-md px-3 py-2 hover:bg-secondary"
            >
              <Users className="size-4" />
              {t("providers")}
            </Link>
          </nav>
        </aside>
        <main>{children}</main>
      </div>
    </>
  );
}
