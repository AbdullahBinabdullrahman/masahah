import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireProviderOwner } from "@/lib/auth/provider";
import { withSession } from "@/lib/db/client";
import { isLocale } from "@/lib/i18n/locales";

export const dynamic = "force-dynamic";

export default async function DashboardSpacesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const ctx = await requireProviderOwner();
  const t = await getTranslations("dashboard.spacesTable");
  const tt = await getTranslations("home.spaceTypes");

  const rows = await withSession({ userId: ctx.userId, isAdmin: false }, async (_db, c) => {
    const r = await c.query<{
      id: string;
      name: string;
      branch_name: string;
      type: string;
      capacity: number;
      status: string;
    }>(
      `select s.id,
              coalesce(t.name, te.name, s.name) as name,
              br.name as branch_name,
              s.type::text, s.capacity, s.status::text
         from space s
         join branch br on br.id = s.branch_id
         left join space_translation t  on t.space_id = s.id and t.locale = $2
         left join space_translation te on te.space_id = s.id and te.locale = 'en'
        where s.provider_org_id = $1
        order by br.name, s.created_at desc`,
      [ctx.orgId, locale],
    );
    return r.rows;
  });

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">
        {(await getTranslations("dashboard.nav"))("spaces")}
      </h1>

      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-start">{t("name")}</th>
              <th className="px-4 py-3 text-start">{t("branch")}</th>
              <th className="px-4 py-3 text-start">{t("type")}</th>
              <th className="px-4 py-3 text-start">{t("capacity")}</th>
              <th className="px-4 py-3 text-start">{t("status")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium text-foreground">{s.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{s.branch_name}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {tt(s.type as Parameters<typeof tt>[0])}
                </td>
                <td className="px-4 py-3 tabular text-muted-foreground">{s.capacity}</td>
                <td className="px-4 py-3">
                  <span
                    className={
                      s.status === "published"
                        ? "rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success"
                        : "rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground"
                    }
                  >
                    {s.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
