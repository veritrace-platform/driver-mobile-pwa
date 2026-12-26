import type {
  NotificationBreachConfirmed,
  NotificationRecall,
  NotificationWarningClosed,
  NotificationWarningIssued,
} from "./events";

export type BannerAlert =
  | { kind: "recall"; event: NotificationRecall }
  | { kind: "breach"; event: NotificationBreachConfirmed }
  | { kind: "warning"; event: NotificationWarningIssued }
  /** The warning that was on screen came to nothing. */
  | { kind: "cleared"; event: NotificationWarningIssued };

export type BannerAction =
  | { type: "show"; alert: BannerAlert }
  | { type: "warningClosed"; event: NotificationWarningClosed }
  | { type: "dismiss" };

const URGENCY: Record<BannerAlert["kind"], number> = {
  recall: 3,
  breach: 2,
  warning: 1,
  cleared: 0,
};

/** One banner at a time: a new alert replaces an equally or less urgent one, never a more urgent one. */
export function bannerReducer(
  current: BannerAlert | null,
  action: BannerAction,
): BannerAlert | null {
  switch (action.type) {
    case "show":
      return current && URGENCY[current.kind] > URGENCY[action.alert.kind]
        ? current
        : action.alert;
    case "warningClosed":
      if (
        current?.kind !== "warning" ||
        current.event.warning_id !== action.event.warning_id
      ) {
        return current;
      }
      return action.event.outcome === "CLEARED"
        ? { kind: "cleared", event: current.event }
        : null;
    case "dismiss":
      return null;
  }
}
