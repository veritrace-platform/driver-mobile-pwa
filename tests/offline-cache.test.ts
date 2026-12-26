import { beforeEach, describe, expect, it } from "vitest";
import {
  clearAllOfflineCache,
  readOfflineCache,
  writeOfflineCache,
} from "@/lib/offline/cache";

describe("offline cache", () => {
  beforeEach(() => window.localStorage.clear());

  it("returns what was written, with the time of writing", () => {
    writeOfflineCache("assignments", [{ id: "1" }]);
    const record = readOfflineCache<{ id: string }[]>("assignments");
    expect(record?.data).toEqual([{ id: "1" }]);
    expect(Number.isNaN(Date.parse(record?.cachedAt ?? ""))).toBe(false);
  });

  it("ignores missing and damaged records", () => {
    expect(readOfflineCache("assignments")).toBeNull();
    window.localStorage.setItem("veritrace_pwa_cache:assignments", "{");
    expect(readOfflineCache("assignments")).toBeNull();
  });

  it("clears only its own records", () => {
    window.localStorage.setItem("theme", "dark");
    writeOfflineCache("assignments", []);
    clearAllOfflineCache();
    expect(readOfflineCache("assignments")).toBeNull();
    expect(window.localStorage.getItem("theme")).toBe("dark");
  });
});
