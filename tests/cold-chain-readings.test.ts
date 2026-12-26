import { describe, expect, it } from "vitest";
import {
  buildTrack,
  doorOpenPeriods,
  latestDoorState,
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
  door_open: null as boolean | null,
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

describe("door state", () => {
  const door = (second: number, open: boolean | null, device = "D1") => ({
    ...reading(second, 5, device),
    door_open: open,
  });
  const seconds = (points: ReturnType<typeof door>[]) =>
    doorOpenPeriods(points).map(({ from, to }) => [
      (from - START) / 1000,
      (to - START) / 1000,
    ]);

  it("lasts from the first open reading to the one that reports it closed", () => {
    expect(
      seconds([
        door(0, false),
        door(5, true),
        door(10, true),
        door(15, false),
        door(20, true),
      ]),
    ).toEqual([
      [5, 15],
      [20, 20],
    ]);
  });

  it("does not span a silence of the device", () => {
    expect(seconds([door(0, true), door(5, true), door(60, true)])).toEqual([
      [0, 5],
      [60, 60],
    ]);
  });

  it("follows each device on its own", () => {
    expect(
      seconds([door(0, true), door(2, false, "D2"), door(5, true)]),
    ).toEqual([[0, 5]]);
  });

  it("is unknown without a sensor and otherwise what was reported last", () => {
    expect(latestDoorState([door(0, null)])).toBeNull();
    expect(
      latestDoorState([door(0, true), door(5, false), door(6, null, "D2")]),
    ).toBe("closed");
    expect(latestDoorState([door(0, true)])).toBe("open");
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
