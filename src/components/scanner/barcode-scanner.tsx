"use client";

import { Camera, CheckCircle2, Flashlight, Keyboard, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getBarcodeDetector } from "@/lib/device/barcode";
import { validateGs1Key } from "@/lib/gs1/check-digit";
import { normalizeScannedGln } from "@/lib/gs1/gln";
import { normalizeScannedSscc } from "@/lib/gs1/sscc";
import { cn } from "@/lib/utils";

export function BarcodeScanner({
  mode,
  expectedSscc,
  onDetected,
  onCancel,
}: {
  mode: "SSCC" | "GLN";
  expectedSscc?: string;
  onDetected: (normalizedCode: string) => void;
  onCancel?: () => void;
}) {
  const t = useTranslations("scanner");
  const tErrors = useTranslations("errors");
  const manualInputId = useId();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [manualMode, setManualMode] = useState(false);
  const [manualValue, setManualValue] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [mismatchError, setMismatchError] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    if (manualMode) {
      return;
    }

    let cancelled = false;
    let rafId = 0;

    async function startCamera() {
      setCameraError(null);
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(t("cameraUnavailable"));
        setManualMode(true);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as
          | (MediaTrackCapabilities & { torch?: boolean })
          | undefined;
        setTorchSupported(Boolean(caps?.torch));

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        const detector = await getBarcodeDetector();

        const scanFrame = async () => {
          if (cancelled) return;
          const v = videoRef.current;
          if (v && v.readyState >= 2) {
            try {
              const results = await detector.detect(v);
              for (const hit of results) {
                const normalized =
                  mode === "SSCC"
                    ? normalizeScannedSscc(hit.rawValue)
                    : normalizeScannedGln(hit.rawValue);
                if (normalized) {
                  if (
                    mode === "SSCC" &&
                    expectedSscc &&
                    normalized !== expectedSscc
                  ) {
                    setMismatchError(true);
                  } else {
                    setMismatchError(false);
                    onDetectedRef.current(normalized);
                    return;
                  }
                }
              }
            } catch {
              // Ignore transient frame decode errors
            }
          }
          rafId = requestAnimationFrame(() => {
            void scanFrame();
          });
        };

        rafId = requestAnimationFrame(() => {
          void scanFrame();
        });
      } catch {
        if (!cancelled) {
          setCameraError(t("cameraDenied"));
          setManualMode(true);
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
      setTorchOn(false);
    };
  }, [expectedSscc, manualMode, mode, t]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Ignore if device denies torch constraint
    }
  }

  const maxLen = mode === "SSCC" ? 18 : 13;
  const aiTag = mode === "SSCC" ? "AI (00) SSCC-18" : "AI (414) GLN-13";
  const digits = manualValue.replace(/\D/g, "").slice(0, maxLen);
  const validation = digits.length > 0 ? validateGs1Key(digits, mode) : null;

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMismatchError(false);
    const check = validateGs1Key(digits, mode);
    if (!check.valid) {
      return;
    }
    if (mode === "SSCC" && expectedSscc && check.normalized !== expectedSscc) {
      setMismatchError(true);
      return;
    }
    onDetected(check.normalized);
  }

  if (manualMode) {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="font-mono text-[10px] font-bold tracking-widest text-[#2563EB] uppercase">
              {aiTag}
            </span>
            <h3 className="text-base font-extrabold text-slate-900">
              {mode === "SSCC" ? t("manualSsccTitle") : t("manualGlnTitle")}
            </h3>
          </div>
          {!cameraError && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setManualMode(false)}
            >
              <Camera className="size-4" aria-hidden="true" />
              {t("useCamera")}
            </Button>
          )}
        </div>

        {cameraError && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
            {cameraError}
          </p>
        )}

        {mismatchError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-950"
          >
            {t("ssccMismatch")}
          </p>
        )}

        <form onSubmit={handleManualSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor={manualInputId}
                className="font-bold text-slate-700"
              >
                {mode === "SSCC" ? t("manualSsccTitle") : t("manualGlnTitle")}
              </label>
              <span className="font-mono text-[11px] font-bold text-slate-500">
                {digits.length}/{maxLen}
              </span>
            </div>

            <Input
              id={manualInputId}
              inputMode="numeric"
              value={digits}
              onChange={(e) => {
                setMismatchError(false);
                setManualValue(
                  e.target.value.replace(/\D/g, "").slice(0, maxLen),
                );
              }}
              placeholder={
                mode === "SSCC" ? "089300010000000012" : "8930001001015"
              }
              className="font-mono text-base font-bold tracking-wider"
            />
          </div>

          {validation && !validation.valid && (
            <p className="text-xs font-semibold text-rose-600">
              {tErrors(`field.${validation.code}`)}
            </p>
          )}

          {validation?.valid && (
            <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-800">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              GS1 Mod-10 VALID
            </p>
          )}

          <div className="flex gap-2 pt-1">
            {onCancel && (
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={onCancel}
              >
                {t("cancel")}
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              className="flex-1"
              disabled={!validation?.valid}
            >
              {t("confirmCode")}
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "SSCC" ? t("scanSsccTitle") : t("scanGlnTitle")}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white"
    >
      {/* Safe-area scanner top bar */}
      <div className="flex items-center justify-between gap-3 bg-slate-950/90 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md">
        <div className="min-w-0">
          <span className="block font-mono text-[10px] font-bold tracking-widest text-blue-400 uppercase">
            {aiTag}
          </span>
          <span className="block truncate text-sm font-extrabold">
            {mode === "SSCC" ? t("scanSsccTitle") : t("scanGlnTitle")}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {torchSupported && (
            <button
              type="button"
              onClick={() => void toggleTorch()}
              aria-pressed={torchOn}
              className={cn(
                "flex size-12 items-center justify-center rounded-xl transition-colors",
                torchOn
                  ? "bg-amber-400 text-slate-950"
                  : "bg-white/15 text-white hover:bg-white/25",
              )}
              aria-label={t("toggleTorch")}
            >
              <Flashlight className="size-5" aria-hidden="true" />
            </button>
          )}
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex size-12 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25"
              aria-label={t("cancel")}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Camera Viewfinder */}
      <div className="relative flex-1 overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          className="size-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
          <div className="relative h-48 w-full max-w-xs rounded-2xl border border-white/30 shadow-[0_0_0_9999px_rgba(2,6,23,0.62)]">
            <span className="absolute -top-0.5 -left-0.5 size-7 rounded-tl-2xl border-t-4 border-l-4 border-blue-400" />
            <span className="absolute -top-0.5 -right-0.5 size-7 rounded-tr-2xl border-t-4 border-r-4 border-blue-400" />
            <span className="absolute -bottom-0.5 -left-0.5 size-7 rounded-bl-2xl border-b-4 border-l-4 border-blue-400" />
            <span className="absolute -right-0.5 -bottom-0.5 size-7 rounded-br-2xl border-r-4 border-b-4 border-blue-400" />
            <span className="absolute inset-x-4 top-1/2 h-0.5 -translate-y-1/2 bg-blue-400/80 shadow-[0_0_12px_rgba(96,165,250,0.9)]" />
          </div>
        </div>
      </div>

      {mismatchError && (
        <div
          role="alert"
          className="bg-rose-600 px-4 py-3 text-center text-sm font-bold text-white"
        >
          {t("ssccMismatch")}
        </div>
      )}

      {/* Safe-area manual fallback bottom sheet */}
      <div className="border-t border-white/10 bg-slate-950 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full border-slate-700 bg-white text-slate-900"
          onClick={() => setManualMode(true)}
        >
          <Keyboard className="size-4" aria-hidden="true" />
          {t("enterManually")}
        </Button>
      </div>
    </div>
  );
}
