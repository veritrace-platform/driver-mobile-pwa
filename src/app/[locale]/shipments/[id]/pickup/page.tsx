"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  QrCode,
  ShieldAlert,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { use, useRef, useState } from "react";
import { LocationStep } from "@/components/location/location-step";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import { BarcodeScanner } from "@/components/scanner/barcode-scanner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { WizardStepper } from "@/components/ui/wizard-stepper";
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
  const steps = [
    { step: 1, label: "SSCC" },
    { step: 2, label: t("stepCode") },
    { step: 3, label: "GPS" },
  ];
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
        <div
          role="alert"
          className="space-y-3 rounded-2xl border-2 border-rose-800 bg-rose-700 p-6 text-white shadow-md"
        >
          <ShieldAlert className="size-10" aria-hidden="true" />
          <h1 className="text-lg font-extrabold">{t("title")}</h1>
          <ProblemBanner problem={problem} />
        </div>
        <Link
          href={`/shipments/${id}`}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-900 shadow-xs"
        >
          {t("viewShipment")}
        </Link>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <Link
        href={`/shipments/${id}`}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-1 text-sm font-bold text-slate-700 hover:text-slate-950"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {tApp("back")}
      </Link>

      <div>
        <span className="font-mono text-[10px] font-bold tracking-widest text-[#2563EB] uppercase">
          {t("kicker")}
        </span>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
          {t("title")}
        </h1>
      </div>

      <WizardStepper steps={steps} currentStep={step} />

      <ProblemBanner problem={problem} />

      {(problem?.code === "PICKUP_CODE_EXPIRED" ||
        problem?.code === "PICKUP_CODE_LOCKED") && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-bold text-amber-950"
        >
          {t("askNewCode")}
        </div>
      )}

      {step === 1 && (
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
              <QrCode className="size-5" aria-hidden="true" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-base font-extrabold text-slate-900">
                {t("step1Title")}
              </h2>
              <p className="text-xs font-medium text-slate-500">
                {t("step1Desc")}
              </p>
            </div>
          </div>

          {shipment && (
            <div className="rounded-2xl bg-[#0F172A] p-4 text-white">
              <p className="font-mono text-[10px] font-bold tracking-widest text-blue-400 uppercase">
                {t("expectedPallet")}
              </p>
              <p className="mt-1 font-mono text-sm font-extrabold text-white">
                {formatSscc(shipment.sscc)}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-300">
                {shipment.product.name} · {shipment.lot.lot_number}
              </p>
            </div>
          )}

          {scannedSscc && (
            <output className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 font-mono text-xs font-bold text-emerald-900">
              <CheckCircle2
                className="size-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              {t("scannedOk", { sscc: formatSscc(scannedSscc) })}
            </output>
          )}

          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => setScannerOpen(true)}
          >
            <QrCode className="size-5" aria-hidden="true" />
            {t("scanButton")}
          </Button>
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
              <KeyRound className="size-5" aria-hidden="true" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-base font-extrabold text-slate-900">
                {t("step2Title")}
              </h2>
              <p className="text-xs font-medium text-slate-500">
                {t("step2Desc")}
              </p>
            </div>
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
                autoComplete={index === 0 ? "one-time-code" : "off"}
                aria-label={t("digitLabel", { position: index + 1 })}
                maxLength={1}
                value={digit}
                onChange={(e) => handleDigitChange(index, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !digit && index > 0) {
                    inputRefs.current[index - 1]?.focus();
                  }
                }}
                className="h-14 w-full rounded-xl border border-slate-200/90 bg-slate-50 text-center font-mono text-2xl font-extrabold text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white focus:ring-3 focus:ring-[#2563EB]/15"
              />
            ))}
          </div>

          <div className="flex gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setStep(1)}>
              <ArrowLeft className="size-4" aria-hidden="true" />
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
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && (
        <LocationStep
          submitLabel={t("submit")}
          submitting={pickupMutation.isPending}
          disabled={!isOnline}
          allowManualFallback
          suggestedPosition={
            shipment
              ? {
                  latitude: shipment.origin.latitude,
                  longitude: shipment.origin.longitude,
                }
              : undefined
          }
          onBack={() => setStep(2)}
          onConfirm={(pos) => void handleSubmit(pos)}
        />
      )}

      {step === 4 && (
        <Card className="space-y-4 border-emerald-300 bg-emerald-50/90 p-6 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
            <CheckCircle2 className="size-8" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-emerald-950">
              {t("successTitle")}
            </h2>
            <p className="text-sm font-medium text-emerald-900">
              {t("successDesc")}
            </p>
          </div>
          <Link
            href={`/shipments/${id}`}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-bold text-white shadow-xs hover:bg-[#1E293B]"
          >
            {t("viewShipment")}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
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
    </section>
  );
}
