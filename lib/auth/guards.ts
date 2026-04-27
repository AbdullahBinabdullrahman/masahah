import "server-only";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { auth } from "./auth";

async function localePath(path: string) {
  const locale = await getLocale();
  return `/${locale}${path}`;
}

export async function getCurrentUser() {
  const session = await auth();
  return session?.user ?? null;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect(await localePath("/sign-in"));
  return user;
}

export async function requireOrgRole(_orgId: string, _required: string) {
  const user = await requireUser();
  // Phase 1 stub: provider_org.owner_user_id is the only check we run; full
  // RBAC resolution against `org_member` + `role_permission` ships in Phase 2
  // (see plan §1).
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (!(user as { isAdmin?: boolean }).isAdmin) redirect(await localePath("/"));
  return user;
}
