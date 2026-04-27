"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withSession } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/guards";

const Input = z.object({ providerOrgId: z.string().uuid() });

export async function activateProviderAction(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = Input.safeParse({ providerOrgId: formData.get("providerOrgId") });
  if (!parsed.success) throw new Error("invalid_input");

  await withSession({ userId: admin.id, isAdmin: true }, async (_db, c) => {
    await c.query(`update provider_org set status = 'active' where id = $1`, [
      parsed.data.providerOrgId,
    ]);
  });

  revalidatePath("/(admin)", "layout");
}
