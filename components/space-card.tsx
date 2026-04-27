import Image from "next/image";
import { MapPin, Users } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import type { SpaceCard as Card } from "@/lib/queries/search";
import { formatCurrency } from "@/lib/utils";

export function SpaceCard({
  space,
  locale,
  typeLabel,
}: {
  space: Card;
  locale: "ar" | "en";
  typeLabel: string;
}) {
  const cheapest =
    space.hourMinor != null
      ? { amt: space.hourMinor, suffix: locale === "ar" ? "/ساعة" : "/hr" }
      : space.dayMinor != null
        ? { amt: space.dayMinor, suffix: locale === "ar" ? "/يوم" : "/day" }
        : space.monthMinor != null
          ? { amt: space.monthMinor, suffix: locale === "ar" ? "/شهر" : "/mo" }
          : null;

  return (
    <Link
      href={`/space/${space.id}`}
      className="group block overflow-hidden rounded-xl border border-border bg-surface shadow-card transition hover:shadow-popover"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
        {space.imageUrl && (
          <Image
            src={space.imageUrl}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}
        <span className="absolute top-3 start-3 rounded-full bg-surface/90 px-2.5 py-1 text-xs font-medium text-foreground backdrop-blur-sm">
          {typeLabel}
        </span>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-semibold leading-tight">{space.name}</h3>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="size-3.5" />
              {space.branchName} · {space.city}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Users className="size-3.5" /> {space.capacity}
          </div>
        </div>

        {cheapest && (
          <div className="mt-3 text-sm">
            <span className="font-semibold text-foreground tabular">
              {formatCurrency(cheapest.amt, space.currency, locale === "ar" ? "ar-SA" : "en-US")}
            </span>
            <span className="text-muted-foreground"> {cheapest.suffix}</span>
          </div>
        )}
      </div>
    </Link>
  );
}
