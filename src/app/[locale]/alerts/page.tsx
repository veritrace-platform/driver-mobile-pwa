"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Bell, RefreshCw, ShieldAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import {
  BreachStateBadge,
  ShipmentStatusBadge,
} from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import { isApiError, unwrap } from "@/lib/api/errors";
import { queryKeys } from "@/lib/api/query-client";
import { formatSscc } from "@/lib/gs1/sscc";
import { formatDateTime, formatTemperature } from "@/utils/format";

export default function PwaAlertsPage() {
  const { user, isOnline } = usePwaSession();
  const locale = useLocale();
  const t = useTranslations("alerts");
  const tStatus = useTranslations("status");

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

  const incidents = incidentsQuery.data?.items ?? [];
  const recalls = recallsQuery.data?.items ?? [];
  const problem = isApiError(incidentsQuery.error)
    ? incidentsQuery.error.problem
    : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-900">{t("title")}</h1>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!isOnline || incidentsQuery.isFetching}
          onClick={() => {
            void incidentsQuery.refetch();
            void recallsQuery.refetch();
          }}
        >
          <RefreshCw
            className={`size-4 ${incidentsQuery.isFetching ? "animate-spin" : ""}`}
          />
          {t("refresh")}
        </Button>
      </div>

      <ProblemBanner problem={problem} />

      {recalls.length > 0 && (
        <div className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-red-700">
            <ShieldAlert className="size-4" />
            {t("recallsTitle")}
          </h2>
          {recalls.map((s) => (
            <Card key={s.id} className="border-red-300 bg-red-50">
              <Link href={`/shipments/${s.id}`} className="block space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-red-900">
                    {formatSscc(s.sscc)}
                  </span>
                  <ShipmentStatusBadge
                    status={s.status}
                    label={tStatus(s.status)}
                  />
                </div>
                <p className="text-xs text-red-900">
                  {s.product.name} ({s.lot.lot_number})
                </p>
              </Link>
            </Card>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Bell className="size-4" />
          {t("incidentsTitle")}
        </h2>

        {incidents.length === 0 && recalls.length === 0 ? (
          <Card className="py-12 text-center">
            <AlertTriangle className="mx-auto mb-2 size-8 text-slate-400" />
            <p className="text-sm text-slate-500">{t("empty")}</p>
          </Card>
        ) : (
          incidents.map((inc) => {
            const isOpen = inc.ended_at === null;
            return (
              <Card key={inc.id}>
                <Link
                  href={`/shipments/${inc.shipment_id}`}
                  className="block space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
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
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">
                      {inc.product_name} ({inc.lot_number})
                    </span>
                    <span className="font-mono font-bold text-red-700">
                      {formatTemperature(inc.extreme_temperature_celsius)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {formatDateTime(inc.started_at, locale).display}
                  </p>
                </Link>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

