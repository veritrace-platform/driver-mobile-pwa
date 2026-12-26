import { describe, expect, it } from "vitest";
import {
  defaultResolution,
  durationParts,
  findOpenWarning,
  forecastLine,
  isLiveJourney,
  minutesToExcursion,
  readingWindow,
  type ThermalExposure,
  type Warning,
} from "@/features/cold-chain/forecast";

const NOW = Date.parse("2026-12-01T08:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

const warning = (overrides: Partial<Warning> = {}) =>
  ({
    id: "w1",
    bound: "MAX",
    bound_celsius: 8,
    temperature_celsius: 6,
    slope_celsius_per_minute: 0.5,
    issued_at: at(0),
    predicted_excursion_at: at(4),
    outcome: null,
    ...overrides,
  }) as Warning;

const exposure = (overrides: Partial<ThermalExposure> = {}) =>
  ({
    monitoring_ended: false,
    first_reading_at: at(-30),
    last_reading_at: at(0),
    ...overrides,
  }) as ThermalExposure;

describe("minutesToExcursion", () => {
  it("rounds up, so the driver never sees less time than is left", () => {
    expect(minutesToExcursion(warning(), NOW)).toBe(4);
    expect(minutesToExcursion(warning(), NOW + 61_000)).toBe(3);
  });

  it("stays at zero once the predicted moment has passed", () => {
    expect(minutesToExcursion(warning(), NOW + 10 * 60_000)).toBe(0);
  });
});

describe("forecastLine", () => {
  it("reaches the bound at the predicted moment along the fitted slope", () => {
    const [start, end] = forecastLine(warning());
    expect(start).toEqual({ at: NOW, celsius: 6 });
    expect(end).toEqual({ at: NOW + 4 * 60_000, celsius: 8 });
  });

  it("falls towards the minimum when the goods are getting too cold", () => {
    const [start, end] = forecastLine(
      warning({
        bound: "MIN",
        bound_celsius: 2,
        slope_celsius_per_minute: -0.5,
      }),
    );
    expect(start.celsius).toBe(4);
    expect(end.celsius).toBe(2);
  });
});

describe("findOpenWarning", () => {
  it("returns the warning without an outcome", () => {
    const open = warning({ id: "open" });
    expect(findOpenWarning([warning({ outcome: "CLEARED" }), open])).toBe(open);
    expect(findOpenWarning([warning({ outcome: "BREACHED" })])).toBeNull();
  });
});

describe("durationParts", () => {
  it.each([
    [45, "seconds", [0, 0, 45]],
    [300, "minutes", [0, 5, 0]],
    [255, "minutesSeconds", [0, 4, 15]],
    [7200, "hours", [2, 0, 0]],
    [43_524, "hoursMinutes", [12, 5, 0]],
    [3599.6, "hours", [1, 0, 0]],
    [-5, "seconds", [0, 0, 0]],
  ] as const)(
    "splits %d s into %s",
    (total, unit, [hours, minutes, seconds]) => {
      expect(durationParts(total)).toEqual({ unit, hours, minutes, seconds });
    },
  );
});

describe("isLiveJourney", () => {
  it("is live while readings are recent and monitoring runs", () => {
    expect(isLiveJourney(exposure(), NOW)).toBe(true);
    expect(isLiveJourney(exposure({ last_reading_at: at(-6) }), NOW)).toBe(
      false,
    );
    expect(isLiveJourney(exposure({ monitoring_ended: true }), NOW)).toBe(
      false,
    );
  });

  it("waits for the first reading of a shipment that has none", () => {
    expect(isLiveJourney(null, NOW)).toBe(true);
    expect(isLiveJourney(exposure({ last_reading_at: null }), NOW)).toBe(true);
  });
});

describe("defaultResolution", () => {
  const finished = (minutes: number) =>
    exposure({
      monitoring_ended: true,
      first_reading_at: at(-minutes),
      last_reading_at: at(0),
    });

  it("opens a live journey on its latest hour", () => {
    expect(
      defaultResolution(exposure({ first_reading_at: at(-600) }), NOW),
    ).toBe("raw");
  });

  it("picks the finest resolution that holds a finished journey", () => {
    expect(defaultResolution(finished(45), NOW)).toBe("raw");
    expect(defaultResolution(finished(5 * 60), NOW)).toBe("1m");
    expect(defaultResolution(finished(50 * 60), NOW)).toBe("15m");
  });
});

describe("readingWindow", () => {
  it("leaves a live journey to the API's default window", () => {
    expect(readingWindow(exposure(), "raw", NOW)).toEqual({});
  });

  it("anchors a finished journey at its last reading", () => {
    const last = at(-3 * 24 * 60);
    expect(
      readingWindow(
        exposure({ monitoring_ended: true, last_reading_at: last }),
        "raw",
        NOW,
      ),
    ).toEqual({
      from: new Date(Date.parse(last) + 1_000 - 60 * 60_000).toISOString(),
      to: new Date(Date.parse(last) + 1_000).toISOString(),
    });
  });

  it("keeps the live track window stable between refreshes and within the 6 hours the API allows", () => {
    const first = readingWindow(exposure(), "track", NOW);
    const later = readingWindow(
      exposure({ last_reading_at: at(5) }),
      "track",
      NOW + 5 * 60_000,
    );
    expect(later).toEqual(first);
    expect(NOW - Date.parse(first.from ?? "")).toBeLessThanOrEqual(
      6 * 60 * 60_000,
    );
  });
});
