import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireProviderOwner } from "@/lib/auth/provider";
import { withSession } from "@/lib/db/client";
import { isLocale } from "@/lib/i18n/locales";

export const dynamic = "force-dynamic";

export default async function DashboardSettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const ctx = await requireProviderOwner();
  const tNav = await getTranslations("dashboard.nav");

  const org = await withSession({ userId: ctx.userId, isAdmin: false }, async (_db, c) => {
    const r = await c.query<{
      legal_name: string;
      display_name: string;
      slug: string;
      country: string;
      vat_number: string | null;
      status: string;
    }>(
      `select legal_name, display_name, slug, country, vat_number, status::text
         from provider_org where id = $1`,
      [ctx.orgId],
    );
    return r.rows[0];
  });

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">{tNav("settings")}</h1>

      <dl className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-surface p-6 sm:grid-cols-2">
        <Field label="Display name" value={org.display_name} />
        <Field label="Legal name" value={org.legal_name} />
        <Field label="Slug" value={org.slug} mono />
        <Field label="Country" value={org.country} />
        <Field label="VAT number" value={org.vat_number ?? "—"} mono />
        <Field label="Status" value={org.status} />
      </dl>

      <p className="mt-4 text-xs text-muted-foreground">
        Editing settings ships in Phase 2 (RBAC + member invites).
      </p>
    </>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={mono ? "mt-1 font-mono text-sm" : "mt-1 text-sm font-medium text-foreground"}>{value}</dd>
    </div>
  );
}
