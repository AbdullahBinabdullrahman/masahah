import createIntlMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "@/lib/i18n/routing";

const intl = createIntlMiddleware(routing);

export function middleware(request: NextRequest) {
  // Auth.js runs as its own route handler at /api/auth/* — middleware only
  // needs to handle locale routing here. Auth state is checked server-side
  // inside layouts via `requireUser` / `requireOrgRole` / `requireAdmin`.
  return intl(request);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
