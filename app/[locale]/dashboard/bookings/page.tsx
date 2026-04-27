import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireProviderOwner } from "@/lib/auth/provider";
import { withSession } from "@/lib/db/client";
import { isLocale } from "@/lib/i18n/locales";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardBookingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const ctx = await requireProviderOwner();
  const tNav = await getTranslations("dashboard.nav");
  const intlLocale = locale === "ar" ? "ar-SA" : "en-US";
  const fmt = new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeStyle: "short" });

  const rows = await withSession({ userId: ctx.userId, isAdmin: false }, async (_db, c) => {
    const r = await c.query<{
      id: string;
      starts_at: string;
      ends_at: string;
      status: string;
      payment_state: string;
      total_minor: number;
      currency: string;
      space_name: string;
      renter_email: string | null;
    }>(
      `select b.id, b.starts_at, b.ends_at, b.status::text, b.payment_state::text,
              b.total_minor, b.currency,
              coalesce(t.name, te.name, s.name) as space_name,
              u.email as renter_email
         from booking b
         join space s on s.id = b.primary_space_id
         join users u on u.id = b.renter_id
         left join space_translation t  on t.space_id = s.id and t.locale = $2
         left join space_translation te on te.space_id = s.id and te.locale = 'en'
        where b.provider_org_id = $1
        order by b.starts_at desc
        limit 100`,
      [ctx.orgId, locale],
    );
    return r.rows;
  });

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">{tNav("bookings")}</h1>

      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-start">Space</th>
              <th className="px-4 py-3 text-start">Renter</th>
              <th className="px-4 py-3 text-start">When</th>
              <th className="px-4 py-3 text-start">Status</th>
              <th className="px-4 py-3 text-end">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3 font-medium text-foreground">{b.space_name}</td>
                <td className="px-4 py-3 text-muted-foreground" dir="ltr">
                  {b.renter_email}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {fmt.format(new Date(b.starts_at))} → {fmt.format(new Date(b.ends_at))}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-foreground">
                    {b.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-end font-semibold tabular text-foreground">
                  {formatCurrency(b.total_minor, b.currency, intlLocale)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-sm text-muted-foreground">
                  —
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
