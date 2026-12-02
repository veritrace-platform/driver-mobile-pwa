export interface CachedRecord<T> {
  data: T;
  cachedAt: string;
}

const PREFIX = "veritrace_pwa_cache:";

export function writeOfflineCache<T>(key: string, data: T): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const payload: CachedRecord<T> = {
      data,
      cachedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function readOfflineCache<T>(key: string): CachedRecord<T> | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedRecord<T>;
    if (!parsed || typeof parsed.cachedAt !== "string") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearAllOfflineCache(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

