"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, RefreshCw, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef } from "react";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import { ShipmentStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/core";
import { isApiError, unwrap } from "@/lib/api/errors";
import { queryKeys } from "@/lib/api/query-client";
import { formatSscc } from "@/lib/gs1/sscc";
import { readOfflineCache, writeOfflineCache } from "@/lib/offline/cache";
import { formatDateTime, formatTemperature } from "@/utils/format";

type Shipment = components["schemas"]["Shipment"];
const ASSIGNMENTS_CACHE_KEY = "driver_assignments";

export default function DriverAssignmentsPage() {
  const { user, isOnline } = usePwaSession();
  const locale = useLocale();
  const t = useTranslations("assignments");
  const tStatus = useTranslations("status");

  const touchStartYRef = useRef<number | null>(null);

  const assignmentsQuery = useQuery({
    queryKey: queryKeys.shipments.list({ assigned_to_me: true, limit: 50 }),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/shipments", {
          params: { query: { assigned_to_me: true, limit: 50 } },
        }),
      ),
    enabled: Boolean(user && user.role === "DRIVER" && isOnline),
  });

  useEffect(() => {
    if (assignmentsQuery.data?.items) {
      writeOfflineCache(ASSIGNMENTS_CACHE_KEY, assignmentsQuery.data.items);
    }
  }, [assignmentsQuery.data]);

  const cached = useMemo(() => {
    if (isOnline) return null;
    return readOfflineCache<Shipment[]>(ASSIGNMENTS_CACHE_KEY);
  }, [isOnline]);

  const rawItems = assignmentsQuery.data?.items ?? cached?.data ?? [];

  const sortedItems = useMemo(() => {
    const active = rawItems.filter(
      (s) =>
        s.status === "CREATED" ||
        s.status === "IN_TRANSIT" ||
        s.status === "RECALLED",
    );
    const rank = (status: string) =>
      status === "RECALLED" ? 0 : status === "IN_TRANSIT" ? 1 : 2;
    return [...active].sort((a, b) => {
      const diff = rank(a.status) - rank(b.status);
      if (diff !== 0) return diff;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [rawItems]);

  const problem = isApiError(assignmentsQuery.error)
    ? assignmentsQuery.error.problem
    : null;

  return (
    <div
      className="space-y-4"
      onTouchStart={(e) => {
        if (window.scrollY === 0 && e.touches[0]) {
          touchStartYRef.current = e.touches[0].clientY;
        }
      }}
      onTouchEnd={(e) => {
        const startY = touchStartYRef.current;
        const endY = e.changedTouches[0]?.clientY;
        touchStartYRef.current = null;
        if (
          startY !== null &&
          endY !== undefined &&
          endY - startY > 80 &&
          isOnline
        ) {
          void assignmentsQuery.refetch();
        }
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          {t("title")}
        </h1>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!isOnline || assignmentsQuery.isFetching}
          onClick={() => void assignmentsQuery.refetch()}
        >
          <RefreshCw
            className={`size-4 ${assignmentsQuery.isFetching ? "animate-spin" : ""}`}
          />
          {t("refresh")}
        </Button>
      </div>

      {!isOnline && cached && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
          {t("cachedBanner", {
            time: formatDateTime(cached.cachedAt, locale).display,
          })}
        </div>
      )}

      <ProblemBanner problem={problem} />

      {assignmentsQuery.isLoading && isOnline ? (
        <div className="space-y-3">
          <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      ) : sortedItems.length === 0 ? (
        <Card className="py-12 text-center">
          <Truck className="mx-auto mb-3 size-8 text-slate-400" />
          <p className="text-sm font-semibold text-slate-900">
            {t("emptyTitle")}
          </p>
          <p className="mt-1 text-xs text-slate-500">{t("emptyDesc")}</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {sortedItems.map((shipment) => (
            <Card
              key={shipment.id}
              className={
                shipment.status === "RECALLED"
                  ? "border-red-400 bg-red-50"
                  : undefined
              }
            >
              <Link
                href={`/shipments/${shipment.id}`}
                className="block space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {formatSscc(shipment.sscc)}
                    </p>
                    <p className="text-xs font-medium text-slate-700">
                      {shipment.product.name} ({shipment.lot.lot_number})
                    </p>
                  </div>
                  <ShipmentStatusBadge
                    status={shipment.status}
                    label={tStatus(shipment.status)}
                  />
                </div>

                <div className="text-xs text-slate-600">
                  {shipment.origin.name} → {shipment.destination.name}
                </div>

                <div className="flex items-center justify-between border-t pt-2.5 text-xs">
                  <span className="font-mono text-slate-600">
                    {formatTemperature(shipment.product.min_temp_celsius)} –{" "}
                    {formatTemperature(shipment.product.max_temp_celsius)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-blue-600">
                    {shipment.status === "CREATED"
                      ? t("pickupCta")
                      : shipment.status === "IN_TRANSIT"
                        ? t("checkpointCta")
                        : tStatus(shipment.status)}
                    <ArrowRight className="size-3.5" />
                  </span>
                </div>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

