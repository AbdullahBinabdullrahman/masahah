"use client";

import { useTranslations } from "next-intl";
import { useRouter, usePathname } from "@/lib/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { Building2, MapPin, Users, X } from "lucide-react";

const SPACE_TYPES = ["hot_desk", "private_office", "meeting_room", "dedicated_desk"] as const;

export function SearchFilters({ cities }: { cities: string[] }) {
  const t = useTranslations("search.filters");
  const tt = useTranslations("home.spaceTypes");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function update(key: string, value: string | null) {
    const sp = new URLSearchParams(params.toString());
    if (!value) sp.delete(key);
    else sp.set(key, value);
    router.replace(`${pathname}?${sp.toString()}`);
  }

  const city = params.get("city") ?? "";
  const type = params.get("type") ?? "";
  const cap = params.get("cap") ?? "";

  const dirty = !!(city || type || cap);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Pill label={t("city")} icon={<MapPin className="size-3.5" />}>
        <select
          value={city}
          onChange={(e) => update("city", e.target.value || null)}
          className="bg-transparent text-sm focus:outline-hidden"
        >
          <option value="">{t("anyCity")}</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Pill>

      <Pill label={t("type")} icon={<Building2 className="size-3.5" />}>
        <select
          value={type}
          onChange={(e) => update("type", e.target.value || null)}
          className="bg-transparent text-sm focus:outline-hidden"
        >
          <option value="">{t("anyType")}</option>
          {SPACE_TYPES.map((k) => (
            <option key={k} value={k}>
              {tt(k)}
            </option>
          ))}
        </select>
      </Pill>

      <Pill label={t("capacity")} icon={<Users className="size-3.5" />}>
        <select
          value={cap}
          onChange={(e) => update("cap", e.target.value || null)}
          className="bg-transparent text-sm focus:outline-hidden"
        >
          <option value="">{t("anyCapacity")}</option>
          <option value="1">1+</option>
          <option value="2">2+</option>
          <option value="4">4+</option>
          <option value="8">8+</option>
        </select>
      </Pill>

      {dirty && (
        <button
          type="button"
          onClick={() => router.replace(pathname)}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="size-3.5" /> {t("clear")}
        </button>
      )}
    </div>
  );
}

function Pill({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5">
      <span className="text-muted-foreground">{icon}</span>
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}
