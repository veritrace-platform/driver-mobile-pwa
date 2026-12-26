import { describe, expect, it } from "vitest";
import {
  buildTrack,
  mergeReadings,
  outOfBoundsStretches,
  type TrackPoint,
} from "@/features/cold-chain/readings";

const START = Date.parse("2026-12-01T08:00:00Z");
const reading = (second: number, celsius = 5, device = "D1") => ({
  device_id: device,
  sscc: "089300010000000018",
  recorded_at: new Date(START + second * 1000).toISOString(),
  temperature_celsius: celsius,
  humidity_percent: 60,
  latitude: 10.7 + second / 100_000,
  longitude: 106.7,
});

describe("mergeReadings", () => {
  it("adds live readings once, in order of time", () => {
    const merged = mergeReadings(
      [reading(0), reading(5)],
      [reading(10, 5.5), reading(5)],
    );
    expect(merged.map((point) => point.recorded_at)).toEqual(
      [0, 5, 10].map((second) => reading(second).recorded_at),
    );
  });

  it("keeps readings that two devices took at the same moment", () => {
    expect(
      mergeReadings([reading(0, 5, "D1")], [reading(0, 6, "D2")]),
    ).toHaveLength(2);
  });

  it("shows the average of a bucket and keeps its extremes", () => {
    const [point] = mergeReadings(
      [
        {
          bucket: "2026-12-01T08:00:00Z",
          avg_temperature_celsius: 5.2,
          min_temperature_celsius: 4.9,
          max_temperature_celsius: 8.4,
          avg_humidity_percent: null,
          reading_count: 12,
        } as never,
      ],
      [],
    );
    expect(point).toEqual({
      recorded_at: "2026-12-01T08:00:00Z",
      temperature_celsius: 5.2,
      min_celsius: 4.9,
      max_celsius: 8.4,
    });
  });
});

describe("buildTrack", () => {
  it("thins a long journey but keeps the last position", () => {
    const stored = Array.from({ length: 3001 }, (_, index) =>
      reading(index * 5),
    );
    const track = buildTrack(stored, []);
    expect(track.length).toBeLessThanOrEqual(401);
    expect(track.at(-1)?.recorded_at).toBe(stored[3000].recorded_at);
  });
});

describe("outOfBoundsStretches", () => {
  const track = (temperatures: number[]): TrackPoint[] =>
    temperatures.map((celsius, index) => reading(index * 5, celsius));

  it("closes a stretch with the first point back within the bounds", () => {
    const stretches = outOfBoundsStretches(track([5, 9, 10, 7, 5]), 2, 8);
    expect(
      stretches.map((points) => points.map((p) => p.temperature_celsius)),
    ).toEqual([[9, 10, 7]]);
  });

  it("separates stretches and keeps one that is still open", () => {
    const stretches = outOfBoundsStretches(track([1, 5, 5, 9]), 2, 8);
    expect(stretches).toHaveLength(2);
    expect(stretches[1]).toHaveLength(1);
  });

  it("treats the bounds themselves as allowed", () => {
    expect(outOfBoundsStretches(track([2, 8]), 2, 8)).toEqual([]);
  });
});
