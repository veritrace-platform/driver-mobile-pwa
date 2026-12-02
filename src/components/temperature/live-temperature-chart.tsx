"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { formatTemperature } from "@/utils/format";

const ReactECharts = dynamic(() => import("echarts-for-react"), {
  ssr: false,
  loading: () => (
    <div className="h-44 w-full animate-pulse rounded-xl bg-slate-100" />
  ),
});

export interface LiveTemperaturePoint {
  recorded_at: string;
  temperature_celsius: number;
}

export function LiveTemperatureChart({
  readings,
  minTemp,
  maxTemp,
}: {
  readings: LiveTemperaturePoint[];
  minTemp: number;
  maxTemp: number;
}) {
  const stats = useMemo(() => {
    if (readings.length === 0) return null;
    const vals = readings.map((r) => r.temperature_celsius);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const avg = vals.reduce((acc, v) => acc + v, 0) / vals.length;
    const anomalies = vals.filter((v) => v < minTemp || v > maxTemp).length;
    return { min, max, avg, anomalies };
  }, [readings, minTemp, maxTemp]);

  const option = useMemo(() => {
    const labels = readings.map((r) =>
      new Date(r.recorded_at).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
    const values = readings.map((r) =>
      Number(r.temperature_celsius.toFixed(2)),
    );
    const anomalyPoints = values
      .map((val, idx) => (val < minTemp || val > maxTemp ? [idx, val] : null))
      .filter((pt): pt is [number, number] => pt !== null);

    const all = [...values, minTemp, maxTemp];
    const yMin = Math.floor(Math.min(...all) - 2);
    const yMax = Math.ceil(Math.max(...all) + 2);

    return {
      grid: { top: 14, right: 12, bottom: 24, left: 38 },
      tooltip: {
        trigger: "axis",
        valueFormatter: (v: number) => `${Number(v).toFixed(1)} °C`,
      },
      xAxis: {
        type: "category",
        data: labels,
        axisLine: { lineStyle: { color: "#cbd5e1" } },
        axisLabel: { fontSize: 10, color: "#475569" },
      },
      yAxis: {
        type: "value",
        min: yMin,
        max: yMax,
        splitLine: { lineStyle: { color: "#f1f5f9" } },
        axisLabel: { fontSize: 10, color: "#475569", formatter: "{value}°" },
      },
      series: [
        {
          type: "line",
          data: values,
          smooth: true,
          showSymbol: false,
          lineStyle: { color: "#2563eb", width: 2.5 },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(37, 99, 235, 0.16)" },
                { offset: 1, color: "rgba(37, 99, 235, 0.01)" },
              ],
            },
          },
          markArea: {
            silent: true,
            data: [
              [
                {
                  yAxis: minTemp,
                  itemStyle: { color: "rgba(16, 185, 129, 0.1)" },
                },
                { yAxis: maxTemp },
              ],
            ],
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { type: "dashed", color: "#059669", width: 1.2 },
            data: [{ yAxis: minTemp }, { yAxis: maxTemp }],
          },
        },
        {
          type: "scatter",
          data: anomalyPoints,
          symbolSize: 8,
          itemStyle: {
            color: "#dc2626",
            borderColor: "#ffffff",
            borderWidth: 1.5,
          },
          z: 5,
        },
      ],
    };
  }, [readings, minTemp, maxTemp]);

  return (
    <div className="space-y-3">
      {stats && (
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-center">
          <div>
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              MIN
            </p>
            <p className="mt-0.5 font-mono text-xs font-extrabold text-slate-900">
              {formatTemperature(stats.min)}
            </p>
          </div>
          <div className="border-x border-slate-200/80">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              AVG
            </p>
            <p className="mt-0.5 font-mono text-xs font-extrabold text-[#2563EB]">
              {formatTemperature(stats.avg)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              MAX
            </p>
            <p className="mt-0.5 font-mono text-xs font-extrabold text-slate-900">
              {formatTemperature(stats.max)}
            </p>
          </div>
        </div>
      )}

      <ReactECharts
        option={option}
        style={{ height: 184, width: "100%" }}
        notMerge
        lazyUpdate
      />
    </div>
  );
}
