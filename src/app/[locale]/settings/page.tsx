"use client";

import { Camera, Globe, LogOut, MapPin, ShieldCheck } from "lucide-react";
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

const APP_VERSION = "0.1.0";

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
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t("title")}</h1>

      {user && (
        <Card className="space-y-1">
          <p className="text-base font-bold text-slate-900">{user.full_name}</p>
          <p className="font-mono text-xs text-slate-500">{user.email}</p>
          <p className="text-xs font-semibold text-blue-700">
            {tRole(user.role)} · {user.tenant.legal_name}
          </p>
        </Card>
      )}

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Globe className="size-4 text-slate-500" />
            {t("language")}
          </span>
          <div className="flex gap-2">
            {(["vi", "en"] as const).map((targetLocale) => (
              <Button
                key={targetLocale}
                type="button"
                size="sm"
                variant={locale === targetLocale ? "primary" : "outline"}
                onClick={() =>
                  router.replace(pathname, { locale: targetLocale })
                }
              >
                {targetLocale.toUpperCase()}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t pt-3 text-sm">
          <span className="text-slate-600">{t("version")}</span>
          <span className="font-mono font-semibold">{APP_VERSION}</span>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <ShieldCheck className="size-4 text-slate-600" />
          {t("permissionsTitle")}
        </h2>

        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-2 text-slate-700">
            <Camera className="size-4" />
            {t("camera")}
          </span>
          <span className="font-semibold text-slate-900">
            {t(`perm_${cameraPerm}`)}
          </span>
        </div>

        <div className="flex items-center justify-between border-t pt-3 text-sm">
          <span className="flex items-center gap-2 text-slate-700">
            <MapPin className="size-4" />
            {t("geolocation")}
          </span>
          <span className="font-semibold text-slate-900">
            {t(`perm_${geoPerm}`)}
          </span>
        </div>

        <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">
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
        <LogOut className="size-4" />
        {t("logout")}
      </Button>
    </div>
  );
}

