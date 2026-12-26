"use client";

import { DoorOpen, TrendingDown, TrendingUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { findOpenWarning, type Warning } from "../forecast";
import { useColdChainFormat } from "../use-cold-chain-format";
import { useNow } from "../use-now";
import { DoorOpenTag, WarningOutcomeBadge } from "./badges";

const CLOSED_SHOWN = 5;

/** The open warning of a shipment as a banner, and the closed ones with their outcome. */
export function ShipmentWarnings({ warnings }: { warnings: Warning[] }) {
  const t = useTranslations("coldChain.shipmentWarnings");
  const format = useColdChainFormat();
  const now = useNow(15_000);
  const open = findOpenWarning(warnings);
  const closed = warnings.filter((warning) => warning.outcome !== null);

  if (warnings.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {open && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
            {open.door_open ? (
              <DoorOpen className="size-4" aria-hidden="true" />
            ) : open.bound === "MAX" ? (
              <TrendingUp className="size-4" aria-hidden="true" />
            ) : (
              <TrendingDown className="size-4" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-0.5 text-xs">
            <p className="font-extrabold text-amber-950">
              {format.expectation(open, now)}
            </p>
            <p className="font-medium text-amber-900">
              {t("openDetail", {
                trend: format.trend(open),
                temperature: format.celsius(open.temperature_celsius),
                time: format.time(Date.parse(open.issued_at), false),
              })}
            </p>
            <p className="font-bold text-amber-950">{format.advice(open)}</p>
          </div>
        </div>
      )}
      {closed.length > 0 && (
        <div>
          <h4 className="text-[11px] font-bold text-slate-500">
            {t("history", { count: closed.length })}
          </h4>
          <ul className="mt-1.5 divide-y divide-slate-100">
            {closed.slice(0, CLOSED_SHOWN).map((warning) => (
              <li
                key={warning.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
              >
                <span className="font-medium text-slate-600">
                  {t("historyItem", {
                    time: format.time(Date.parse(warning.issued_at), true),
                    bound: format.celsius(warning.bound_celsius),
                  })}
                  {warning.lead_time_seconds !== null && (
                    <span className="font-bold text-slate-900">
                      {" · "}
                      {t("leadTime", {
                        duration: format.duration(warning.lead_time_seconds),
                      })}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-1.5">
                  {warning.door_open && <DoorOpenTag />}
                  <WarningOutcomeBadge outcome={warning.outcome} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
