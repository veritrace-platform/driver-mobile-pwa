"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  PackageCheck,
  Settings,
  ShieldAlert,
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

  useEffect(() => {
    if (isHydrating) {
      return;
    }

    if (!user && !isLoginRoute) {
      router.replace("/login");
      return;
    }

    if (user) {
      if (isLoginRoute) {
        if (user.role === "DRIVER") {
          router.replace("/");
        } else if (user.role === "WAREHOUSE_MANAGER" || user.role === "ADMIN") {
          router.replace("/receive");
        }
      } else if (user.role === "DRIVER" && pathname === "/receive") {
        router.replace("/");
      } else if (
        (user.role === "WAREHOUSE_MANAGER" || user.role === "ADMIN") &&
        pathname === "/"
      ) {
        router.replace("/receive");
      }
    }
  }, [isHydrating, isLoginRoute, pathname, router, user]);

  useEffect(() => {
    if (!user || !isOnline) {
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
  }, [isOnline, queryClient, user]);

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
        <div className="flex min-h-dvh items-center justify-center p-6 text-sm text-slate-500">
          {t("loading")}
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
        <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
          <ShieldAlert className="size-10 text-amber-600" />
          <h1 className="text-lg font-bold">{t("unsupportedRoleTitle")}</h1>
          <p className="text-sm text-slate-600">{t("unsupportedRoleDesc")}</p>
          <a
            href={dashboardUrl}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white"
          >
            {t("openDashboard")}
          </a>
          <button
            type="button"
            onClick={() => void logout()}
            className="text-xs font-semibold text-slate-500 underline"
          >
            {t("logout")}
          </button>
        </div>
      </PwaSessionContext.Provider>
    );
  }

  const openAlerts = incidentsSummaryQuery.data?.open_count ?? 0;
  const homeHref = user.role === "DRIVER" ? "/" : "/receive";

  return (
    <PwaSessionContext.Provider value={ctxValue}>
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-slate-50 pb-20">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-slate-900 px-4 py-3 text-white">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">
              {user.tenant.legal_name}
            </p>
            <p className="truncate text-xs text-slate-300">{user.full_name}</p>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold",
              realtimeStatus === "connected"
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-slate-700 text-slate-300",
            )}
          >
            <span
              className={cn(
                "size-2 rounded-full",
                realtimeStatus === "connected"
                  ? "bg-emerald-400"
                  : "bg-slate-400",
              )}
            />
            {realtimeStatus === "connected" ? t("live") : t("offlineStatus")}
          </span>
        </header>

        {!isOnline && (
          <div
            role="status"
            className="flex items-center gap-2 bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950"
          >
            <WifiOff className="size-4 shrink-0" />
            <span>{t("offlineBanner")}</span>
          </div>
        )}

        {bannerAlert && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 bg-red-600 px-4 py-3 text-white"
          >
            <Link
              href={`/shipments/${bannerAlert.event.shipment_id}`}
              className="flex flex-1 items-start gap-2.5"
              onClick={() => setBannerAlert(null)}
            >
              <AlertTriangle className="mt-0.5 size-5 shrink-0" />
              <div className="text-xs">
                <p className="font-bold">
                  {bannerAlert.kind === "recall"
                    ? t("recallAlertTitle")
                    : t("breachAlertTitle")}
                </p>
                <p className="font-mono">
                  {formatSscc(bannerAlert.event.sscc)}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setBannerAlert(null)}
              className="flex size-9 items-center justify-center rounded-lg bg-white/15"
              aria-label={t("dismiss")}
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4">{children}</main>

        <nav className="fixed right-0 bottom-0 left-0 z-30 mx-auto flex max-w-lg border-t bg-white px-2 py-1.5 shadow-lg">
          <Link
            href={homeHref}
            className={cn(
              "flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold",
              pathname === "/" ||
                pathname === "/receive" ||
                pathname.startsWith("/shipments")
                ? "text-blue-600"
                : "text-slate-500",
            )}
          >
            {user.role === "DRIVER" ? (
              <Truck className="size-5" />
            ) : (
              <PackageCheck className="size-5" />
            )}
            <span>
              {user.role === "DRIVER" ? t("navAssignments") : t("navReceive")}
            </span>
          </Link>

          <Link
            href="/alerts"
            className={cn(
              "relative flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold",
              pathname.startsWith("/alerts")
                ? "text-blue-600"
                : "text-slate-500",
            )}
          >
            <Bell className="size-5" />
            {openAlerts > 0 && (
              <span className="absolute top-1 right-1/3 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                {openAlerts}
              </span>
            )}
            <span>{t("navAlerts")}</span>
          </Link>

          <Link
            href="/settings"
            className={cn(
              "flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold",
              pathname.startsWith("/settings")
                ? "text-blue-600"
                : "text-slate-500",
            )}
          >
            <Settings className="size-5" />
            <span>{t("navSettings")}</span>
          </Link>
        </nav>
      </div>
    </PwaSessionContext.Provider>
  );
}
