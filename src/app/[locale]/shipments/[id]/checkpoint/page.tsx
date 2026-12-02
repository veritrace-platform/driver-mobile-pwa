"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
  QrCode,
  Search,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { use, useId, useState } from "react";
import { LocationStep } from "@/components/location/location-step";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import { BarcodeScanner } from "@/components/scanner/barcode-scanner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { WizardStepper } from "@/components/ui/wizard-stepper";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/core";
import { type ApiProblem, isApiError, unwrap } from "@/lib/api/errors";
import { invalidateShipmentQueries, queryKeys } from "@/lib/api/query-client";
import type { GeoPositionResult } from "@/lib/device/geolocation";
import { formatGln, validateGln } from "@/lib/gs1/gln";
import { formatSscc } from "@/lib/gs1/sscc";

type DirectoryLocation = components["schemas"]["DirectoryLocation"];

const CHECKPOINT_STEPS = [
  { step: 1, label: "SSCC" },
  { step: 2, label: "GLN-13" },
  { step: 3, label: "GPS" },
] as const;

export default function CheckpointWizardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user, isOnline } = usePwaSession();
  const queryClient = useQueryClient();
  const t = useTranslations("checkpoint");
  const tApp = useTranslations("app");
  const tErrors = useTranslations("errors");
  const glnInputId = useId();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [scannerMode, setScannerMode] = useState<"SSCC" | "GLN" | null>(null);
  const [scannedSscc, setScannedSscc] = useState("");
  const [glnInput, setGlnInput] = useState("");
  const [facility, setFacility] = useState<DirectoryLocation | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [problem, setProblem] = useState<ApiProblem | null>(null);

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

  const checkpointMutation = useMutation({
    mutationFn: async (position: GeoPositionResult) =>
      unwrap(
        await apiClient.POST("/api/v1/shipments/{shipment_id}/checkpoints", {
          params: { path: { shipment_id: id } },
          body: {
            sscc: scannedSscc,
            gln: glnInput,
            position,
          },
        }),
      ),
    onSuccess: () => {
      invalidateShipmentQueries(queryClient, id);
      setStep(4);
    },
  });

  async function lookupFacility(targetGln: string) {
    setProblem(null);
    setFacility(null);
    const check = validateGln(targetGln);
    if (!check.valid) {
      return;
    }
    setLookingUp(true);
    try {
      const resolved = await unwrap(
        await apiClient.GET("/api/v1/directory/locations/{gln}", {
          params: { path: { gln: targetGln } },
        }),
      );
      setFacility(resolved);
    } catch (error) {
      if (isApiError(error)) {
        setProblem(error.problem);
      }
    } finally {
      setLookingUp(false);
    }
  }

  async function handleSubmit(position: GeoPositionResult) {
    setProblem(null);
    try {
      await checkpointMutation.mutateAsync(position);
    } catch (error) {
      if (isApiError(error)) {
        setProblem(error.problem);
        if (error.problem.code === "SSCC_MISMATCH") {
          setScannedSscc("");
          setStep(1);
        }
      }
    }
  }

  const glnCheck = glnInput.length > 0 ? validateGln(glnInput) : null;
  const shipment = shipmentQuery.data;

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
          HASH-CHAIN CUSTODY
        </span>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
          {t("title")}
        </h1>
      </div>

      <WizardStepper steps={CHECKPOINT_STEPS} currentStep={step} />

      <ProblemBanner problem={problem} />

      {step === 1 && (
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
              <QrCode className="size-5" aria-hidden="true" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900">
              {t("step1Title")}
            </h2>
          </div>

          {shipment && (
            <div className="rounded-2xl bg-[#0F172A] p-4 text-white">
              <p className="font-mono text-[10px] font-bold tracking-widest text-blue-400 uppercase">
                ACTIVE IN-TRANSIT PALLET
              </p>
              <p className="mt-1 font-mono text-sm font-extrabold text-white">
                {formatSscc(shipment.sscc)}
              </p>
            </div>
          )}

          {scannedSscc && (
            <output className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 font-mono text-xs font-bold text-emerald-900">
              <CheckCircle2
                className="size-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              {formatSscc(scannedSscc)}
            </output>
          )}

          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => setScannerMode("SSCC")}
          >
            <QrCode className="size-5" aria-hidden="true" />
            {t("scanSsccButton")}
          </Button>
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
              <Building2 className="size-5" aria-hidden="true" />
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

          <Button
            type="button"
            variant="subtle"
            size="lg"
            className="w-full"
            onClick={() => setScannerMode("GLN")}
          >
            <QrCode className="size-4.5" aria-hidden="true" />
            {t("scanGlnButton")}
          </Button>

          <div className="space-y-1.5 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor={glnInputId} className="font-bold text-slate-700">
                GS1 AI (414) GLN-13
              </label>
              <span className="font-mono text-[11px] font-bold text-slate-500">
                {glnInput.length}/13
              </span>
            </div>

            <div className="flex gap-2">
              <Input
                id={glnInputId}
                inputMode="numeric"
                value={glnInput}
                onChange={(e) => {
                  setGlnInput(e.target.value.replace(/\D/g, "").slice(0, 13));
                  setFacility(null);
                }}
                placeholder={t("glnPlaceholder")}
                className="font-mono text-sm font-bold tracking-wider"
              />
              <Button
                type="button"
                variant="outline"
                disabled={!glnCheck?.valid || lookingUp}
                onClick={() => void lookupFacility(glnInput)}
              >
                <Search className="size-4" aria-hidden="true" />
                {t("lookupButton")}
              </Button>
            </div>
          </div>

          {glnCheck && !glnCheck.valid && (
            <p className="text-xs font-semibold text-rose-600">
              {tErrors(`field.${glnCheck.code}`)}
            </p>
          )}

          {facility && (
            <output className="block space-y-1 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
              <div className="flex items-center gap-1.5 font-bold">
                <MapPin
                  className="size-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>
                  {t("facilityPreview", {
                    name: facility.name,
                    tenant: facility.tenant.legal_name,
                    city: facility.city,
                  })}
                </span>
              </div>
              <p className="pl-5.5 font-mono text-[11px] font-semibold text-emerald-800">
                GLN: {formatGln(facility.gln)}
              </p>
            </output>
          )}

          <div className="flex gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setStep(1)}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t("back")}
            </Button>
            <Button
              type="button"
              variant="primary"
              className="flex-1"
              disabled={!facility}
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
          submitting={checkpointMutation.isPending}
          disabled={!isOnline}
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

      {scannerMode === "SSCC" && (
        <BarcodeScanner
          mode="SSCC"
          expectedSscc={shipmentQuery.data?.sscc}
          onDetected={(code) => {
            setScannedSscc(code);
            setScannerMode(null);
            setProblem(null);
            setStep(2);
          }}
          onCancel={() => setScannerMode(null)}
        />
      )}

      {scannerMode === "GLN" && (
        <BarcodeScanner
          mode="GLN"
          onDetected={(code) => {
            setGlnInput(code);
            setScannerMode(null);
            void lookupFacility(code);
          }}
          onCancel={() => setScannerMode(null)}
        />
      )}
    </section>
  );
}
