"use server";

import { signIn } from "./auth";

export async function sendMagicLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) throw new Error("missing email");
  await signIn("resend", { email, redirectTo: "/me" });
}
