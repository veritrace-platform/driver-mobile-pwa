import {
  type AccessSession,
  accessSessionSchema,
  clearAccessSession,
  setAccessSession,
} from "./session";

let refreshPromise: Promise<AccessSession | null> | null = null;

async function runWithTabLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request("veritrace-pwa-session-refresh", fn);
  }
  return fn();
}

function resolveRefreshUrl(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}/bff/session/refresh`;
  }
  return "/bff/session/refresh";
}

async function performRefresh(): Promise<AccessSession | null> {
  return runWithTabLock(async () => {
    try {
      const response = await fetch(resolveRefreshUrl(), {
        method: "POST",
        credentials: "same-origin",
      });

      if (!response.ok) {
        clearAccessSession();
        return null;
      }

      const json: unknown = await response.json();
      const parsed = accessSessionSchema.safeParse(json);
      if (!parsed.success) {
        clearAccessSession();
        return null;
      }

      setAccessSession(parsed.data);
      return parsed.data;
    } catch {
      clearAccessSession();
      return null;
    }
  });
}

export function refreshAccessSession(): Promise<AccessSession | null> {
  refreshPromise ??= performRefresh().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

