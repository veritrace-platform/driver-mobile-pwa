export interface GeoPositionResult {
  latitude: number;
  longitude: number;
  accuracy_meters: number;
}

export type GeolocationFailureReason =
  | "UNSUPPORTED"
  | "PERMISSION_DENIED"
  | "POSITION_UNAVAILABLE"
  | "TIMEOUT";

export class GeolocationError extends Error {
  constructor(
    public readonly reason: GeolocationFailureReason,
    message: string,
  ) {
    super(message);
    this.name = "GeolocationError";
  }
}

export interface GeolocationOutcome {
  position: GeoPositionResult;
  timedOutWithLowAccuracy: boolean;
}

/**
 * Acquires high-accuracy position per ADR-0022 and driver-mobile-pwa.md §2.1:
 * enableHighAccuracy: true, timeout: 10s, maximumAge: 0.
 */
export function acquireHighAccuracyPosition(
  onUpdate?: (pos: GeoPositionResult) => void,
): Promise<GeolocationOutcome> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new GeolocationError("UNSUPPORTED", "Geolocation is unsupported"));
      return;
    }

    let bestPos: GeoPositionResult | null = null;
    let settled = false;

    const cleanup = (
      watchId: number,
      timerId: ReturnType<typeof setTimeout>,
    ) => {
      navigator.geolocation.clearWatch(watchId);
      clearTimeout(timerId);
    };

    const timerId = setTimeout(() => {
      if (settled) return;
      settled = true;
      navigator.geolocation.clearWatch(watchId);
      if (bestPos) {
        resolve({
          position: bestPos,
          timedOutWithLowAccuracy: bestPos.accuracy_meters > 100,
        });
      } else {
        reject(
          new GeolocationError("TIMEOUT", "Location acquisition timed out"),
        );
      }
    }, 10_000);

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const current: GeoPositionResult = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy_meters: Number(pos.coords.accuracy.toFixed(1)),
        };

        if (!bestPos || current.accuracy_meters < bestPos.accuracy_meters) {
          bestPos = current;
        }
        onUpdate?.(current);

        if (!settled && current.accuracy_meters <= 100) {
          settled = true;
          cleanup(watchId, timerId);
          resolve({ position: current, timedOutWithLowAccuracy: false });
        }
      },
      (err) => {
        if (settled) return;
        if (err.code === err.PERMISSION_DENIED) {
          settled = true;
          cleanup(watchId, timerId);
          reject(new GeolocationError("PERMISSION_DENIED", err.message));
        } else if (err.code === err.POSITION_UNAVAILABLE && !bestPos) {
          settled = true;
          cleanup(watchId, timerId);
          reject(new GeolocationError("POSITION_UNAVAILABLE", err.message));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: 0,
      },
    );
  });
}

export type PermissionCheckState =
  | "granted"
  | "denied"
  | "prompt"
  | "unsupported";

export async function queryDevicePermission(
  name: "camera" | "geolocation",
): Promise<PermissionCheckState> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return "unsupported";
  }
  try {
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    return status.state;
  } catch {
    return "unsupported";
  }
}
