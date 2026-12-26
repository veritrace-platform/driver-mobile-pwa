import { describe, expect, it } from "vitest";
import { type BannerAlert, bannerReducer } from "@/lib/realtime/banner";
import type {
  NotificationBreachConfirmed,
  NotificationRecall,
  NotificationWarningClosed,
  NotificationWarningIssued,
} from "@/lib/realtime/events";

const warning = (id: string): BannerAlert => ({
  kind: "warning",
  event: { warning_id: id } as NotificationWarningIssued,
});
const breach: BannerAlert = {
  kind: "breach",
  event: { incident_id: "i1" } as NotificationBreachConfirmed,
};
const recall: BannerAlert = {
  kind: "recall",
  event: { recall_id: "r1" } as NotificationRecall,
};
const closed = (id: string, outcome: "BREACHED" | "CLEARED" | "INCONCLUSIVE") =>
  ({
    type: "warningClosed",
    event: { warning_id: id, outcome } as NotificationWarningClosed,
  }) as const;

describe("bannerReducer", () => {
  it("lets a more urgent alert take over", () => {
    const shown = [warning("w1"), breach, recall].reduce<BannerAlert | null>(
      (current, alert) => bannerReducer(current, { type: "show", alert }),
      null,
    );
    expect(shown).toBe(recall);
  });

  it("never hides a breach or a recall behind a warning", () => {
    expect(bannerReducer(breach, { type: "show", alert: warning("w1") })).toBe(
      breach,
    );
    expect(bannerReducer(recall, { type: "show", alert: breach })).toBe(recall);
  });

  it("shows the newer of two warnings", () => {
    const newer = warning("w2");
    expect(bannerReducer(warning("w1"), { type: "show", alert: newer })).toBe(
      newer,
    );
  });

  it("turns a cleared warning into the all-clear", () => {
    expect(bannerReducer(warning("w1"), closed("w1", "CLEARED"))?.kind).toBe(
      "cleared",
    );
  });

  it("removes a warning that ended another way", () => {
    expect(bannerReducer(warning("w1"), closed("w1", "BREACHED"))).toBeNull();
    expect(
      bannerReducer(warning("w1"), closed("w1", "INCONCLUSIVE")),
    ).toBeNull();
  });

  it("ignores the outcome of a warning that is not on screen", () => {
    expect(bannerReducer(breach, closed("w1", "CLEARED"))).toBe(breach);
    expect(bannerReducer(null, closed("w1", "CLEARED"))).toBeNull();
  });

  it("closes on dismiss", () => {
    expect(bannerReducer(recall, { type: "dismiss" })).toBeNull();
  });
});
