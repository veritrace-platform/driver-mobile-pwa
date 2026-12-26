"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import type { components } from "@/lib/api/telemetry";
import { cn } from "@/lib/utils";
import { buildTemperatureOption } from "../chart-option";
import type { Warning } from "../forecast";
import { latestDoorState, type TemperaturePoint } from "../readings";
import { useColdChainFormat } from "../use-cold-chain-format";

const ReactECharts = dynamic(() => import("echarts-for-react"), {
  ssr: false,
  loading: () => (
    <div className="h-52 w-full animate-pulse rounded-xl bg-slate-100" />
  ),
});

type Incident = components["schemas"]["Incident"];

const NO_INCIDENTS: Incident[] = [];
const NO_WARNINGS: Warning[] = [];

export function TemperatureChart({
  readings,
  minTemp,
  maxTemp,
  incidents = NO_INCIDENTS,
  warnings = NO_WARNINGS,
  bucketSeconds,
  height = 240,
}: {
  readings: TemperaturePoint[];
  minTemp: number;
  maxTemp: number;
  incidents?: Incident[];
  warnings?: Warning[];
  /** Length of a bucket when the points are averages; the time out of bounds is then shown instead of a count. */
  bucketSeconds?: number;
  height?: number;
}) {
  const t = useTranslations("coldChain.chart");
  const format = useColdChainFormat();

  const stats = useMemo(() => {
    if (readings.length === 0) return null;
    const values = readings.map((reading) => reading.temperature_celsius);
    return {
      min: Math.min(
        ...readings.map(
          (point) => point.min_celsius ?? point.temperature_celsius,
        ),
      ),
      max: Math.max(
        ...readings.map(
          (point) => point.max_celsius ?? point.temperature_celsius,
        ),
      ),
      avg: values.reduce((sum, value) => sum + value, 0) / values.length,
      outOfRange: values.filter((value) => value < minTemp || value > maxTemp)
        .length,
    };
  }, [readings, minTemp, maxTemp]);

  const option = useMemo(
    () =>
      buildTemperatureOption({
        readings,
        minTemp,
        maxTemp,
        incidents,
        warnings,
        labels: {
          temperature: t("temperature"),
          forecast: t("forecast"),
          warnings: t("warnings"),
          breach: t("breach"),
          doorOpen: t("doorOpen"),
          predictedExcursion: (warning) =>
            t("predictedExcursion", {
              bound: format.celsius(warning.bound_celsius),
              time: format.time(
                Date.parse(warning.predicted_excursion_at),
                false,
              ),
            }),
          closedWarning: (warning) =>
            t("closedWarning", { outcome: format.outcome(warning) }),
          formatCelsius: format.celsius,
          formatTime: format.time,
        },
      }),
    [readings, minTemp, maxTemp, incidents, warnings, t, format],
  );

  if (!stats) {
    return null;
  }

  const door = latestDoorState(readings);

  const figures = [
    { label: t("lowest"), value: format.celsius(stats.min) },
    { label: t("average"), value: format.celsius(stats.avg) },
    { label: t("highest"), value: format.celsius(stats.max) },
    {
      label: t("outOfRange"),
      value: bucketSeconds
        ? format.duration(stats.outOfRange * bucketSeconds)
        : t("readingCount", { count: stats.outOfRange }),
      alarming: stats.outOfRange > 0,
    },
    ...(door
      ? [
          {
            label: t("door"),
            value: t(door === "open" ? "doorIsOpen" : "doorIsClosed"),
            alarming: door === "open",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-3">
      <dl
        className={cn(
          "grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-center sm:divide-x sm:divide-slate-200/80",
          door ? "sm:grid-cols-5" : "sm:grid-cols-4",
        )}
      >
        {figures.map((figure) => (
          <div key={figure.label}>
            <dt className="text-[10px] font-bold text-slate-500">
              {figure.label}
            </dt>
            <dd
              className={cn(
                "mt-0.5 font-mono text-xs font-extrabold",
                figure.alarming ? "text-rose-700" : "text-slate-900",
              )}
            >
              {figure.value}
            </dd>
          </div>
        ))}
      </dl>

      <div
        role="img"
        aria-label={t("ariaLabel", {
          min: format.celsius(stats.min),
          max: format.celsius(stats.max),
          lower: format.celsius(minTemp),
          upper: format.celsius(maxTemp),
        })}
      >
        <ReactECharts
          option={option}
          style={{ height, width: "100%" }}
          notMerge
          lazyUpdate
        />
      </div>
    </div>
  );
}
