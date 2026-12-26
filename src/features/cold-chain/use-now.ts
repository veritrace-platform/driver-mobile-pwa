import { useCallback, useSyncExternalStore } from "react";

/**
 * The current time, rounded up to the interval: keeps countdowns moving without new data. All components tick at the
 * same moment, so two countdowns to the same time never disagree.
 */
export function useNow(intervalMs: number): number {
  const subscribe = useCallback(
    (onTick: () => void) => {
      let timer: ReturnType<typeof setTimeout>;
      const schedule = () => {
        timer = setTimeout(
          () => {
            onTick();
            schedule();
          },
          intervalMs - (Date.now() % intervalMs) + 1,
        );
      };
      schedule();
      return () => clearTimeout(timer);
    },
    [intervalMs],
  );
  const tick = () => Math.ceil(Date.now() / intervalMs) * intervalMs;
  return useSyncExternalStore(subscribe, tick, tick);
}
