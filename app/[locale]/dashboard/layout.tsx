import { Building2, CalendarDays, LayoutGrid, Settings } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { requireProviderOwner } from "@/lib/auth/provider";
import { SiteHeader } from "@/components/site-header";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireProviderOwner();
  const t = await getTranslations("dashboard.nav");

  const items = [
    { href: "/dashboard", label: t("overview"), icon: <LayoutGrid className="size-4" /> },
    { href: "/dashboard/spaces", label: t("spaces"), icon: <Building2 className="size-4" /> },
    { href: "/dashboard/bookings", label: t("bookings"), icon: <CalendarDays className="size-4" /> },
    { href: "/dashboard/settings", label: t("settings"), icon: <Settings className="size-4" /> },
  ];

  return (
    <>
      <SiteHeader />
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[220px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="mb-3 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {ctx.orgName}
          </div>
          <nav className="flex flex-col gap-1 text-sm">
            {items.map((it) => (
              <Link
                key={it.href}
                href={it.href}
                className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-foreground/85 hover:bg-secondary hover:text-foreground"
              >
                {it.icon}
                {it.label}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </>
  );
}
