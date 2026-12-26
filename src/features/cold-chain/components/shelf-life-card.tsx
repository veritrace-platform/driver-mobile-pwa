"use client";

import { CalendarClock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ThermalExposure } from "../forecast";
import { useColdChainFormat } from "../use-cold-chain-format";
import { ShelfLifeBadge } from "./badges";

const CARD_TONES = {
  INTACT: "",
  REDUCED: "border-amber-300 bg-amber-50/60",
  EXPIRED: "border-2 border-rose-400 bg-rose-50/70",
} as const;

/** What the journey did to the goods, short enough to read at the dock. Hidden while there is nothing to estimate from. */
export function ShelfLifeCard({
  exposure,
}: {
  exposure: ThermalExposure | undefined;
}) {
  const t = useTranslations("coldChain.exposure");
  const format = useColdChainFormat();
  const shelfLife = exposure?.shelf_life;

  if (!exposure || !shelfLife || exposure.reading_count === 0) {
    return null;
  }

  const figures = [
    {
      label: t("loss"),
      value: t("lossValue", {
        hours: format.number(shelfLife.shelf_life_loss_hours, 2),
        percent: format.number(shelfLife.shelf_life_loss_percent, 2),
      }),
    },
    {
      label: t("remaining"),
      value:
        shelfLife.remaining_shelf_life_hours > 0
          ? t("remainingValue", {
              days: Math.floor(shelfLife.remaining_shelf_life_hours / 24),
              hours: Math.floor(shelfLife.remaining_shelf_life_hours % 24),
            })
          : t("remainingNone"),
    },
    {
      label: t("aboveMax", {
        bound: format.celsius(exposure.max_temp_celsius),
      }),
      value: format.duration(exposure.time_above_max_seconds),
    },
    {
      label: t("highest"),
      value:
        exposure.highest_temperature_celsius === null
          ? "—"
          : format.celsius(exposure.highest_temperature_celsius),
    },
  ];

  return (
    <Card className={cn("space-y-3", CARD_TONES[shelfLife.status])}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <CalendarClock className="size-4 text-[#2563EB]" aria-hidden="true" />
          {t("estimatedExpiration")}
        </h3>
        <ShelfLifeBadge status={shelfLife.status} />
      </div>
      <div>
        <p className="text-2xl font-extrabold tracking-tight text-slate-900">
          {format.calendarDate(shelfLife.estimated_expiration_date)}
        </p>
        <p className="mt-0.5 text-xs font-semibold text-slate-600">
          {t("labelExpiration", {
            date: format.calendarDate(shelfLife.label_expiration_date),
          })}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-t border-slate-200/80 pt-3 text-xs">
        {figures.map((figure) => (
          <div key={figure.label}>
            <dt className="font-medium text-slate-600">{figure.label}</dt>
            <dd className="mt-0.5 font-bold text-slate-900">{figure.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
