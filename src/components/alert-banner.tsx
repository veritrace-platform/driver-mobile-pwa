"use client";

import {
  AlertTriangle,
  CircleCheck,
  DoorOpen,
  ShieldAlert,
  TrendingUp,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useColdChainFormat, useNow } from "@/features/cold-chain";
import { Link } from "@/i18n/navigation";
import { formatSscc } from "@/lib/gs1/sscc";
import type { BannerAlert } from "@/lib/realtime/banner";
import { cn } from "@/lib/utils";

const CLEARED_BANNER_MS = 12_000;

const STYLES = {
  recall: {
    Icon: ShieldAlert,
    banner: "border-rose-900 bg-rose-700 text-white",
    detail: "text-rose-50",
    button: "bg-white/15 hover:bg-white/25",
  },
  breach: {
    Icon: AlertTriangle,
    banner: "border-rose-800 bg-rose-600 text-white",
    detail: "text-rose-50",
    button: "bg-white/15 hover:bg-white/25",
  },
  warning: {
    Icon: TrendingUp,
    banner: "border-amber-500 bg-amber-400 text-slate-950",
    detail: "text-slate-900",
    button: "bg-slate-950/10 hover:bg-slate-950/20",
  },
  cleared: {
    Icon: CircleCheck,
    banner: "border-emerald-800 bg-emerald-700 text-white",
    detail: "text-emerald-50",
    button: "bg-white/15 hover:bg-white/25",
  },
} as const;

export function AlertBanner({
  alert,
  onDismiss,
}: {
  alert: BannerAlert;
  onDismiss: () => void;
}) {
  const t = useTranslations("shell");
  const format = useColdChainFormat();
  const now = useNow(15_000);
  const { Icon: KindIcon, banner, detail, button } = STYLES[alert.kind];
  const Icon =
    alert.kind === "warning" && alert.event.door_open ? DoorOpen : KindIcon;

  useEffect(() => {
    if (alert.kind !== "cleared") {
      return;
    }
    const timer = setTimeout(onDismiss, CLEARED_BANNER_MS);
    return () => clearTimeout(timer);
  }, [alert.kind, onDismiss]);

  const title = {
    recall: () => t("recallAlertTitle"),
    breach: () => t("breachAlertTitle"),
    warning: () =>
      alert.kind === "warning" ? format.expectation(alert.event, now) : "",
    cleared: () => t("warningClearedTitle"),
  }[alert.kind]();

  return (
    <div
      role="alert"
      className={cn(
        "flex items-center justify-between gap-3 border-b px-4 py-3 shadow-sm",
        banner,
      )}
    >
      <Link
        href={`/shipments/${alert.event.shipment_id}`}
        className="flex min-w-0 flex-1 items-start gap-2.5"
        onClick={onDismiss}
      >
        <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 space-y-0.5">
          <span className="block text-sm font-extrabold">{title}</span>
          {alert.kind === "warning" && (
            <span className={cn("block text-xs font-bold", detail)}>
              {t("warningAdvice", {
                trend: format.trend(alert.event),
                advice: format.advice(alert.event),
              })}
            </span>
          )}
          <span className={cn("block truncate font-mono text-[11px]", detail)}>
            {formatSscc(alert.event.sscc)}
          </span>
        </span>
      </Link>
      <button
        type="button"
        onClick={onDismiss}
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-xl",
          button,
        )}
        aria-label={t("dismiss")}
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
