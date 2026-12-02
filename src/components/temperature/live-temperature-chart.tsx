"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";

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
    const all = [...values, minTemp, maxTemp];
    const yMin = Math.floor(Math.min(...all) - 2);
    const yMax = Math.ceil(Math.max(...all) + 2);

    return {
      grid: { top: 16, right: 12, bottom: 24, left: 38 },
      tooltip: {
        trigger: "axis",
        valueFormatter: (v: number) => `${Number(v).toFixed(1)} °C`,
      },
      xAxis: {
        type: "category",
        data: labels,
        axisLabel: { fontSize: 10, color: "#64748b" },
      },
      yAxis: {
        type: "value",
        min: yMin,
        max: yMax,
        axisLabel: { fontSize: 10, color: "#64748b", formatter: "{value}°" },
      },
      series: [
        {
          type: "line",
          data: values,
          smooth: true,
          showSymbol: false,
          lineStyle: { color: "#2563eb", width: 2.5 },
          markArea: {
            silent: true,
            data: [
              [
                {
                  yAxis: minTemp,
                  itemStyle: { color: "rgba(16, 185, 129, 0.12)" },
                },
                { yAxis: maxTemp },
              ],
            ],
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { type: "dashed", color: "#059669", width: 1 },
            data: [{ yAxis: minTemp }, { yAxis: maxTemp }],
          },
        },
      ],
    };
  }, [readings, minTemp, maxTemp]);

  return (
    <ReactECharts
      option={option}
      style={{ height: 180, width: "100%" }}
      notMerge
      lazyUpdate
    />
  );
}
