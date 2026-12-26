"use client";

import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Globe,
  HelpCircle,
  LogOut,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { usePwaSession } from "@/components/pwa-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  type PermissionCheckState,
  queryDevicePermission,
} from "@/lib/device/geolocation";
import { cn } from "@/lib/utils";

const APP_VERSION = "0.1.0";

function PermissionBadge({
  state,
  label,
}: {
  state: PermissionCheckState;
  label: string;
}) {
  const Icon =
    state === "granted"
      ? CheckCircle2
      : state === "denied"
        ? AlertTriangle
        : HelpCircle;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold",
        state === "granted"
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : state === "denied"
            ? "border-rose-200 bg-rose-50 text-rose-800"
            : "border-amber-200 bg-amber-50 text-amber-800",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

export default function PwaSettingsPage() {
  const { user, logout } = usePwaSession();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("settings");
  const tRole = useTranslations("role");

  const [cameraPerm, setCameraPerm] =
    useState<PermissionCheckState>("unsupported");
  const [geoPerm, setGeoPerm] = useState<PermissionCheckState>("unsupported");

  useEffect(() => {
    void queryDevicePermission("camera").then(setCameraPerm);
    void queryDevicePermission("geolocation").then(setGeoPerm);
  }, []);

  return (
    <section className="space-y-4">
      <div>
        <span className="font-mono text-[10px] font-bold tracking-widest text-[#2563EB] uppercase">
          {t("kicker")}
        </span>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
          {t("title")}
        </h1>
      </div>

      {/* Dark Operator Identity Card */}
      {user && (
        <div className="rounded-2xl bg-[#0F172A] p-4 text-white shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold tracking-widest text-blue-400 uppercase">
              {t("signedInAs")}
            </span>
            <span className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
              {tRole(user.role)}
            </span>
          </div>

          <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
            <p className="text-base font-extrabold text-white">
              {user.full_name}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-300">
              {user.email}
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-3">
              <div>
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  {t("company")}
                </p>
                <p className="mt-0.5 truncate text-xs font-bold text-white">
                  {user.tenant.legal_name}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  {t("gs1Prefix")}
                </p>
                <p className="mt-0.5 font-mono text-xs font-bold text-blue-300">
                  {user.tenant.gs1_company_prefix}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Language & Version Card */}
      <Card className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5 text-sm font-bold text-slate-800">
            <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-[#2563EB]">
              <Globe className="size-4" aria-hidden="true" />
            </span>
            {t("language")}
          </span>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(["vi", "en"] as const).map((targetLocale) => (
              <button
                key={targetLocale}
                type="button"
                onClick={() =>
                  router.replace(pathname, { locale: targetLocale })
                }
                className={cn(
                  "min-h-10 min-w-12 rounded-lg px-3 font-mono text-xs font-extrabold transition-colors",
                  locale === targetLocale
                    ? "bg-[#0F172A] text-white shadow-2xs"
                    : "text-slate-600 hover:bg-slate-200/60",
                )}
              >
                {targetLocale.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
          <span className="font-semibold text-slate-500">{t("version")}</span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-bold text-slate-800">
            v{APP_VERSION}
          </span>
        </div>
      </Card>

      {/* Hardware Permissions Card */}
      <Card className="space-y-3.5">
        <h2 className="flex items-center gap-2.5 text-sm font-extrabold text-slate-900">
          <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-[#2563EB]">
            <ShieldCheck className="size-4" aria-hidden="true" />
          </span>
          {t("permissionsTitle")}
        </h2>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-sm">
          <span className="flex items-center gap-2 font-semibold text-slate-800">
            <Camera className="size-4 text-slate-500" aria-hidden="true" />
            {t("camera")}
          </span>
          <PermissionBadge state={cameraPerm} label={t(`perm_${cameraPerm}`)} />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-sm">
          <span className="flex items-center gap-2 font-semibold text-slate-800">
            <MapPin className="size-4 text-slate-500" aria-hidden="true" />
            {t("geolocation")}
          </span>
          <PermissionBadge state={geoPerm} label={t(`perm_${geoPerm}`)} />
        </div>

        <p className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-xs leading-relaxed font-medium text-slate-600">
          {t("permissionInstructions")}
        </p>
      </Card>

      <Button
        type="button"
        variant="destructive"
        size="lg"
        className="w-full"
        onClick={() => void logout()}
      >
        <LogOut className="size-4.5" aria-hidden="true" />
        {t("logout")}
      </Button>
    </section>
  );
}
