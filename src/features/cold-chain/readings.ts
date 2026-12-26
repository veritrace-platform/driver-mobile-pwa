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
    });
  }
  return points.sort(
    (a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at),
  );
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
