"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  MapPin,
  QrCode,
  ShieldAlert,
  Thermometer,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { use, useEffect, useMemo, useState } from "react";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import { ShipmentStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  mergeReadings,
  readingWindow,
  ShelfLifeCard,
  ShipmentWarnings,
  TemperatureChart,
  useShipmentWarningsQuery,
  useThermalExposureQuery,
} from "@/features/cold-chain";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/core";
import { isApiError, unwrap } from "@/lib/api/errors";
import { queryKeys } from "@/lib/api/query-client";
import { formatGln } from "@/lib/gs1/gln";
import { formatSscc } from "@/lib/gs1/sscc";
import { readOfflineCache, writeOfflineCache } from "@/lib/offline/cache";
import type { NotificationReading } from "@/lib/realtime/events";
import { cn } from "@/lib/utils";
import {
  formatDateTime,
  formatQuantity,
  formatTemperature,
} from "@/utils/format";

type Shipment = components["schemas"]["Shipment"];

/** An hour of readings of one device at the usual 5 s interval. */
const MAX_LIVE_READINGS = 720;

export default function ShipmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user, isOnline, subscribeTelemetry } = usePwaSession();
  const locale = useLocale();
  const t = useTranslations("shipment");
  const tStatus = useTranslations("status");

  const [liveReadings, setLiveReadings] = useState<NotificationReading[]>([]);

  const detailQuery = useQuery({
    queryKey: queryKeys.shipments.detail(id),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/shipments/{shipment_id}", {
          params: { path: { shipment_id: id } },
        }),
      ),
    enabled: Boolean(user && id && isOnline),
  });

  useEffect(() => {
    if (detailQuery.data) {
      writeOfflineCache(`shipment_${id}`, detailQuery.data);
    }
  }, [detailQuery.data, id]);

  const cached = useMemo(() => {
    if (isOnline) return null;
    return readOfflineCache<Shipment>(`shipment_${id}`);
  }, [id, isOnline]);

  const shipment = detailQuery.data ?? cached?.data;

  const canMonitor = Boolean(user && isOnline);
  const exposureQuery = useThermalExposureQuery(shipment?.sscc, canMonitor);
  const warningsQuery = useShipmentWarningsQuery(shipment?.sscc, canMonitor);
  const incidentsQuery = useQuery({
    queryKey: queryKeys.telemetry.shipmentIncidents(shipment?.sscc ?? ""),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/telemetry/shipments/{sscc}/incidents", {
          params: {
            path: { sscc: shipment?.sscc ?? "" },
            query: { limit: 50 },
          },
        }),
      ),
    enabled: Boolean(shipment?.sscc) && canMonitor,
  });

  const window = readingWindow(exposureQuery.data, "raw");
  const readingsQuery = useQuery({
    queryKey: queryKeys.telemetry.readings(shipment?.sscc ?? "", {
      resolution: "raw",
      ...window,
    }),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/telemetry/shipments/{sscc}/readings", {
          params: {
            path: { sscc: shipment?.sscc ?? "" },
            query: { resolution: "raw", ...window },
          },
        }),
      ),
    enabled: Boolean(shipment?.sscc) && canMonitor && !exposureQuery.isPending,
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    if (shipment?.status !== "IN_TRANSIT" || !isOnline) {
      return;
    }
    return subscribeTelemetry(shipment.sscc, (reading) => {
      setLiveReadings((prev) => [
        ...prev.slice(1 - MAX_LIVE_READINGS),
        reading,
      ]);
    });
  }, [isOnline, shipment?.sscc, shipment?.status, subscribeTelemetry]);

  const readings = useMemo(
    () => mergeReadings(readingsQuery.data?.items ?? [], liveReadings),
    [liveReadings, readingsQuery.data?.items],
  );

  const latestTemp = readings.at(-1) ?? null;

  const backHref = user?.role === "DRIVER" ? "/" : "/receive";

  if (detailQuery.isLoading && isOnline && !shipment) {
    return (
      <div className="space-y-3">
        <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-52 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  if (!shipment) {
    return (
      <div className="space-y-4">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-bold text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("back")}
        </Link>
        <ProblemBanner
          problem={
            isApiError(detailQuery.error) ? detailQuery.error.problem : null
          }
        />
      </div>
    );
  }

  if (shipment.status === "RECALLED") {
    return (
      <div className="space-y-4">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-bold text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("back")}
        </Link>
        <div
          role="alert"
          className="space-y-3.5 rounded-2xl border-2 border-rose-800 bg-rose-700 p-6 text-white shadow-md"
        >
          <div className="flex size-12 items-center justify-center rounded-2xl bg-white/15">
            <ShieldAlert className="size-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight">
            {t("recalledTitle")}
          </h1>
          <p className="text-sm leading-relaxed font-medium text-rose-50">
            {t("recalledDesc")}
          </p>
          <div className="rounded-xl border border-white/15 bg-rose-950/50 p-3.5 font-mono text-xs font-bold">
            {formatSscc(shipment.sscc)} · {shipment.lot.lot_number}
          </div>
        </div>
      </div>
    );
  }

  const minT = shipment.product.min_temp_celsius;
  const maxT = shipment.product.max_temp_celsius;
  const isOutOfBounds =
    latestTemp !== null &&
    (latestTemp.temperature_celsius < minT ||
      latestTemp.temperature_celsius > maxT);

  const mapsUrl = (lat: number, lng: number) =>
    `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  return (
    <section className="space-y-4">
      <Link
        href={backHref}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-1 text-sm font-bold text-slate-700 hover:text-slate-950"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>

      {!isOnline && cached && (
        <output className="block rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-950">
          {t("cachedBanner", {
            time: formatDateTime(cached.cachedAt, locale).display,
          })}
        </output>
      )}

      {/* Dark GS1 SSCC-18 Hero Identity Card */}
      <div className="rounded-2xl bg-[#0F172A] p-4 text-white shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-bold tracking-widest text-blue-400 uppercase">
              GS1 AI (00) {t("sscc")}
            </span>
            <p className="mt-0.5 truncate font-mono text-base font-extrabold text-white">
              {formatSscc(shipment.sscc)}
            </p>
          </div>
          <ShipmentStatusBadge
            status={shipment.status}
            label={tStatus(shipment.status)}
          />
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-white/5 p-3 text-xs">
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              {t("product")}
            </p>
            <p className="mt-0.5 truncate font-bold text-white">
              {shipment.product.name}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              {t("lot")}
            </p>
            <p className="mt-0.5 truncate font-mono font-bold text-white">
              {shipment.lot.lot_number}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              {t("quantity")}
            </p>
            <p className="mt-0.5 font-mono font-bold text-slate-200">
              {formatQuantity(shipment.quantity, locale)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              {t("tempBounds")}
            </p>
            <p className="mt-0.5 font-mono font-extrabold text-blue-300">
              {formatTemperature(minT, locale)} –{" "}
              {formatTemperature(maxT, locale)}
            </p>
          </div>
        </div>
      </div>

      {/* Route & GLN Timeline Card */}
      <Card className="space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-1.5 size-3 shrink-0 rounded-full border-2 border-[#2563EB] bg-blue-50"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                {t("origin")}
              </p>
              <p className="truncate text-sm font-extrabold text-slate-900">
                {shipment.origin.name}
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500">
                GLN: {formatGln(shipment.origin.gln)}
              </p>
            </div>
          </div>
          <a
            href={mapsUrl(shipment.origin.latitude, shipment.origin.longitude)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#2563EB] hover:bg-blue-50"
          >
            <MapPin className="size-3.5" aria-hidden="true" />
            {t("openInMaps")}
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>

        <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-3.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <MapPin
              className="mt-1 size-4 shrink-0 -ml-0.5 text-emerald-600"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                {t("destination")}
              </p>
              <p className="truncate text-sm font-extrabold text-slate-900">
                {shipment.destination.name}
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500">
                GLN: {formatGln(shipment.destination.gln)}
              </p>
            </div>
          </div>
          <a
            href={mapsUrl(
              shipment.destination.latitude,
              shipment.destination.longitude,
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#2563EB] hover:bg-blue-50"
          >
            <MapPin className="size-3.5" aria-hidden="true" />
            {t("openInMaps")}
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      </Card>

      {/* Live Cold-Chain Telemetry Card */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-[#2563EB]">
              <Thermometer className="size-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-extrabold text-slate-900">
              {t("liveTempTitle")}
            </span>
          </div>
          {latestTemp && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 font-mono text-sm font-extrabold",
                isOutOfBounds
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800",
              )}
            >
              {isOutOfBounds ? (
                <AlertTriangle className="size-3.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
              )}
              {formatTemperature(latestTemp.temperature_celsius, locale)}
            </span>
          )}
        </div>

        {readings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-8 text-center text-xs font-semibold text-slate-500">
            {t("noReadings")}
          </div>
        ) : (
          <TemperatureChart
            readings={readings}
            minTemp={minT}
            maxTemp={maxT}
            incidents={incidentsQuery.data?.items}
            warnings={warningsQuery.data?.items}
            height={220}
          />
        )}
        <ShipmentWarnings warnings={warningsQuery.data?.items ?? []} />
      </Card>

      <ShelfLifeCard exposure={exposureQuery.data} />

      {/* Primary Action CTA */}
      {shipment.status === "CREATED" && (
        <div className="space-y-2 pt-1">
          {!isOnline && (
            <p className="text-center text-xs font-bold text-amber-800">
              {t("offlineDisabled")}
            </p>
          )}
          {isOnline ? (
            <Link
              href={`/shipments/${shipment.id}/pickup`}
              prefetch={false}
              className="inline-flex h-13 min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 text-base font-bold text-white shadow-xs transition-colors hover:bg-blue-700 active:bg-blue-800"
            >
              <QrCode className="size-5" aria-hidden="true" />
              {t("startPickup")}
            </Link>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full"
              disabled
            >
              <QrCode className="size-5" aria-hidden="true" />
              {t("startPickup")}
            </Button>
          )}
        </div>
      )}

      {shipment.status === "IN_TRANSIT" && (
        <div className="space-y-2 pt-1">
          {!isOnline && (
            <p className="text-center text-xs font-bold text-amber-800">
              {t("offlineDisabled")}
            </p>
          )}
          {isOnline ? (
            <Link
              href={`/shipments/${shipment.id}/checkpoint`}
              prefetch={false}
              className="inline-flex h-13 min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 text-base font-bold text-white shadow-xs transition-colors hover:bg-blue-700 active:bg-blue-800"
            >
              <MapPin className="size-5" aria-hidden="true" />
              {t("recordCheckpoint")}
            </Link>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full"
              disabled
            >
              <MapPin className="size-5" aria-hidden="true" />
              {t("recordCheckpoint")}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
