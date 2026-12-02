"use client";

import { AlertTriangle, CheckCircle2, Loader2, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  acquireHighAccuracyPosition,
  GeolocationError,
  type GeoPositionResult,
} from "@/lib/device/geolocation";

export function LocationStep({
  onConfirm,
  onBack,
  submitLabel,
  submitting = false,
  disabled = false,
}: {
  onConfirm: (pos: GeoPositionResult) => void;
  onBack?: () => void;
  submitLabel: string;
  submitting?: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations("locationStep");

  const [isAcquiring, setIsAcquiring] = useState(false);
  const [livePos, setLivePos] = useState<GeoPositionResult | null>(null);
  const [outcomePos, setOutcomePos] = useState<GeoPositionResult | null>(null);
  const [timedOutLowAccuracy, setTimedOutLowAccuracy] = useState(false);
  const [errorReason, setErrorReason] = useState<string | null>(null);

  const acquire = useCallback(async () => {
    setIsAcquiring(true);
    setErrorReason(null);
    setTimedOutLowAccuracy(false);
    setOutcomePos(null);

    try {
      const outcome = await acquireHighAccuracyPosition((pos) => {
        setLivePos(pos);
      });
      setOutcomePos(outcome.position);
      setTimedOutLowAccuracy(outcome.timedOutWithLowAccuracy);
    } catch (err) {
      if (err instanceof GeolocationError) {
        setErrorReason(err.reason);
      } else {
        setErrorReason("POSITION_UNAVAILABLE");
      }
    } finally {
      setIsAcquiring(false);
    }
  }, []);

  useEffect(() => {
    void acquire();
  }, [acquire]);

  const current = outcomePos ?? livePos;
  const canSubmit =
    Boolean(outcomePos) && !isAcquiring && !submitting && !disabled;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
          <MapPin className="size-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">{t("title")}</h3>
          <p className="text-xs text-slate-500">{t("subtitle")}</p>
        </div>
      </div>

      {isAcquiring && (
        <div className="flex items-center gap-3 rounded-xl bg-blue-50 p-3.5 text-sm text-blue-900">
          <Loader2 className="size-5 shrink-0 animate-spin" />
          <div>
            <p className="font-semibold">{t("acquiring")}</p>
            {livePos && (
              <p className="font-mono text-xs">
                ±{Math.round(livePos.accuracy_meters)} m
              </p>
            )}
          </div>
        </div>
      )}

      {outcomePos && !isAcquiring && (
        <div
          className={`flex items-start gap-3 rounded-xl p-3.5 text-sm ${
            timedOutLowAccuracy
              ? "border border-amber-300 bg-amber-50 text-amber-900"
              : "border border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {timedOutLowAccuracy ? (
            <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          )}
          <div className="space-y-0.5">
            <p className="font-semibold">
              {timedOutLowAccuracy ? t("lowAccuracyWarning") : t("ready")}
            </p>
            <p className="font-mono text-xs">
              {outcomePos.latitude.toFixed(6)},{" "}
              {outcomePos.longitude.toFixed(6)} (±
              {Math.round(outcomePos.accuracy_meters)} m)
            </p>
          </div>
        </div>
      )}

      {errorReason && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
        >
          <p className="font-semibold">
            {errorReason === "PERMISSION_DENIED"
              ? t("permissionDenied")
              : t("acquireFailed")}
          </p>
          {errorReason === "PERMISSION_DENIED" && (
            <p className="text-xs">{t("permissionHint")}</p>
          )}
        </div>
      )}

      {current && !outcomePos && !isAcquiring && (
        <p className="font-mono text-xs text-slate-500">
          {current.latitude.toFixed(6)}, {current.longitude.toFixed(6)}
        </p>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {onBack && (
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            disabled={submitting}
          >
            {t("back")}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() => void acquire()}
          disabled={isAcquiring || submitting}
        >
          {t("retryLocation")}
        </Button>
        <Button
          type="button"
          variant="primary"
          className="flex-1"
          disabled={!canSubmit}
          onClick={() => {
            if (outcomePos) onConfirm(outcomePos);
          }}
        >
          {submitting ? t("submitting") : submitLabel}
        </Button>
      </div>
    </div>
  );
}
