import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { isLocale } from "@/lib/i18n/locales";
import { requireAdmin } from "@/lib/auth/guards";
import { withSession } from "@/lib/db/client";
import { activateProviderAction } from "@/lib/admin/activate-provider";

export const dynamic = "force-dynamic";

export default async function AdminProvidersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) return null;
  setRequestLocale(locale);

  const admin = await requireAdmin();
  const t = await getTranslations("admin");

  const orgs = await withSession({ userId: admin.id, isAdmin: true }, async (_db, c) => {
    const r = await c.query<{
      id: string;
      display_name: string;
      slug: string;
      country: string;
      status: string;
      created_at: string;
      owner_email: string | null;
    }>(
      `select po.id, po.display_name, po.slug, po.country, po.status::text,
              po.created_at::text, u.email as owner_email
         from provider_org po
         left join users u on u.id = po.owner_user_id
        order by po.status = 'pending' desc, po.created_at desc`,
    );
    return r.rows;
  });

  const pending = orgs.filter((o) => o.status === "pending");

  return (
    <>
      <h1 className="mb-2 text-2xl font-semibold tracking-tight">{t("providers")}</h1>
      <p className="mb-8 text-sm text-muted-foreground">{t("pendingProviders")}</p>

      <section className="mb-10">
        {pending.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border bg-surface p-8 text-center text-sm text-muted-foreground">
            {t("noPending")}
          </p>
        ) : (
          <ul className="space-y-2">
            {pending.map((o) => (
              <li
                key={o.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4"
              >
                <div>
                  <div className="font-medium text-foreground">{o.display_name}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {o.country} · {o.owner_email ?? "—"}
                  </div>
                </div>
                <form action={activateProviderAction}>
                  <input type="hidden" name="providerOrgId" value={o.id} />
                  <Button type="submit" variant="accent" size="sm" className="rounded-full">
                    {t("activate")}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          All providers
        </h2>
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-start">Name</th>
                <th className="px-4 py-3 text-start">Owner</th>
                <th className="px-4 py-3 text-start">Country</th>
                <th className="px-4 py-3 text-start">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {orgs.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 font-medium text-foreground">{o.display_name}</td>
                  <td className="px-4 py-3 text-muted-foreground" dir="ltr">{o.owner_email}</td>
                  <td className="px-4 py-3 text-muted-foreground">{o.country}</td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        o.status === "active"
                          ? "rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success"
                          : "rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground"
                      }
                    >
                      {o.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
