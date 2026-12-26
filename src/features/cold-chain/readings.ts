import type { components } from "@/lib/api/telemetry";
import type { NotificationReading } from "@/lib/realtime/events";

type Reading = components["schemas"]["Reading"];
type ReadingBucket = components["schemas"]["ReadingBucket"];

export interface TemperaturePoint {
  recorded_at: string;
  /** The reading, or the average of a bucket. */
  temperature_celsius: number;
  /** Extremes of a bucket. */
  min_celsius?: number;
  max_celsius?: number;
  device_id?: string;
  /** Null or absent without a door sensor, and for averages. */
  door_open?: boolean | null;
}

export interface TrackPoint {
  recorded_at: string;
  temperature_celsius: number;
  latitude: number;
  longitude: number;
}

const MAX_TRACK_POINTS = 400;

/** Stored readings (raw or bucketed) followed by the live ones that the stored series does not hold yet, by time. */
export function mergeReadings(
  stored: ReadonlyArray<Reading | ReadingBucket>,
  live: readonly NotificationReading[],
): TemperaturePoint[] {
  const seen = new Set<string>();
  const points: TemperaturePoint[] = [];
  for (const item of stored) {
    if ("bucket" in item) {
      points.push({
        recorded_at: item.bucket,
        temperature_celsius: item.avg_temperature_celsius,
        min_celsius: item.min_temperature_celsius,
        max_celsius: item.max_temperature_celsius,
      });
      continue;
    }
    seen.add(`${item.device_id}|${Date.parse(item.recorded_at)}`);
    points.push({
      recorded_at: item.recorded_at,
      temperature_celsius: item.temperature_celsius,
      device_id: item.device_id,
      door_open: item.door_open,
    });
  }
  for (const item of live) {
    const key = `${item.device_id}|${Date.parse(item.recorded_at)}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    points.push({
      recorded_at: item.recorded_at,
      temperature_celsius: item.temperature_celsius,
      device_id: item.device_id,
      door_open: item.door_open,
    });
  }
  return points.sort(
    (a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at),
  );
}

export interface DoorPeriod {
  from: number;
  to: number;
}

/** A longer silence of the device ends a period: nothing is known about the door in between. */
const MAX_DOOR_GAP_MS = 15_000;

/** When the door was open: each period runs from the first reading that says so to the one that reports it closed. */
export function doorOpenPeriods(
  points: readonly TemperaturePoint[],
): DoorPeriod[] {
  const periods: DoorPeriod[] = [];
  const open = new Map<string, DoorPeriod>();
  for (const point of points) {
    if (point.door_open === null || point.door_open === undefined) {
      continue;
    }
    const device = point.device_id ?? "";
    const at = Date.parse(point.recorded_at);
    const current = open.get(device);
    if (current && at - current.to <= MAX_DOOR_GAP_MS) {
      current.to = at;
      if (!point.door_open) {
        open.delete(device);
      }
      continue;
    }
    open.delete(device);
    if (point.door_open) {
      const period = { from: at, to: at };
      open.set(device, period);
      periods.push(period);
    }
  }
  return periods;
}

/** What the door sensor reported last, or null when no device has one. */
export function latestDoorState(
  points: readonly TemperaturePoint[],
): "open" | "closed" | null {
  const latest = points.findLast(
    (point) => point.door_open !== null && point.door_open !== undefined,
  );
  return latest ? (latest.door_open ? "open" : "closed") : null;
}

/** Positions of the journey in order of time, thinned to what a map can show; the last position is always kept. */
export function buildTrack(
  stored: ReadonlyArray<Reading | ReadingBucket>,
  live: readonly NotificationReading[],
): TrackPoint[] {
  const points = [
    ...stored.filter((item): item is Reading => "latitude" in item),
    ...live,
  ]
    .map(({ recorded_at, temperature_celsius, latitude, longitude }) => ({
      recorded_at,
      temperature_celsius,
      latitude,
      longitude,
    }))
    .sort((a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at));
  const step = Math.ceil(points.length / MAX_TRACK_POINTS);
  return step <= 1
    ? points
    : points.filter(
        (_, index) => index % step === 0 || index === points.length - 1,
      );
}

/** Runs of consecutive track points outside the bounds: the stretches of the route where the goods were too warm or cold. */
export function outOfBoundsStretches(
  track: readonly TrackPoint[],
  minTemp: number,
  maxTemp: number,
): TrackPoint[][] {
  const stretches: TrackPoint[][] = [];
  let current: TrackPoint[] = [];
  for (const point of track) {
    if (
      point.temperature_celsius < minTemp ||
      point.temperature_celsius > maxTemp
    ) {
      current.push(point);
      continue;
    }
    if (current.length > 0) {
      stretches.push([...current, point]);
      current = [];
    }
  }
  if (current.length > 0) {
    stretches.push(current);
  }
  return stretches;
}
