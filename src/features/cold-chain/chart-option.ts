import type {
  EChartsOption,
  LineSeriesOption,
  ScatterSeriesOption,
} from "echarts";
import type { components } from "@/lib/api/telemetry";
import { findOpenWarning, forecastLine, type Warning } from "./forecast";
import { doorOpenPeriods, type TemperaturePoint } from "./readings";

type Incident = components["schemas"]["Incident"];

const COLOR = {
  devices: ["#2563eb", "#0d9488", "#7c3aed"],
  breach: "#be123c",
  forecast: "#d97706",
  bound: "#047857",
  ink: "#0f172a",
  mutedInk: "#475569",
  axis: "#cbd5e1",
  grid: "#f1f5f9",
} as const;

export const WARNING_SERIES_ID = "closed-warnings";
export const FORECAST_SERIES_ID = "forecast";

export interface TemperatureChartLabels {
  /** Series name of the measured temperature; the device is added when several report. */
  temperature: string;
  forecast: string;
  warnings: string;
  breach: string;
  doorOpen: string;
  /** Label of the vertical marker at the predicted excursion. */
  predictedExcursion: (warning: Warning) => string;
  /** Tooltip text of a closed warning. */
  closedWarning: (warning: Warning) => string;
  formatCelsius: (celsius: number) => string;
  formatTime: (epochMs: number, withDate: boolean) => string;
}

export interface TemperatureChartInput {
  readings: TemperaturePoint[];
  minTemp: number;
  maxTemp: number;
  incidents: Incident[];
  warnings: Warning[];
  labels: TemperatureChartLabels;
}

function groupByDevice(readings: TemperaturePoint[]) {
  const devices = new Map<string, [number, number][]>();
  for (const reading of readings) {
    const device = reading.device_id ?? "";
    const points = devices.get(device) ?? [];
    points.push([
      Date.parse(reading.recorded_at),
      Number(reading.temperature_celsius.toFixed(2)),
    ]);
    devices.set(device, points);
  }
  return devices;
}

