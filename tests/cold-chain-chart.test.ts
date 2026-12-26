import type { LineSeriesOption } from "echarts";
import { describe, expect, it } from "vitest";
import {
  buildTemperatureOption,
  FORECAST_SERIES_ID,
  type TemperatureChartInput,
  WARNING_SERIES_ID,
} from "@/features/cold-chain/chart-option";
import type { Warning } from "@/features/cold-chain/forecast";

const START = Date.parse("2026-12-01T08:00:00Z");
const at = (seconds: number) => new Date(START + seconds * 1000).toISOString();

const labels: TemperatureChartInput["labels"] = {
  temperature: "Temperature",
  forecast: "Forecast",
  warnings: "Warnings",
  breach: "Breach",
  doorOpen: "Door open",
  predictedExcursion: () => "Expected to exceed 8 °C",
  closedWarning: () => "Cleared",
  formatCelsius: (celsius) => `${celsius} °C`,
  formatTime: String,
};

const warning = (overrides: Partial<Warning>) =>
  ({
    id: "w1",
    bound: "MAX",
    bound_celsius: 8,
    temperature_celsius: 6,
    slope_celsius_per_minute: 0.5,
    issued_at: at(60),
    predicted_excursion_at: at(300),
    outcome: null,
    ...overrides,
  }) as Warning;

const build = (overrides: Partial<TemperatureChartInput> = {}) =>
  buildTemperatureOption({
    readings: [0, 30, 60].map((second) => ({
      recorded_at: at(second),
      temperature_celsius: 5 + second / 60,
      device_id: "D1",
    })),
    minTemp: 2,
    maxTemp: 8,
    incidents: [],
    warnings: [],
    labels,
    ...overrides,
  });

const seriesById = (option: ReturnType<typeof build>, id: string) =>
  (option.series as LineSeriesOption[]).find((series) => series.id === id);

describe("buildTemperatureOption", () => {
  it("extends the time axis to the predicted excursion", () => {
    const option = build({ warnings: [warning({})] });
    const forecast = seriesById(option, FORECAST_SERIES_ID);
    expect(forecast?.data).toEqual([
      [START + 60_000, 6],
      [START + 300_000, 8],
    ]);
    expect((option.xAxis as { max: number }).max).toBeGreaterThan(
      START + 300_000,
    );
  });

  it("shades the time that the door was open", () => {
    const option = build({
      readings: [0, 5, 10].map((second) => ({
        recorded_at: at(second),
        temperature_celsius: 5,
        device_id: "D1",
        door_open: second === 5,
      })),
    });
    const areas = seriesById(option, "temperature-D1")?.markArea?.data;
    expect(areas).toHaveLength(2);
    expect(areas?.[1]).toMatchObject([
      { name: "Door open", xAxis: START + 5_000 },
      { xAxis: START + 10_000 },
    ]);
  });

  it("ends the axis at the last reading and hides the legend without a forecast", () => {
    const option = build();
    expect((option.xAxis as { max: number }).max).toBe(START + 60_000);
    expect(option.series).toHaveLength(1);
    expect(option.legend).toEqual({ show: false });
  });

  it("marks closed warnings of the shown period only", () => {
    const option = build({
      warnings: [
        warning({ id: "shown", outcome: "CLEARED" }),
        warning({
          id: "earlier",
          outcome: "CLEARED",
          issued_at: at(-60),
        }),
      ],
    });
    expect(seriesById(option, WARNING_SERIES_ID)?.data).toHaveLength(1);
    expect(seriesById(option, FORECAST_SERIES_ID)).toBeUndefined();
  });

  it("draws one line per device", () => {
    const option = build({
      readings: ["D1", "D2"].map((device_id) => ({
        recorded_at: at(0),
        temperature_celsius: 5,
        device_id,
      })),
    });
    expect((option.series as LineSeriesOption[]).map((s) => s.name)).toEqual([
      "Temperature (D1)",
      "Temperature (D2)",
    ]);
  });

  it("writes device names into the tooltip as text", () => {
    const option = build();
    const { formatter } = option.tooltip as {
      formatter: (params: unknown) => HTMLElement;
    };
    const tooltip = formatter([
      { seriesName: "<img src=x>", value: [START, 5], color: "#2563eb" },
    ]);
    expect(tooltip.querySelector("img")).toBeNull();
    expect(tooltip.textContent).toContain("<img src=x>");
  });
});
