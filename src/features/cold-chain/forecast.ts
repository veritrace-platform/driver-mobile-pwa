import type { components } from "@/lib/api/telemetry";

type Schemas = components["schemas"];
export type Warning = Schemas["Warning"];
export type WarningPage = Schemas["WarningPage"];
export type WarningOutcome = Schemas["WarningOutcome"];
export type WarningPerformance = Schemas["WarningPerformance"];
export type ThermalExposure = Schemas["ThermalExposure"];
export type ShelfLife = Schemas["ShelfLife"];
export type ShelfLifeStatus = Schemas["ShelfLifeStatus"];
export type ShelfLifeAlert = Schemas["ShelfLifeAlert"];

/** Minutes left until the predicted excursion, rounded up; 0 once that moment has passed. */
export function minutesToExcursion(
  warning: Pick<Warning, "predicted_excursion_at">,
  now = Date.now(),
): number {
  return Math.max(
    0,
    Math.ceil((Date.parse(warning.predicted_excursion_at) - now) / 60_000),
  );
}

export interface ForecastPoint {
  at: number;
  celsius: number;
}

/** The fitted trend line: from the moment the warning was issued to the bound it is heading for. */
export function forecastLine(
  warning: Pick<
    Warning,
    | "issued_at"
    | "bound_celsius"
    | "slope_celsius_per_minute"
    | "predicted_excursion_at"
  >,
): [ForecastPoint, ForecastPoint] {
  const issuedAt = Date.parse(warning.issued_at);
  const excursionAt = Date.parse(warning.predicted_excursion_at);
  const minutes = (excursionAt - issuedAt) / 60_000;
  return [
    {
      at: issuedAt,
      celsius:
        warning.bound_celsius - warning.slope_celsius_per_minute * minutes,
    },
    { at: excursionAt, celsius: warning.bound_celsius },
  ];
}

/** At most one warning is open per shipment. */
export function findOpenWarning(warnings: Warning[]): Warning | null {
  return warnings.find((warning) => warning.outcome === null) ?? null;
}

export interface DurationParts {
  unit: "hoursMinutes" | "hours" | "minutesSeconds" | "minutes" | "seconds";
  hours: number;
  minutes: number;
  seconds: number;
}

/** Splits a duration into the two units worth reading, without a trailing zero. */
export function durationParts(totalSeconds: number): DurationParts {
  const total = Math.max(0, Math.round(totalSeconds));
  if (total >= 3600) {
    const minutes = Math.round(total / 60);
    return {
      unit: minutes % 60 === 0 ? "hours" : "hoursMinutes",
      hours: Math.floor(minutes / 60),
      minutes: minutes % 60,
      seconds: 0,
    };
  }
  return {
    unit:
      total < 60 ? "seconds" : total % 60 === 0 ? "minutes" : "minutesSeconds",
    hours: 0,
    minutes: Math.floor(total / 60),
    seconds: total % 60,
  };
}

export interface ReadingWindow {
  from?: string;
  to?: string;
}

const LIVE_THRESHOLD_MS = 5 * 60_000;

const WINDOW_MS = {
  raw: 60 * 60_000,
  "1m": 24 * 60 * 60_000,
  "15m": 7 * 24 * 60 * 60_000,
  track: 6 * 60 * 60_000,
} as const;

/** Whether readings are still arriving, or arrived a moment ago. */
export function isLiveJourney(
  exposure:
    | Pick<ThermalExposure, "monitoring_ended" | "last_reading_at">
    | null
    | undefined,
  now = Date.now(),
): boolean {
  if (!exposure?.last_reading_at) {
    return !exposure?.monitoring_ended;
  }
  return (
    !exposure.monitoring_ended &&
    now - Date.parse(exposure.last_reading_at) <= LIVE_THRESHOLD_MS
  );
}

/** The finest resolution whose window holds the whole journey. A live journey opens on its latest hour. */
export function defaultResolution(
  exposure: ThermalExposure | null | undefined,
  now = Date.now(),
): "raw" | "1m" | "15m" {
  if (
    !exposure?.first_reading_at ||
    !exposure.last_reading_at ||
    isLiveJourney(exposure, now)
  ) {
    return "raw";
  }
  const length =
    Date.parse(exposure.last_reading_at) -
    Date.parse(exposure.first_reading_at);
  if (length <= WINDOW_MS.raw) {
    return "raw";
  }
  return length <= WINDOW_MS["1m"] ? "1m" : "15m";
}

/** Keeps the live track window, and with it the query key, stable for 10 minutes. */
const TRACK_STEP_MS = 10 * 60_000;

/**
 * The window of readings to load. The API counts back from now, which leaves the chart of a finished journey empty, so
 * a journey whose last reading is old is anchored at that reading. A live journey keeps the default window.
 */
export function readingWindow(
  exposure:
    | Pick<ThermalExposure, "monitoring_ended" | "last_reading_at">
    | null
    | undefined,
  scope: keyof typeof WINDOW_MS,
  now = Date.now(),
): ReadingWindow {
  const last = exposure?.last_reading_at
    ? Date.parse(exposure.last_reading_at)
    : null;
  if (last === null || isLiveJourney(exposure, now)) {
    if (scope !== "track") {
      return {};
    }
    const step = Math.floor(now / TRACK_STEP_MS) * TRACK_STEP_MS;
    return {
      from: new Date(step + TRACK_STEP_MS - WINDOW_MS.track).toISOString(),
    };
  }
  const to = last + 1_000;
  return {
    from: new Date(to - WINDOW_MS[scope]).toISOString(),
    to: new Date(to).toISOString(),
  };
}
