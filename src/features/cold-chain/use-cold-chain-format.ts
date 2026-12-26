import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { durationParts, minutesToExcursion, type Warning } from "./forecast";

type TrendingWarning = Pick<
  Warning,
  "bound" | "bound_celsius" | "slope_celsius_per_minute"
>;

/** Localized texts for warnings, durations, and dates, shared by the chart, the cards, and the toasts. */
export function useColdChainFormat() {
  const locale = useLocale();
  const t = useTranslations("coldChain");

  return useMemo(() => {
    const number = (value: number, maximumFractionDigits: number) =>
      new Intl.NumberFormat(locale, { maximumFractionDigits }).format(value);

    const celsius = (value: number, digits = 1) =>
      `${number(value, digits)} °C`;

    const duration = (seconds: number) => {
      const { unit, ...parts } = durationParts(seconds);
      return t(`duration.${unit}`, parts);
    };

    const clock = new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
    });
    const dayAndMonth = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "numeric",
    });
    const time = (epochMs: number, withDate: boolean) =>
      withDate
        ? `${clock.format(epochMs)} ${dayAndMonth.format(epochMs)}`
        : clock.format(epochMs);

    // Shelf-life dates are UTC calendar days: they are shown as they are, not moved to the viewer's time zone.
    const calendarDate = (isoDate: string) =>
      new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: locale === "vi" ? "2-digit" : "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${isoDate}T00:00:00Z`));

    const trend = (warning: TrendingWarning) =>
      t(warning.bound === "MAX" ? "trend.rising" : "trend.falling", {
        slope: number(Math.abs(warning.slope_celsius_per_minute), 2),
      });

    const expectation = (
      warning: TrendingWarning & Pick<Warning, "predicted_excursion_at">,
      now?: number,
    ) => {
      const minutes = minutesToExcursion(warning, now);
      const bound = celsius(warning.bound_celsius);
      return minutes > 0
        ? t("expectation.inMinutes", { bound, minutes })
        : t("expectation.now", { bound });
    };

    /** What to do about an open warning: an open door explains the rise, otherwise the cooling unit is suspect. */
    const advice = (warning: Pick<Warning, "door_open">) =>
      t(warning.door_open ? "advice.door" : "advice.cooling");

    const outcome = (
      warning: Pick<Warning, "outcome" | "lead_time_seconds">,
    ) => {
      if (warning.outcome === null) {
        return t("outcome.OPEN");
      }
      if (
        warning.outcome === "BREACHED" &&
        warning.lead_time_seconds !== null
      ) {
        return t("outcomeWithLead", {
          duration: duration(warning.lead_time_seconds),
        });
      }
      return t(`outcome.${warning.outcome}`);
    };

    return {
      number,
      celsius,
      duration,
      time,
      calendarDate,
      trend,
      expectation,
      advice,
      outcome,
    };
  }, [locale, t]);
}
