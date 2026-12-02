"use client";

import { Camera, Flashlight, Keyboard, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getBarcodeDetector } from "@/lib/device/barcode";
import { validateGs1Key } from "@/lib/gs1/check-digit";
import { normalizeScannedGln } from "@/lib/gs1/gln";
import { normalizeScannedSscc } from "@/lib/gs1/sscc";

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

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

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
                    onDetected(normalized);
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
  }, [expectedSscc, manualMode, mode, onDetected, t]);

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
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            {mode === "SSCC" ? t("manualSsccTitle") : t("manualGlnTitle")}
          </h3>
          {!cameraError && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setManualMode(false)}
            >
              <Camera className="size-4" />
              {t("useCamera")}
            </Button>
          )}
        </div>

        {cameraError && (
          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            {cameraError}
          </p>
        )}

        {mismatchError && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-900"
          >
            {t("ssccMismatch")}
          </p>
        )}

        <form onSubmit={handleManualSubmit} className="space-y-3">
          <Input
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
            className="font-mono text-lg tracking-wider"
          />

          {validation && !validation.valid && (
            <p className="text-xs text-red-600">
              {tErrors(`field.${validation.code}`)}
            </p>
          )}

          <div className="flex gap-2">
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
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-sm font-semibold">
          {mode === "SSCC" ? t("scanSsccTitle") : t("scanGlnTitle")}
        </span>
        <div className="flex items-center gap-2">
          {torchSupported && (
            <button
              type="button"
              onClick={() => void toggleTorch()}
              className={`flex size-11 items-center justify-center rounded-full ${
                torchOn ? "bg-amber-500 text-black" : "bg-white/20 text-white"
              }`}
              aria-label={t("toggleTorch")}
            >
              <Flashlight className="size-5" />
            </button>
          )}
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex size-11 items-center justify-center rounded-full bg-white/20 text-white"
              aria-label={t("cancel")}
            >
              <X className="size-5" />
            </button>
          )}
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          className="size-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
          <div className="h-44 w-full max-w-xs rounded-2xl border-2 border-blue-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
        </div>
      </div>

      {mismatchError && (
        <div
          role="alert"
          className="bg-red-600 px-4 py-3 text-center text-sm font-semibold text-white"
        >
          {t("ssccMismatch")}
        </div>
      )}

      <div className="bg-slate-950 p-4">
        <Button
          type="button"
          variant="outline"
          className="w-full bg-white text-slate-900"
          onClick={() => setManualMode(true)}
        >
          <Keyboard className="size-4" />
          {t("enterManually")}
        </Button>
      </div>
    </div>
  );
}
