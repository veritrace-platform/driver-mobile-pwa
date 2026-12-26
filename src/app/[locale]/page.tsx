"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  DoorOpen,
  MapPin,
  Package,
  RefreshCw,
  ShieldAlert,
  Thermometer,
  TrendingUp,
  Truck,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import { ShipmentStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  useColdChainFormat,
  useNow,
  useOpenWarningsQuery,
} from "@/features/cold-chain";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/core";
import { isApiError, unwrap } from "@/lib/api/errors";
import { queryKeys } from "@/lib/api/query-client";
import { formatSscc } from "@/lib/gs1/sscc";
import { readOfflineCache, writeOfflineCache } from "@/lib/offline/cache";
import { cn } from "@/lib/utils";
import {
  formatDateTime,
  formatQuantity,
  formatTemperature,
} from "@/utils/format";

type Shipment = components["schemas"]["Shipment"];
const ASSIGNMENTS_CACHE_KEY = "driver_assignments";

export default function DriverAssignmentsPage() {
  const { user, isOnline } = usePwaSession();
  const locale = useLocale();
  const t = useTranslations("assignments");
  const tStatus = useTranslations("status");

  const format = useColdChainFormat();
  const now = useNow(15_000);

  const [tab, setTab] = useState<"ACTIVE" | "DELIVERED">("ACTIVE");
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

  const openWarningsQuery = useOpenWarningsQuery(Boolean(user && isOnline));
  const openWarnings = openWarningsQuery.data?.items ?? [];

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

  const activeItems = useMemo(() => {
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

  const deliveredItems = useMemo(() => {
    return rawItems
      .filter((s) => s.status === "DELIVERED")
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [rawItems]);

  const displayedItems = tab === "ACTIVE" ? activeItems : deliveredItems;

  const counts = useMemo(() => {
    const inTransit = activeItems.filter(
      (s) => s.status === "IN_TRANSIT",
    ).length;
    const awaiting = activeItems.filter((s) => s.status === "CREATED").length;
    const delivered = deliveredItems.length;
    return { inTransit, awaiting, delivered };
  }, [activeItems, deliveredItems]);

  const problem = isApiError(assignmentsQuery.error)
    ? assignmentsQuery.error.problem
    : null;

  return (
    <section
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
      {/* Page Header */}
      <div className="flex items-center justify-between gap-3">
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
          disabled={!isOnline || assignmentsQuery.isFetching}
          onClick={() => void assignmentsQuery.refetch()}
        >
          <RefreshCw
            className={cn(
              "size-4",
              assignmentsQuery.isFetching && "animate-spin",
            )}
            aria-hidden="true"
          />
          {t("refresh")}
        </Button>
      </div>

      {/* Compact KPI Summary Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs">
          <p className="truncate text-[11px] font-semibold text-slate-500">
            {tStatus("IN_TRANSIT")}
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold text-[#2563EB]">
            {counts.inTransit}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs">
          <p className="truncate text-[11px] font-semibold text-slate-500">
            {tStatus("CREATED")}
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold text-slate-900">
            {counts.awaiting}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/60 p-3 shadow-xs">
          <p className="truncate text-[11px] font-semibold text-emerald-700">
            {tStatus("DELIVERED")}
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold text-emerald-700">
            {counts.delivered}
          </p>
        </div>
      </div>

      {/* Active / Delivered Segmented Tabs (>=44px touch target) */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setTab("ACTIVE")}
          className={cn(
            "min-h-11 rounded-xl px-3 text-xs font-bold transition-colors",
            tab === "ACTIVE"
              ? "bg-[#0F172A] text-white shadow-2xs"
              : "text-slate-600 hover:bg-slate-100",
          )}
        >
          {t("tabActive")} ({activeItems.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("DELIVERED")}
          className={cn(
            "min-h-11 rounded-xl px-3 text-xs font-bold transition-colors",
            tab === "DELIVERED"
              ? "bg-[#0F172A] text-white shadow-2xs"
              : "text-slate-600 hover:bg-slate-100",
          )}
        >
          {t("tabDelivered")} ({deliveredItems.length})
        </button>
      </div>

      {!isOnline && cached && (
        <output className="block rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-950">
          {t("cachedBanner", {
            time: formatDateTime(cached.cachedAt, locale).display,
          })}
        </output>
      )}

      <ProblemBanner problem={problem} />

      {assignmentsQuery.isLoading && isOnline ? (
        <div className="space-y-3">
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      ) : displayedItems.length === 0 ? (
        <Card className="py-14 text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            {tab === "DELIVERED" ? (
              <CheckCircle2 className="size-6" aria-hidden="true" />
            ) : (
              <Truck className="size-6" aria-hidden="true" />
            )}
          </div>
          <p className="text-sm font-extrabold text-slate-900">
            {tab === "DELIVERED" ? t("emptyDeliveredTitle") : t("emptyTitle")}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-xs font-medium text-slate-500">
            {tab === "DELIVERED" ? t("emptyDeliveredDesc") : t("emptyDesc")}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {displayedItems.map((shipment) => {
            const isRecalled = shipment.status === "RECALLED";
            const isDelivered = shipment.status === "DELIVERED";
            const warning = openWarnings.find(
              (item) => item.shipment_id === shipment.id,
            );
            return (
              <Card
                key={shipment.id}
                className={cn(
                  "overflow-hidden p-0 transition-shadow hover:shadow-sm",
                  isRecalled && "border-2 border-rose-500 bg-rose-50/70",
                  isDelivered && "border-emerald-200/90",
                  warning && "border-2 border-amber-400",
                )}
              >
                <Link
                  href={`/shipments/${shipment.id}`}
                  className="block p-4 active:bg-slate-50/80"
                >
                  {/* Top Row: SSCC + Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        GS1 AI (00) SSCC
                      </span>
                      <p className="truncate font-mono text-sm font-extrabold text-slate-900">
                        {formatSscc(shipment.sscc)}
                      </p>
                    </div>
                    <ShipmentStatusBadge
                      status={shipment.status}
                      label={tStatus(shipment.status)}
                    />
                  </div>

                  {warning && (
                    <p className="mt-3 flex items-center gap-2 rounded-xl bg-amber-400 px-3 py-2.5 text-xs font-extrabold text-slate-950">
                      {warning.door_open ? (
                        <DoorOpen
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <TrendingUp
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {format.expectation(warning, now)}
                        {warning.door_open && (
                          <span className="block font-bold">
                            {format.advice(warning)}
                          </span>
                        )}
                      </span>
                    </p>
                  )}

                  {/* Product & Lot Strip */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/90 px-3 py-2 text-xs">
                    <Package
                      className="size-3.5 shrink-0 text-[#2563EB]"
                      aria-hidden="true"
                    />
                    <span className="font-bold text-slate-900">
                      {shipment.product.name}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-500">
                      {t("lotAndQuantity", {
                        lot: shipment.lot.lot_number,
                        quantity: formatQuantity(shipment.quantity, locale),
                      })}
                    </span>
                  </div>

                  {/* Visual Route Timeline */}
                  <div className="mt-3 space-y-2 pl-1">
                    <div className="flex items-center gap-2.5 text-xs">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full border-2 border-[#2563EB] bg-white"
                      />
                      <span className="truncate font-medium text-slate-600">
                        {shipment.origin.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs">
                      <MapPin
                        className="size-3 shrink-0 -ml-0.5 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span className="truncate font-bold text-slate-900">
                        {shipment.destination.name}
                      </span>
                    </div>
                  </div>

                  {/* Footer CTA Strip */}
                  <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-[11px] font-bold text-[#2563EB]">
                      <Thermometer className="size-3.5" aria-hidden="true" />
                      {formatTemperature(
                        shipment.product.min_temp_celsius,
                        locale,
                      )}{" "}
                      –{" "}
                      {formatTemperature(
                        shipment.product.max_temp_celsius,
                        locale,
                      )}
                    </span>

                    {isDelivered ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800">
                        <CheckCircle2
                          className="size-3.5 text-emerald-600"
                          aria-hidden="true"
                        />
                        {t("viewDetailCta")}
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </span>
                    ) : (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold",
                          isRecalled
                            ? "bg-rose-600 text-white"
                            : "bg-[#0F172A] text-white",
                        )}
                      >
                        {isRecalled ? (
                          <>
                            <ShieldAlert
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            {tStatus("RECALLED")}
                          </>
                        ) : shipment.status === "CREATED" ? (
                          <>
                            {t("pickupCta")}
                            <ArrowRight
                              className="size-3.5"
                              aria-hidden="true"
                            />
                          </>
                        ) : (
                          <>
                            {t("checkpointCta")}
                            <ArrowRight
                              className="size-3.5"
                              aria-hidden="true"
                            />
                          </>
                        )}
                      </span>
                    )}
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
