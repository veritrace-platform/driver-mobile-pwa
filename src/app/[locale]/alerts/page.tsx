"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Thermometer,
  TrendingUp,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import {
  BreachStateBadge,
  ShipmentStatusBadge,
} from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DoorOpenTag,
  useColdChainFormat,
  useNow,
  useWarningsQuery,
  WarningOutcomeBadge,
} from "@/features/cold-chain";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import { isApiError, unwrap } from "@/lib/api/errors";
import { queryKeys } from "@/lib/api/query-client";
import { formatSscc } from "@/lib/gs1/sscc";
import { cn } from "@/lib/utils";
import { formatDateTime, formatTemperature } from "@/utils/format";

type Filter = "ALL" | "OPEN" | "WARNINGS" | "RECALLED";

export default function PwaAlertsPage() {
  const { user, isOnline } = usePwaSession();
  const locale = useLocale();
  const t = useTranslations("alerts");
  const tStatus = useTranslations("status");

  const [filter, setFilter] = useState<Filter>("ALL");
  const format = useColdChainFormat();
  const now = useNow(15_000);

  const incidentsQuery = useQuery({
    queryKey: queryKeys.telemetry.incidents({ limit: 30 }),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/telemetry/incidents", {
          params: { query: { limit: 30 } },
        }),
      ),
    enabled: Boolean(user && isOnline),
  });

  const recallsQuery = useQuery({
    queryKey: queryKeys.shipments.list({ status: "RECALLED", limit: 20 }),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/shipments", {
          params: { query: { status: "RECALLED", limit: 20 } },
        }),
      ),
    enabled: Boolean(user && isOnline),
  });

  const warningsQuery = useWarningsQuery(
    { limit: 30 },
    Boolean(user && isOnline),
  );

  const incidents = incidentsQuery.data?.items ?? [];
  const warnings = warningsQuery.data?.items ?? [];
  const recalls = recallsQuery.data?.items ?? [];
  const openCount = useMemo(
    () => incidents.filter((i) => i.ended_at === null).length,
    [incidents],
  );
  const openWarningCount = warnings.filter((w) => w.outcome === null).length;
  const visibleIncidents =
    filter === "OPEN"
      ? incidents.filter((i) => i.ended_at === null)
      : filter === "ALL"
        ? incidents
        : [];
  const visibleRecalls =
    filter === "ALL" || filter === "RECALLED" ? recalls : [];
  // Among all alerts only the open warnings count as news; the closed ones have a tab of their own.
  const visibleWarnings =
    filter === "WARNINGS"
      ? warnings
      : filter === "ALL" || filter === "OPEN"
        ? warnings.filter((w) => w.outcome === null)
        : [];
  const isEmpty =
    visibleIncidents.length === 0 &&
    visibleRecalls.length === 0 &&
    visibleWarnings.length === 0;

  const problem = isApiError(incidentsQuery.error)
    ? incidentsQuery.error.problem
    : null;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="font-mono text-[10px] font-bold tracking-widest text-[#2563EB] uppercase">
            {t("kicker")}
          </span>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            {t("title")}
          </h1>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!isOnline || incidentsQuery.isFetching}
          onClick={() => {
            void incidentsQuery.refetch();
            void recallsQuery.refetch();
            void warningsQuery.refetch();
          }}
        >
          <RefreshCw
            className={cn(
              "size-4",
              incidentsQuery.isFetching && "animate-spin",
            )}
            aria-hidden="true"
          />
          {t("refresh")}
        </Button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">
            {t("warningsTitle")}
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-extrabold",
              openWarningCount > 0 ? "text-amber-700" : "text-emerald-600",
            )}
          >
            {openWarningCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">
            {tStatus("BREACH_OPEN")}
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-extrabold",
              openCount > 0 ? "text-rose-600" : "text-emerald-600",
            )}
          >
            {openCount}
          </p>
        </div>
        <div
          className={cn(
            "rounded-2xl border p-3.5 shadow-xs",
            recalls.length > 0
              ? "border-rose-300 bg-rose-50"
              : "border-slate-200/90 bg-white",
          )}
        >
          <p
            className={cn(
              "text-xs font-semibold",
              recalls.length > 0 ? "text-rose-700" : "text-slate-500",
            )}
          >
            {tStatus("RECALLED")}
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-extrabold",
              recalls.length > 0 ? "text-rose-700" : "text-slate-900",
            )}
          >
            {recalls.length}
          </p>
        </div>
      </div>

      {/* Filter Pill Bar (>=44px height) */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xs">
        {(
          [
            { id: "ALL", label: t("filterAll") },
            { id: "OPEN", label: t("filterOpen") },
            { id: "WARNINGS", label: t("filterWarnings") },
            { id: "RECALLED", label: t("filterRecalled") },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={cn(
              "min-h-11 truncate rounded-xl px-1 text-xs font-bold transition-colors",
              filter === tab.id
                ? "bg-[#0F172A] text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-100",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ProblemBanner problem={problem} />

      {visibleRecalls.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-rose-700 uppercase">
            <ShieldAlert className="size-4" aria-hidden="true" />
            {t("recallsTitle")}
          </h2>
          {visibleRecalls.map((s) => (
            <Card
              key={s.id}
              className="border-2 border-rose-400 bg-rose-50/90 p-0"
            >
              <Link
                href={`/shipments/${s.id}`}
                className="flex items-center justify-between gap-3 p-4 active:bg-rose-100/70"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-rose-950">
                      {formatSscc(s.sscc)}
                    </span>
                    <ShipmentStatusBadge
                      status={s.status}
                      label={tStatus(s.status)}
                    />
                  </div>
                  <p className="truncate text-xs font-semibold text-rose-900">
                    {s.product.name} ·{" "}
                    <span className="font-mono">{s.lot.lot_number}</span>
                  </p>
                </div>
                <ArrowRight
                  className="size-4 shrink-0 text-rose-700"
                  aria-hidden="true"
                />
              </Link>
            </Card>
          ))}
        </div>
      )}

      {visibleWarnings.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="flex items-center gap-2 text-xs font-extrabold text-amber-800">
            <TrendingUp className="size-4" aria-hidden="true" />
            {t("warningsTitle")}
          </h2>
          {visibleWarnings.map((warning) => (
            <Card
              key={warning.id}
              className={cn(
                "p-0",
                warning.outcome === null && "border-2 border-amber-400",
              )}
            >
              <Link
                href={`/shipments/${warning.shipment_id}`}
                className="block space-y-2.5 p-4 active:bg-slate-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-sm font-extrabold text-slate-900">
                    {formatSscc(warning.sscc)}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {warning.door_open && <DoorOpenTag />}
                    <WarningOutcomeBadge outcome={warning.outcome} />
                  </span>
                </div>
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950">
                  {warning.outcome === null
                    ? format.expectation(warning, now)
                    : format.outcome(warning)}
                </p>
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                  <span className="truncate">
                    {warning.product_name} (
                    <span className="font-mono">{warning.lot_number}</span>)
                  </span>
                  <span className="shrink-0">
                    {formatDateTime(warning.issued_at, locale).display}
                  </span>
                </div>
              </Link>
            </Card>
          ))}
        </div>
      )}

      {isEmpty && (
        <Card className="py-14 text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold text-slate-800">{t("empty")}</p>
        </Card>
      )}

      {visibleIncidents.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-slate-600 uppercase">
            <Bell className="size-4 text-[#2563EB]" aria-hidden="true" />
            {t("incidentsTitle")}
          </h2>

          {visibleIncidents.map((inc) => {
            const isOpen = inc.ended_at === null;
            return (
              <Card key={inc.id} className="p-0">
                <Link
                  href={`/shipments/${inc.shipment_id}`}
                  className="block space-y-2.5 p-4 active:bg-slate-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-sm font-extrabold text-slate-900">
                      {formatSscc(inc.sscc)}
                    </span>
                    <BreachStateBadge
                      open={isOpen}
                      label={
                        isOpen
                          ? tStatus("BREACH_OPEN")
                          : tStatus("BREACH_RESOLVED")
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                    <span className="truncate font-semibold text-slate-700">
                      {inc.product_name} (
                      <span className="font-mono">{inc.lot_number}</span>)
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 font-mono text-xs font-extrabold text-rose-700">
                      <Thermometer className="size-3" aria-hidden="true" />
                      {formatTemperature(
                        inc.extreme_temperature_celsius,
                        locale,
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>
                      {formatDateTime(inc.started_at, locale).display}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#2563EB]">
                      {t("viewShipment")}
                      <ArrowRight className="size-3" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
