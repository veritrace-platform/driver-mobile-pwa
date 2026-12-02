"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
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
import { LiveTemperatureChart } from "@/components/temperature/live-temperature-chart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/core";
import { isApiError, unwrap } from "@/lib/api/errors";
import { queryKeys } from "@/lib/api/query-client";
import type { components as TelemetryComponents } from "@/lib/api/telemetry";
import { formatGln } from "@/lib/gs1/gln";
import { formatSscc } from "@/lib/gs1/sscc";
import { readOfflineCache, writeOfflineCache } from "@/lib/offline/cache";
import type { NotificationReading } from "@/lib/realtime/events";
import {
  formatDateTime,
  formatQuantity,
  formatTemperature,
} from "@/utils/format";

type Shipment = components["schemas"]["Shipment"];
type Reading = TelemetryComponents["schemas"]["Reading"];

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

  const readingsQuery = useQuery({
    queryKey: queryKeys.telemetry.readings(shipment?.sscc ?? "", {
      resolution: "raw",
    }),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/telemetry/shipments/{sscc}/readings", {
          params: {
            path: { sscc: shipment?.sscc ?? "" },
            query: { resolution: "raw" },
          },
        }),
      ),
    enabled: Boolean(user && shipment?.sscc && isOnline),
  });

  useEffect(() => {
    if (shipment?.status !== "IN_TRANSIT" || !isOnline) {
      return;
    }
    return subscribeTelemetry(shipment.sscc, (reading) => {
      setLiveReadings((prev) => [...prev.slice(-119), reading]);
    });
  }, [isOnline, shipment?.sscc, shipment?.status, subscribeTelemetry]);

  const combinedReadings = useMemo(() => {
    const base = (readingsQuery.data?.items ?? []) as Reading[];
    return [
      ...base.map((r) => ({
        recorded_at: r.recorded_at,
        temperature_celsius: r.temperature_celsius,
      })),
      ...liveReadings.map((r) => ({
        recorded_at: r.recorded_at,
        temperature_celsius: r.temperature_celsius,
      })),
    ].slice(-60);
  }, [liveReadings, readingsQuery.data?.items]);

  const latestTemp =
    combinedReadings.length > 0
      ? combinedReadings[combinedReadings.length - 1]
      : null;

  if (detailQuery.isLoading && isOnline && !shipment) {
    return (
      <div className="space-y-3">
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-52 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (!shipment) {
    return (
      <div className="space-y-4">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600"
        >
          <ArrowLeft className="size-4" />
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
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700"
        >
          <ArrowLeft className="size-4" />
          {t("back")}
        </Link>
        <div className="space-y-3 rounded-2xl border-2 border-red-700 bg-red-700 p-6 text-white shadow-lg">
          <ShieldAlert className="size-10" />
          <h1 className="text-xl font-extrabold">{t("recalledTitle")}</h1>
          <p className="text-sm text-red-50">{t("recalledDesc")}</p>
          <div className="rounded-xl bg-red-900/50 p-3 font-mono text-sm">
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
    <div className="space-y-4">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600"
      >
        <ArrowLeft className="size-4" />
        {t("back")}
      </Link>

      {!isOnline && cached && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
          {t("cachedBanner", {
            time: formatDateTime(cached.cachedAt, locale).display,
          })}
        </div>
      )}

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-500">{t("sscc")}</p>
            <p className="font-mono text-base font-bold text-slate-900">
              {formatSscc(shipment.sscc)}
            </p>
          </div>
          <ShipmentStatusBadge
            status={shipment.status}
            label={tStatus(shipment.status)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 border-t pt-3 text-xs">
          <div>
            <p className="text-slate-500">{t("product")}</p>
            <p className="font-semibold text-slate-900">
              {shipment.product.name}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{t("lot")}</p>
            <p className="font-mono font-semibold text-slate-900">
              {shipment.lot.lot_number}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{t("quantity")}</p>
            <p className="font-mono font-semibold text-slate-900">
              {formatQuantity(shipment.quantity, locale)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{t("tempBounds")}</p>
            <p className="font-mono font-semibold text-blue-700">
              {formatTemperature(minT)} – {formatTemperature(maxT)}
            </p>
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              {t("origin")}
            </p>
            <p className="text-sm font-semibold text-slate-900">
              {shipment.origin.name}
            </p>
            <p className="font-mono text-xs text-slate-500">
              GLN: {formatGln(shipment.origin.gln)}
            </p>
          </div>
          <a
            href={mapsUrl(shipment.origin.latitude, shipment.origin.longitude)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border px-3 text-xs font-semibold text-blue-600"
          >
            <MapPin className="size-3.5" />
            {t("openInMaps")}
            <ExternalLink className="size-3" />
          </a>
        </div>

        <div className="flex items-start justify-between gap-2 border-t pt-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              {t("destination")}
            </p>
            <p className="text-sm font-semibold text-slate-900">
              {shipment.destination.name}
            </p>
            <p className="font-mono text-xs text-slate-500">
              GLN: {formatGln(shipment.destination.gln)}
            </p>
          </div>
          <a
            href={mapsUrl(
              shipment.destination.latitude,
              shipment.destination.longitude,
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border px-3 text-xs font-semibold text-blue-600"
          >
            <MapPin className="size-3.5" />
            {t("openInMaps")}
            <ExternalLink className="size-3" />
          </a>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Thermometer className="size-4 text-blue-600" />
            <span className="text-sm font-bold text-slate-900">
              {t("liveTempTitle")}
            </span>
          </div>
          {latestTemp && (
            <span
              className={`rounded-full px-3 py-1 font-mono text-sm font-bold ${
                isOutOfBounds
                  ? "bg-red-100 text-red-700"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {formatTemperature(latestTemp.temperature_celsius)}
            </span>
          )}
        </div>

        {combinedReadings.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            {t("noReadings")}
          </p>
        ) : (
          <LiveTemperatureChart
            readings={combinedReadings}
            minTemp={minT}
            maxTemp={maxT}
          />
        )}
      </Card>

      {shipment.status === "CREATED" && (
        <div className="space-y-2">
          {!isOnline && (
            <p className="text-center text-xs font-medium text-amber-800">
              {t("offlineDisabled")}
            </p>
          )}
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={!isOnline}
          >
            {isOnline ? (
              <Link
                href={`/shipments/${shipment.id}/pickup`}
                className="flex w-full items-center justify-center gap-2"
              >
                <QrCode className="size-5" />
                {t("startPickup")}
              </Link>
            ) : (
              <span>{t("startPickup")}</span>
            )}
          </Button>
        </div>
      )}

      {shipment.status === "IN_TRANSIT" && (
        <div className="space-y-2">
          {!isOnline && (
            <p className="text-center text-xs font-medium text-amber-800">
              {t("offlineDisabled")}
            </p>
          )}
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={!isOnline}
          >
            {isOnline ? (
              <Link
                href={`/shipments/${shipment.id}/checkpoint`}
                className="flex w-full items-center justify-center gap-2"
              >
                <MapPin className="size-5" />
                {t("recordCheckpoint")}
              </Link>
            ) : (
              <span>{t("recordCheckpoint")}</span>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
