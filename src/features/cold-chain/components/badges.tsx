"use client";

import { DoorOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { ShelfLifeStatus, WarningOutcome } from "../forecast";

const TONES = {
  amber: "border-amber-200/90 bg-amber-50 text-amber-900",
  red: "border-rose-200/90 bg-rose-50 text-rose-800",
  green: "border-emerald-200/90 bg-emerald-50 text-emerald-800",
  neutral: "border-slate-200 bg-slate-100 text-slate-600",
} as const;

const DOTS = {
  amber: "bg-amber-600",
  red: "bg-rose-600",
  green: "bg-emerald-600",
  neutral: "bg-slate-400",
} as const;

type Tone = keyof typeof TONES;

const OUTCOME_TONES: Record<WarningOutcome | "OPEN", Tone> = {
  OPEN: "amber",
  BREACHED: "red",
  CLEARED: "green",
  INCONCLUSIVE: "neutral",
};

const SHELF_LIFE_TONES: Record<ShelfLifeStatus, Tone> = {
  INTACT: "green",
  REDUCED: "amber",
  EXPIRED: "red",
};

function ToneBadge({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap",
        TONES[tone],
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", DOTS[tone])}
      />
      {label}
    </span>
  );
}

export function WarningOutcomeBadge({
  outcome,
}: {
  outcome: WarningOutcome | null;
}) {
  const t = useTranslations("coldChain.outcome");
  const key = outcome ?? "OPEN";
  return <ToneBadge tone={OUTCOME_TONES[key]} label={t(key)} />;
}

/** Marks a warning whose rise an open door explains. */
export function DoorOpenTag() {
  const t = useTranslations("coldChain");
  return (
    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[11px] font-bold whitespace-nowrap text-slate-700">
      <DoorOpen className="size-3.5" aria-hidden="true" />
      {t("doorOpenTag")}
    </span>
  );
}

export function ShelfLifeBadge({ status }: { status: ShelfLifeStatus }) {
  const t = useTranslations("coldChain.shelfLifeStatus");
  return <ToneBadge tone={SHELF_LIFE_TONES[status]} label={t(status)} />;
}