export function buildTemperatureOption({
  readings,
  minTemp,
  maxTemp,
  incidents,
  warnings,
  labels,
}: TemperatureChartInput): EChartsOption {
  const devices = groupByDevice(readings);
  const times = readings.map((reading) => Date.parse(reading.recorded_at));
  const firstAt = Math.min(...times);
  const lastAt = Math.max(...times);

  const openWarning = findOpenWarning(warnings);
  const forecast = openWarning ? forecastLine(openWarning) : null;
  const axisEnd = forecast
    ? Math.max(
        lastAt,
        forecast[1].at +
          (forecast[1].at - Math.min(firstAt, forecast[0].at)) * 0.03,
      )
    : lastAt;
  const withDate = axisEnd - firstAt > 20 * 60 * 60_000;

  const closedWarnings = warnings.filter(
    (warning) =>
      warning.outcome !== null &&
      Date.parse(warning.issued_at) >= firstAt &&
      Date.parse(warning.issued_at) <= axisEnd,
  );

  const temperatures = [
    ...readings.map((reading) => reading.temperature_celsius),
    ...(forecast ? [forecast[0].celsius] : []),
    minTemp,
    maxTemp,
  ];

  const breachAreas = incidents.map((incident) => [
    {
      name: labels.breach,
      xAxis: Math.max(firstAt, Date.parse(incident.started_at)),
      itemStyle: { color: "rgba(190, 18, 60, 0.12)" },
    },
    { xAxis: incident.ended_at ? Date.parse(incident.ended_at) : lastAt },
  ]);

  const doorAreas = doorOpenPeriods(readings).map((period) => [
    {
      name: labels.doorOpen,
      xAxis: period.from,
      itemStyle: { color: "rgba(100, 116, 139, 0.18)" },
      label: {
        show: true,
        position: "insideBottom",
        fontSize: 10,
        color: COLOR.mutedInk,
      },
    },
    { xAxis: period.to },
  ]);

  const lines: LineSeriesOption[] = [...devices.entries()].map(
    ([device, points], index) => {
      const color = COLOR.devices[index % COLOR.devices.length];
      return {
        id: `temperature-${device}`,
        name:
          devices.size > 1 && device
            ? `${labels.temperature} (${device})`
            : labels.temperature,
        type: "line",
        data: points,
        showSymbol: points.length <= 20,
        symbolSize: 8,
        sampling: "lttb",
        lineStyle: { width: 2 },
        itemStyle: { color },
        areaStyle:
          devices.size === 1
            ? { color, opacity: 0.08, origin: "start" }
            : undefined,
        ...(index === 0 && {
          markArea: {
            silent: true,
            label: { show: false },
            data: [
              [
                {
                  yAxis: minTemp,
                  itemStyle: { color: "rgba(16, 185, 129, 0.1)" },
                },
                { yAxis: maxTemp },
              ],
              ...breachAreas,
              ...doorAreas,
            ] as NonNullable<LineSeriesOption["markArea"]>["data"],
          },
          markLine: {
            silent: true,
            symbol: "none",
            label: {
              fontSize: 10,
              position: "insideStartTop",
              color: COLOR.bound,
              formatter: (params: { value?: unknown }) =>
                labels.formatCelsius(Number(params.value)),
            },
            lineStyle: { type: "dashed", color: COLOR.bound, width: 1.5 },
            data: [{ yAxis: minTemp }, { yAxis: maxTemp }],
          },
        }),
      };
    },
  );

  const forecastSeries: LineSeriesOption[] =
    openWarning && forecast
      ? [
          {
            id: FORECAST_SERIES_ID,
            name: labels.forecast,
            type: "line",
            data: forecast.map((point) => [
              point.at,
              Number(point.celsius.toFixed(2)),
            ]),
            symbol: "circle",
            symbolSize: 8,
            lineStyle: { type: "dashed", width: 2, color: COLOR.forecast },
            itemStyle: {
              color: COLOR.forecast,
              borderColor: "#ffffff",
              borderWidth: 2,
            },
            z: 6,
            markLine: {
              silent: true,
              symbol: "none",
              label: {
                formatter: labels.predictedExcursion(openWarning),
                position: "end",
                align: "right",
                fontSize: 11,
                fontWeight: "bold",
                color: COLOR.ink,
              },
              lineStyle: { type: "dashed", width: 1.5, color: COLOR.forecast },
              data: [{ xAxis: forecast[1].at }],
            },
          },
        ]
      : [];

  const warningSeries: ScatterSeriesOption[] =
    closedWarnings.length > 0
      ? [
          {
            id: WARNING_SERIES_ID,
            name: labels.warnings,
            type: "scatter",
            symbol: "diamond",
            symbolSize: 14,
            data: closedWarnings.map((warning) => ({
              name: labels.closedWarning(warning),
              value: [
                Date.parse(warning.issued_at),
                warning.temperature_celsius,
              ],
            })),
            itemStyle: {
              color: COLOR.forecast,
              borderColor: "#ffffff",
              borderWidth: 2,
            },
            z: 7,
          },
        ]
      : [];

  const series = [...lines, ...forecastSeries, ...warningSeries];

  return {
    animation: false,
    grid: {
      top: forecast ? 26 : 14,
      right: 16,
      bottom: series.length > 1 ? 50 : 24,
      left: 46,
    },
    legend:
      series.length > 1
        ? {
            bottom: 0,
            itemWidth: 18,
            itemHeight: 8,
            selectedMode: false,
            textStyle: { fontSize: 11, color: COLOR.mutedInk },
          }
        : { show: false },
    // The part of a line that is outside the bounds takes the breach color.
    visualMap: lines.map((_, index) => ({
      show: false,
      seriesIndex: index,
      dimension: 1,
      pieces: [
        { lt: minTemp, color: COLOR.breach },
        { gt: maxTemp, color: COLOR.breach },
      ],
      outOfRange: { color: COLOR.devices[index % COLOR.devices.length] },
    })),
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "line", lineStyle: { color: COLOR.axis } },
      formatter: (params) =>
        buildTooltip(Array.isArray(params) ? params : [params], labels),
    },
    xAxis: {
      type: "time",
      min: firstAt,
      max: axisEnd,
      splitNumber: 4,
      axisLabel: {
        fontSize: 10,
        color: COLOR.mutedInk,
        hideOverlap: true,
        formatter: (value: number) => labels.formatTime(value, withDate),
      },
      axisLine: { lineStyle: { color: COLOR.axis } },
      splitLine: { show: false },
    },
    yAxis: {
      type: "value",
      min: Math.floor(Math.min(...temperatures) - 1),
      max: Math.ceil(Math.max(...temperatures) + 1),
      splitNumber: 4,
      axisLabel: {
        fontSize: 10,
        color: COLOR.mutedInk,
        formatter: (value: number) => `${value}°C`,
      },
      splitLine: { lineStyle: { color: COLOR.grid } },
    },
    series,
  };
}

interface TooltipParam {
  seriesId?: string;
  seriesName?: string;
  name?: string;
  color?: unknown;
  value?: unknown;
}

/** Built from text nodes, because device IDs come from the devices. */
function buildTooltip(
  params: TooltipParam[],
  labels: TemperatureChartLabels,
): HTMLElement {
  const root = document.createElement("div");
  root.style.fontSize = "12px";
  const first = params[0]?.value;
  if (Array.isArray(first)) {
    const heading = document.createElement("div");
    heading.style.color = COLOR.mutedInk;
    heading.textContent = labels.formatTime(Number(first[0]), true);
    root.append(heading);
  }
  for (const param of params) {
    if (!Array.isArray(param.value)) {
      continue;
    }
    const row = document.createElement("div");
    const key = document.createElement("span");
    key.style.cssText =
      "display:inline-block;width:12px;height:2px;margin-right:6px;vertical-align:middle";
    key.style.background =
      typeof param.color === "string" ? param.color : COLOR.devices[0];
    const value = document.createElement("strong");
    value.textContent =
      param.seriesId === WARNING_SERIES_ID
        ? (param.name ?? "")
        : labels.formatCelsius(Number(param.value[1]));
    row.append(key, value);
    if (param.seriesId !== WARNING_SERIES_ID) {
      row.append(` ${param.seriesName ?? ""}`);
    }
    root.append(row);
  }
  return root;
}
