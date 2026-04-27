"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Search, MapPin, Calendar, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Docks to the top of the viewport once the editorial hero scrolls past.
 * Fades in / out so it never competes with the hero's first impression.
 */
export function StickySearch() {
  const t = useTranslations("home.search");
  const tt = useTranslations("home.spaceTypes");
  const [docked, setDocked] = useState(false);

  useEffect(() => {
    const onScroll = () => setDocked(window.scrollY > window.innerHeight * 0.7);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      aria-hidden={!docked}
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-all duration-300",
        docked ? "translate-y-0 opacity-100" : "-translate-y-4 opacity-0 pointer-events-none",
      )}
    >
      <div className="border-b border-border bg-surface/95 backdrop-blur-md shadow-card">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 md:gap-3">
          <span className="hidden text-xl font-semibold tracking-tight text-foreground md:block">
            {/* Brand mark mirrors the AR/EN current locale via the page header */}
            <span lang="ar">مساحة</span>
          </span>
          <SearchField icon={<MapPin className="size-4" />} label={t("city")} placeholder={t("anyCity")} />
          <SearchField icon={<Calendar className="size-4" />} label={t("dates")} placeholder={t("anyDates")} />
          <SearchField
            icon={<Building2 className="size-4" />}
            label={t("type")}
            placeholder={tt("hot_desk")}
          />
          <Button variant="accent" size="md" className="gap-2 ms-auto">
            <Search className="size-4" />
            <span className="hidden sm:inline">{t("submit")}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

function SearchField({
  icon,
  label,
  placeholder,
}: {
  icon: React.ReactNode;
  label: string;
  placeholder: string;
}) {
  return (
    <button
      type="button"
      className="group flex flex-1 items-center gap-2 rounded-full border border-border bg-surface px-3 py-2 text-start hover:border-foreground/40"
    >
      <span className="text-muted-foreground">{icon}</span>
      <span className="flex flex-col">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span className="text-sm text-foreground">{placeholder}</span>
      </span>
    </button>
  );
}
