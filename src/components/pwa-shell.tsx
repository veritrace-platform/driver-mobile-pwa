"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  PackageCheck,
  Settings,
  ShieldAlert,
  ThermometerSnowflake,
  Truck,
  WifiOff,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { queryKeys } from "@/lib/api/query-client";
import { refreshAccessSession } from "@/lib/auth/refresh";
import {
  type AccessSession,
  clearAccessSession,
  getAccessSession,
  type SessionUser,
  subscribeAccessSession,
} from "@/lib/auth/session";
import { triggerAlertFeedback } from "@/lib/device/alert-feedback";
import { formatSscc } from "@/lib/gs1/sscc";
import { useOnlineStatus } from "@/lib/offline/connectivity";
import type {
  NotificationBreachConfirmed,
  NotificationRecall,
} from "@/lib/realtime/events";
import type { ReadingSubscriber } from "@/lib/realtime/subscriptions";
import { RealtimeClient, type RealtimeStatus } from "@/lib/realtime/websocket";
import { cn } from "@/lib/utils";

interface PwaSessionContextValue {
  session: AccessSession | null;
  user: SessionUser | null;
  isHydrating: boolean;
  isOnline: boolean;
  realtimeStatus: RealtimeStatus;
  subscribeTelemetry: (sscc: string, cb: ReadingSubscriber) => () => void;
  logout: () => Promise<void>;
}

const PwaSessionContext = createContext<PwaSessionContextValue | null>(null);

export function usePwaSession(): PwaSessionContextValue {
  const ctx = useContext(PwaSessionContext);
  if (!ctx) {
    throw new Error("usePwaSession must be used inside PwaShell");
  }
  return ctx;
}

