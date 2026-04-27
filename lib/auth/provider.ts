import "server-only";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { withSession } from "@/lib/db/client";
import { getCurrentUser } from "./guards";

export type ProviderContext = {
  userId: string;
  userEmail: string | null;
  orgId: string;
  orgName: string;
  orgSlug: string;
};

/**
 * Phase 1 stub: a provider is whoever is the `owner_user_id` on a provider_org
 * row. Phase 2 will use org_member + role_permission for full RBAC.
 *
 * On the dashboard, returns the org context. If the user owns no org we redirect
 * to the dashboard's empty-state page rather than to /sign-in.
 */
export async function requireProviderOwner(redirectIfNoOrg = "/become-provider") {
  const locale = await getLocale();
  const user = await getCurrentUser();
  if (!user?.id) redirect(`/${locale}/sign-in`);

  const ctx = await withSession({ userId: user.id, isAdmin: false }, async (_db, c) => {
    const r = await c.query<{
      id: string;
      display_name: string;
      slug: string;
    }>(
      `select id, display_name, slug from provider_org where owner_user_id = $1 limit 1`,
      [user.id],
    );
    return r.rows[0] ?? null;
  });

  if (!ctx) redirect(`/${locale}${redirectIfNoOrg}`);

  return {
    userId: user.id,
    userEmail: user.email ?? null,
    orgId: ctx.id,
    orgName: ctx.display_name,
    orgSlug: ctx.slug,
  } as ProviderContext;
}
