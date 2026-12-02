"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Keyboard,
  Loader2,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  acquireHighAccuracyPosition,
  GeolocationError,
  type GeoPositionResult,
} from "@/lib/device/geolocation";
import { cn } from "@/lib/utils";

function parseCoordinate(raw: string, min: number, max: number): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!normalized) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < min || value > max) {
    return null;
  }
  return Number(value.toFixed(6));
}

export function LocationStep({
  onConfirm,
  onBack,
  submitLabel,
  submitting = false,
  disabled = false,
  allowManualFallback = true,
  suggestedPosition,
}: {
  onConfirm: (pos: GeoPositionResult) => void;
  onBack?: () => void;
  submitLabel: string;
  submitting?: boolean;
  disabled?: boolean;
  allowManualFallback?: boolean;
  suggestedPosition?: {
    latitude: number;
    longitude: number;
    label?: string;
  };
}) {
  const t = useTranslations("locationStep");
  const baseId = useId();

  const [isAcquiring, setIsAcquiring] = useState(false);
  const [livePos, setLivePos] = useState<GeoPositionResult | null>(null);
  const [outcomePos, setOutcomePos] = useState<GeoPositionResult | null>(null);
  const [timedOutLowAccuracy, setTimedOutLowAccuracy] = useState(false);
  const [errorReason, setErrorReason] = useState<string | null>(null);

  const [manualMode, setManualMode] = useState(false);
  const [manualLat, setManualLat] = useState("");
  const [manualLng, setManualLng] = useState("");

  const acquire = useCallback(async () => {
    setIsAcquiring(true);
    setErrorReason(null);
    setTimedOutLowAccuracy(false);
    setOutcomePos(null);
    setManualMode(false);

    try {
      const outcome = await acquireHighAccuracyPosition((pos) => {
        setLivePos(pos);
      });
      setOutcomePos(outcome.position);
      setTimedOutLowAccuracy(outcome.timedOutWithLowAccuracy);
    } catch (err) {
      const reason =
        err instanceof GeolocationError ? err.reason : "POSITION_UNAVAILABLE";
      setErrorReason(reason);
      if (allowManualFallback) {
        setManualMode(true);
      }
    } finally {
      setIsAcquiring(false);
    }
  }, [allowManualFallback]);

  useEffect(() => {
    void acquire();
  }, [acquire]);

  const parsedLat = parseCoordinate(manualLat, -90, 90);
  const parsedLng = parseCoordinate(manualLng, -180, 180);
  const manualPosition: GeoPositionResult | null =
    manualMode && parsedLat !== null && parsedLng !== null
      ? {
          latitude: parsedLat,
          longitude: parsedLng,
          accuracy_meters: 10,
        }
      : null;

  const latInvalid = manualLat.trim().length > 0 && parsedLat === null;
  const lngInvalid = manualLng.trim().length > 0 && parsedLng === null;

  const activePosition = manualMode ? manualPosition : outcomePos;
  const displayPos = manualMode ? manualPosition : (outcomePos ?? livePos);
  const canSubmit =
    Boolean(activePosition) && !isAcquiring && !submitting && !disabled;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
          <MapPin className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-extrabold text-slate-900">
            {t("title")}
          </h3>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {t("subtitle")}
          </p>
        </div>
      </div>

      {/* Dark GPS Telemetry Readout */}
      <div className="rounded-2xl bg-[#0F172A] p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold tracking-widest text-blue-400 uppercase">
            {manualMode
              ? "MANUAL COORDINATES INPUT"
              : "GNSS GEOLOCATION TELEMETRY"}
          </span>
          {manualMode ? (
            <span className="rounded-md bg-blue-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-300">
              MANUAL
            </span>
          ) : (
            displayPos && (
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 font-mono text-[11px] font-bold",
                  displayPos.accuracy_meters <= 100
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-300",
                )}
              >
                ±{Math.round(displayPos.accuracy_meters)} m
              </span>
            )
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
            <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Latitude
            </p>
            <p className="mt-0.5 font-mono text-xs font-bold text-white">
              {displayPos ? displayPos.latitude.toFixed(6) : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
            <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Longitude
            </p>
            <p className="mt-0.5 font-mono text-xs font-bold text-white">
              {displayPos ? displayPos.longitude.toFixed(6) : "—"}
            </p>
          </div>
        </div>
      </div>

      {isAcquiring && (
        <output
          aria-live="polite"
          className="flex items-center gap-3 rounded-xl border border-blue-200/80 bg-blue-50/80 p-3.5 text-sm text-blue-950"
        >
          <Loader2
            className="size-5 shrink-0 animate-spin text-[#2563EB]"
            aria-hidden="true"
          />
          <div>
            <p className="text-xs font-bold">{t("acquiring")}</p>
            {livePos && (
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-blue-800">
                ±{Math.round(livePos.accuracy_meters)} m
              </p>
            )}
          </div>
        </output>
      )}

      {outcomePos && !isAcquiring && !manualMode && (
        <output
          aria-live="polite"
          className={cn(
            "flex items-start gap-3 rounded-xl border p-3.5 text-sm",
            timedOutLowAccuracy
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-emerald-200 bg-emerald-50 text-emerald-950",
          )}
        >
          {timedOutLowAccuracy ? (
            <AlertTriangle
              className="mt-0.5 size-5 shrink-0 text-amber-600"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="mt-0.5 size-5 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
          )}
          <div className="space-y-0.5">
            <p className="text-xs font-bold">
              {timedOutLowAccuracy ? t("lowAccuracyWarning") : t("ready")}
            </p>
            <p className="font-mono text-[11px] font-semibold opacity-90">
              {outcomePos.latitude.toFixed(6)},{" "}
              {outcomePos.longitude.toFixed(6)} (±
              {Math.round(outcomePos.accuracy_meters)} m)
            </p>
          </div>
        </output>
      )}

      {errorReason && (
        <div
          role="alert"
          className="space-y-1.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-950"
        >
          <p className="text-xs font-bold">
            {errorReason === "PERMISSION_DENIED"
              ? t("permissionDenied")
              : t("acquireFailed")}
          </p>
          {errorReason === "PERMISSION_DENIED" && (
            <p className="text-xs text-rose-800">{t("permissionHint")}</p>
          )}
        </div>
      )}

      {/* Manual Latitude & Longitude Fallback Form */}
      {allowManualFallback && manualMode && (
        <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Keyboard className="size-4 text-[#2563EB]" aria-hidden="true" />
              <span className="text-xs font-extrabold text-slate-900">
                {t("manualTitle")}
              </span>
            </div>
            {suggestedPosition && (
              <button
                type="button"
                onClick={() => {
                  setManualLat(suggestedPosition.latitude.toFixed(6));
                  setManualLng(suggestedPosition.longitude.toFixed(6));
                }}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-bold text-[#2563EB] hover:bg-blue-100/70"
              >
                <MapPin className="size-3" aria-hidden="true" />
                {suggestedPosition.label ?? t("useSuggestedPosition")}
              </button>
            )}
          </div>

          <p className="text-[11px] font-medium text-slate-500">
            {t("manualDesc")}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor={`${baseId}-lat`}
                className="block text-xs font-bold text-slate-700"
              >
                {t("latitudeLabel")}
              </label>
              <Input
                id={`${baseId}-lat`}
                type="text"
                inputMode="decimal"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                placeholder="10.776889"
                aria-invalid={latInvalid}
                className="bg-white font-mono text-sm font-bold"
              />
              {latInvalid && (
                <p className="text-[11px] font-semibold text-rose-600">
                  {t("invalidLatitude")}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`${baseId}-lng`}
                className="block text-xs font-bold text-slate-700"
              >
                {t("longitudeLabel")}
              </label>
              <Input
                id={`${baseId}-lng`}
                type="text"
                inputMode="decimal"
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                placeholder="106.700806"
                aria-invalid={lngInvalid}
                className="bg-white font-mono text-sm font-bold"
              />
              {lngInvalid && (
                <p className="text-[11px] font-semibold text-rose-600">
                  {t("invalidLongitude")}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2.5 pt-1">
        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={!canSubmit}
          onClick={() => {
            if (activePosition) onConfirm(activePosition);
          }}
        >
          {submitting ? t("submitting") : submitLabel}
        </Button>

        <div className="flex flex-wrap gap-2">
          {onBack && (
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onBack}
              disabled={submitting}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t("back")}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => void acquire()}
            disabled={isAcquiring || submitting}
          >
            <RefreshCw
              className={cn("size-4", isAcquiring && "animate-spin")}
              aria-hidden="true"
            />
            {t("retryLocation")}
          </Button>
          {allowManualFallback && !manualMode && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setManualMode(true)}
              disabled={submitting}
            >
              <Keyboard className="size-4" aria-hidden="true" />
              {t("enterManually")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