export function PwaShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isOnline = useOnlineStatus();
  const t = useTranslations("shell");

  const session = useSyncExternalStore(
    subscribeAccessSession,
    getAccessSession,
    () => null,
  );
  const user = session?.user ?? null;

  const [isHydrating, setIsHydrating] = useState(true);
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>("disconnected");
  const [bannerAlert, setBannerAlert] = useState<
    | { kind: "breach"; event: NotificationBreachConfirmed }
    | { kind: "recall"; event: NotificationRecall }
    | null
  >(null);
  const realtimeRef = useRef<RealtimeClient | null>(null);

  const isLoginRoute = pathname === "/login";

  useEffect(() => {
    let active = true;
    async function restore() {
      if (!getAccessSession()) {
        await refreshAccessSession();
      }
      if (active) {
        setIsHydrating(false);
      }
    }
    void restore();

    function handleVisibilityChange() {
      if (document.visibilityState === "visible" && getAccessSession()) {
        void refreshAccessSession();
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;

  useEffect(() => {
    if (isHydrating) {
      return;
    }

    if (!userRole && !isLoginRoute) {
      router.replace("/login");
      return;
    }

    if (userRole) {
      if (isLoginRoute) {
        if (userRole === "DRIVER") {
          router.replace("/");
        } else if (userRole === "WAREHOUSE_MANAGER" || userRole === "ADMIN") {
          router.replace("/receive");
        }
      } else if (userRole === "DRIVER" && pathname === "/receive") {
        router.replace("/");
      } else if (
        (userRole === "WAREHOUSE_MANAGER" || userRole === "ADMIN") &&
        pathname === "/"
      ) {
        router.replace("/receive");
      }
    }
  }, [isHydrating, isLoginRoute, pathname, router, userRole]);

  useEffect(() => {
    if (!userId || !isOnline) {
      realtimeRef.current?.disconnect();
      realtimeRef.current = null;
      return;
    }

    const client = new RealtimeClient(queryClient, {
      onStatusChange: setRealtimeStatus,
      onBreachConfirmed: (event) => {
        triggerAlertFeedback(false);
        setBannerAlert({ kind: "breach", event });
      },
      onShipmentRecalled: (event) => {
        triggerAlertFeedback(true);
        setBannerAlert({ kind: "recall", event });
      },
    });
    realtimeRef.current = client;
    client.connect();

    return () => {
      client.disconnect();
      realtimeRef.current = null;
    };
  }, [isOnline, queryClient, userId]);

  const incidentsSummaryQuery = useQuery({
    queryKey: queryKeys.telemetry.incidentsSummary(),
    queryFn: async () =>
      unwrap(await apiClient.GET("/api/v1/telemetry/incidents/summary")),
    enabled: Boolean(user && isOnline),
    staleTime: 30_000,
  });

  const subscribeTelemetry = useCallback(
    (sscc: string, cb: ReadingSubscriber) => {
      if (!realtimeRef.current) {
        return () => undefined;
      }
      return realtimeRef.current.subscribeTelemetry(sscc, cb);
    },
    [],
  );

  const logout = useCallback(async () => {
    realtimeRef.current?.disconnect();
    await fetch("/bff/session/logout", {
      method: "POST",
      credentials: "same-origin",
    }).catch(() => null);
    clearAccessSession();
    queryClient.clear();
    router.replace("/login");
  }, [queryClient, router]);

  const ctxValue = useMemo<PwaSessionContextValue>(
    () => ({
      session,
      user,
      isHydrating,
      isOnline,
      realtimeStatus,
      subscribeTelemetry,
      logout,
    }),
    [
      isHydrating,
      isOnline,
      logout,
      realtimeStatus,
      session,
      subscribeTelemetry,
      user,
    ],
  );

  if (isLoginRoute) {
    return (
      <PwaSessionContext.Provider value={ctxValue}>
        {children}
      </PwaSessionContext.Provider>
    );
  }

  if (isHydrating || !user) {
    return (
      <PwaSessionContext.Provider value={ctxValue}>
        <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-6 text-sm font-semibold text-slate-600">
          <div className="flex size-12 animate-pulse items-center justify-center rounded-2xl bg-[#0F172A] text-white shadow-sm">
            <ThermometerSnowflake className="size-6" aria-hidden="true" />
          </div>
          <span>{t("loading")}</span>
        </div>
      </PwaSessionContext.Provider>
    );
  }

  // Non-PWA role (e.g. INSPECTOR)
  if (user.role === "INSPECTOR") {
    const dashboardUrl =
      process.env.NEXT_PUBLIC_DASHBOARD_URL || "http://localhost:8001";
    return (
      <PwaSessionContext.Provider value={ctxValue}>
        <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 bg-[#F8FAFC] p-6 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600">
            <ShieldAlert className="size-7" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-900">
            {t("unsupportedRoleTitle")}
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            {t("unsupportedRoleDesc")}
          </p>
          <a
            href={dashboardUrl}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#0F172A] px-5 text-sm font-bold text-white shadow-xs hover:bg-[#1E293B]"
          >
            {t("openDashboard")}
          </a>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex min-h-11 items-center px-4 text-xs font-bold text-slate-600 underline"
          >
            {t("logout")}
          </button>
        </div>
      </PwaSessionContext.Provider>
    );
  }

  const openAlerts = incidentsSummaryQuery.data?.open_count ?? 0;
  const homeHref = user.role === "DRIVER" ? "/" : "/receive";
  const isHomeActive =
    pathname === "/" ||
    pathname === "/receive" ||
    pathname.startsWith("/shipments");
  const isAlertsActive = pathname.startsWith("/alerts");
  const isSettingsActive = pathname.startsWith("/settings");

  return (
    <PwaSessionContext.Provider value={ctxValue}>
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-[#F8FAFC] pb-[calc(5.25rem+env(safe-area-inset-bottom))]">
        {/* Safe-Area Sticky Control Tower Header */}
        <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0F172A] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-xs"
              >
                <ThermometerSnowflake className="size-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-blue-300">
                    {user.tenant.code}
                  </span>
                  <p className="truncate text-xs font-bold text-white">
                    {user.tenant.legal_name}
                  </p>
                </div>
                <p className="truncate text-xs font-medium text-slate-300">
                  {user.full_name}
                </p>
              </div>
            </div>

            <output
              aria-live="polite"
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold",
                realtimeStatus === "connected"
                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-700 bg-slate-800 text-slate-300",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-2 rounded-full",
                  realtimeStatus === "connected"
                    ? "bg-emerald-400"
                    : "bg-slate-400",
                )}
              />
              {realtimeStatus === "connected" ? t("live") : t("offlineStatus")}
            </output>
          </div>
        </header>

        {!isOnline && (
          <output className="flex items-center gap-2.5 border-b border-amber-300 bg-amber-100 px-4 py-2.5 text-xs font-bold text-amber-950">
            <WifiOff
              className="size-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <span>{t("offlineBanner")}</span>
          </output>
        )}

        {bannerAlert && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 border-b border-rose-700 bg-rose-600 px-4 py-3 text-white shadow-sm"
          >
            <Link
              href={`/shipments/${bannerAlert.event.shipment_id}`}
              className="flex min-w-0 flex-1 items-start gap-2.5"
              onClick={() => setBannerAlert(null)}
            >
              <AlertTriangle
                className="mt-0.5 size-5 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0 text-xs">
                <p className="font-extrabold">
                  {bannerAlert.kind === "recall"
                    ? t("recallAlertTitle")
                    : t("breachAlertTitle")}
                </p>
                <p className="truncate font-mono text-[11px] font-semibold text-rose-100">
                  {formatSscc(bannerAlert.event.sscc)}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setBannerAlert(null)}
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25"
              aria-label={t("dismiss")}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4">{children}</main>

        {/* Safe-Area Bottom Navigation Bar */}
        <nav
          aria-label="Primary Bottom Navigation"
          className="fixed right-0 bottom-0 left-0 z-30 mx-auto max-w-lg border-t border-slate-200/90 bg-white/95 px-2.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgb(15_23_42/0.06)] backdrop-blur-md"
        >
          <div className="grid grid-cols-3 gap-2">
            <Link
              href={homeHref}
              aria-current={isHomeActive ? "page" : undefined}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-bold transition-colors",
                isHomeActive
                  ? "bg-blue-50 text-[#2563EB]"
                  : "text-slate-600 hover:bg-slate-100/80",
              )}
            >
              {user.role === "DRIVER" ? (
                <Truck className="size-5" aria-hidden="true" />
              ) : (
                <PackageCheck className="size-5" aria-hidden="true" />
              )}
              <span className="truncate">
                {user.role === "DRIVER" ? t("navAssignments") : t("navReceive")}
              </span>
            </Link>

            <Link
              href="/alerts"
              aria-current={isAlertsActive ? "page" : undefined}
              className={cn(
                "relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-bold transition-colors",
                isAlertsActive
                  ? "bg-blue-50 text-[#2563EB]"
                  : "text-slate-600 hover:bg-slate-100/80",
              )}
            >
              <div className="relative">
                <Bell className="size-5" aria-hidden="true" />
                {openAlerts > 0 && (
                  <span className="absolute -top-1.5 -right-3 inline-flex min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-extrabold text-white">
                    {openAlerts}
                  </span>
                )}
              </div>
              <span className="truncate">{t("navAlerts")}</span>
            </Link>

            <Link
              href="/settings"
              aria-current={isSettingsActive ? "page" : undefined}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-bold transition-colors",
                isSettingsActive
                  ? "bg-blue-50 text-[#2563EB]"
                  : "text-slate-600 hover:bg-slate-100/80",
              )}
            >
              <Settings className="size-5" aria-hidden="true" />
              <span className="truncate">{t("navSettings")}</span>
            </Link>
          </div>
        </nav>
      </div>
    </PwaSessionContext.Provider>
  );
}
