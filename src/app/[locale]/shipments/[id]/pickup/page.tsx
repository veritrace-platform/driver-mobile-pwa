"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, QrCode, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { use, useRef, useState } from "react";
import { LocationStep } from "@/components/location/location-step";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import { BarcodeScanner } from "@/components/scanner/barcode-scanner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import { type ApiProblem, isApiError, unwrap } from "@/lib/api/errors";
import { invalidateShipmentQueries, queryKeys } from "@/lib/api/query-client";
import type { GeoPositionResult } from "@/lib/device/geolocation";
import { formatSscc } from "@/lib/gs1/sscc";

export default function PickupWizardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user, isOnline } = usePwaSession();
  const queryClient = useQueryClient();
  const t = useTranslations("pickup");
  const tApp = useTranslations("app");

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedSscc, setScannedSscc] = useState("");
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const [recalledLocked, setRecalledLocked] = useState(false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const shipmentQuery = useQuery({
    queryKey: queryKeys.shipments.detail(id),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/shipments/{shipment_id}", {
          params: { path: { shipment_id: id } },
        }),
      ),
    enabled: Boolean(user && id && isOnline),
  });

  const pickupMutation = useMutation({
    mutationFn: async (position: GeoPositionResult) =>
      unwrap(
        await apiClient.POST("/api/v1/shipments/{shipment_id}/pickup", {
          params: { path: { shipment_id: id } },
          body: {
            sscc: scannedSscc,
            code: digits.join(""),
            position,
          },
        }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.shipments.detail(id), updated);
      invalidateShipmentQueries(queryClient, id);
      setStep(4);
    },
  });

  const shipment = shipmentQuery.data;
  const codeValue = digits.join("");

  function handleDigitChange(index: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6; i += 1) {
        next[i] = clean[i] ?? next[i] ?? "";
      }
      setDigits(next);
      const focusIdx = Math.min(5, clean.length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (clean && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i] ?? "";
    }
    setDigits(next);
    inputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
  }

  async function handleSubmit(position: GeoPositionResult) {
    setProblem(null);
    try {
      await pickupMutation.mutateAsync(position);
    } catch (error) {
      if (!isApiError(error)) return;
      const p = error.problem;
      setProblem(p);

      switch (p.code) {
        case "SSCC_MISMATCH":
          setScannedSscc("");
          setStep(1);
          break;
        case "PICKUP_CODE_INVALID":
          setDigits(["", "", "", "", "", ""]);
          setStep(2);
          break;
        case "PICKUP_CODE_EXPIRED":
        case "PICKUP_CODE_LOCKED":
          setStep(2);
          break;
        case "SHIPMENT_RECALLED_LOCKED":
          setRecalledLocked(true);
          break;
        default:
          break;
      }
    }
  }

  if (recalledLocked || shipment?.status === "RECALLED") {
    return (
      <div className="space-y-4">
        <div className="space-y-3 rounded-2xl border-2 border-red-700 bg-red-700 p-6 text-white">
          <ShieldAlert className="size-10" />
          <h1 className="text-lg font-extrabold">{t("title")}</h1>
          <ProblemBanner problem={problem} />
        </div>
        <Link
          href={`/shipments/${id}`}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900"
        >
          {t("viewShipment")}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href={`/shipments/${id}`}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600"
      >
        <ArrowLeft className="size-4" />
        {tApp("back")}
      </Link>

      <h1 className="text-xl font-bold text-slate-900">{t("title")}</h1>

      <ProblemBanner problem={problem} />

      {(problem?.code === "PICKUP_CODE_EXPIRED" ||
        problem?.code === "PICKUP_CODE_LOCKED") && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
          {t("askNewCode")}
        </div>
      )}

      {step === 1 && (
        <Card className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold">{t("step1Title")}</h2>
            <p className="text-xs text-slate-500">{t("step1Desc")}</p>
          </div>

          {scannedSscc && (
            <div className="rounded-xl bg-emerald-50 p-3 font-mono text-sm font-semibold text-emerald-900">
              {t("scannedOk", { sscc: formatSscc(scannedSscc) })}
            </div>
          )}

          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => setScannerOpen(true)}
          >
            <QrCode className="size-5" />
            {t("scanButton")}
          </Button>
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold">{t("step2Title")}</h2>
            <p className="text-xs text-slate-500">{t("step2Desc")}</p>
          </div>

          <div className="grid grid-cols-6 gap-2" onPaste={handlePaste}>
            {digits.map((digit, index) => (
              <input
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed 6-digit pickup code slots
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleDigitChange(index, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !digit && index > 0) {
                    inputRefs.current[index - 1]?.focus();
                  }
                }}
                className="h-14 w-full rounded-xl border border-slate-300 text-center font-mono text-2xl font-bold outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              />
            ))}
          </div>

          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(1)}>
              {t("back")}
            </Button>
            <Button
              type="button"
              variant="primary"
              className="flex-1"
              disabled={codeValue.length !== 6}
              onClick={() => {
                setProblem(null);
                setStep(3);
              }}
            >
              {t("continue")}
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && (
        <LocationStep
          submitLabel={t("submit")}
          submitting={pickupMutation.isPending}
          disabled={!isOnline}
          onBack={() => setStep(2)}
          onConfirm={(pos) => void handleSubmit(pos)}
        />
      )}

      {step === 4 && (
        <Card className="space-y-4 border-emerald-300 bg-emerald-50 text-center">
          <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-emerald-950">
              {t("successTitle")}
            </h2>
            <p className="text-sm text-emerald-800">{t("successDesc")}</p>
          </div>
          <Button type="button" variant="primary" className="w-full">
            <Link href={`/shipments/${id}`} className="w-full">
              {t("viewShipment")}
            </Link>
          </Button>
        </Card>
      )}

      {scannerOpen && (
        <BarcodeScanner
          mode="SSCC"
          expectedSscc={shipment?.sscc}
          onDetected={(code) => {
            setScannedSscc(code);
            setScannerOpen(false);
            setProblem(null);
            setStep(2);
          }}
          onCancel={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
