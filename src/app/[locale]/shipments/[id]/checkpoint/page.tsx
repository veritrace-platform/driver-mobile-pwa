"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, MapPin, QrCode, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { use, useState } from "react";
import { LocationStep } from "@/components/location/location-step";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import { BarcodeScanner } from "@/components/scanner/barcode-scanner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/core";
import { type ApiProblem, isApiError, unwrap } from "@/lib/api/errors";
import { invalidateShipmentQueries, queryKeys } from "@/lib/api/query-client";
import type { GeoPositionResult } from "@/lib/device/geolocation";
import { validateGln } from "@/lib/gs1/gln";
import { formatSscc } from "@/lib/gs1/sscc";

type DirectoryLocation = components["schemas"]["DirectoryLocation"];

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

      {step === 1 && (
        <Card className="space-y-4">
          <h2 className="text-base font-bold">{t("step1Title")}</h2>
          {scannedSscc && (
            <p className="rounded-xl bg-emerald-50 p-3 font-mono text-xs font-semibold text-emerald-900">
              {formatSscc(scannedSscc)}
            </p>
          )}
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => setScannerMode("SSCC")}
          >
            <QrCode className="size-5" />
            {t("scanSsccButton")}
          </Button>
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold">{t("step2Title")}</h2>
            <p className="text-xs text-slate-500">{t("step2Desc")}</p>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => setScannerMode("GLN")}
          >
            <QrCode className="size-4" />
            {t("scanGlnButton")}
          </Button>

          <div className="flex gap-2">
            <Input
              inputMode="numeric"
              value={glnInput}
              onChange={(e) => {
                setGlnInput(e.target.value.replace(/\D/g, "").slice(0, 13));
                setFacility(null);
              }}
              placeholder={t("glnPlaceholder")}
              className="font-mono"
            />
            <Button
              type="button"
              variant="outline"
              disabled={!glnCheck?.valid || lookingUp}
              onClick={() => void lookupFacility(glnInput)}
            >
              <Search className="size-4" />
              {t("lookupButton")}
            </Button>
          </div>

          {glnCheck && !glnCheck.valid && (
            <p className="text-xs text-red-600">
              {tErrors(`field.${glnCheck.code}`)}
            </p>
          )}

          {facility && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
              <MapPin className="mb-1 inline size-3.5" />{" "}
              {t("facilityPreview", {
                name: facility.name,
                tenant: facility.tenant.legal_name,
                city: facility.city,
              })}
            </div>
          )}

          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(1)}>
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
        <Card className="space-y-4 border-emerald-300 bg-emerald-50 text-center">
          <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-emerald-950">
              {t("successTitle")}
            </h2>
            <p className="text-sm text-emerald-800">{t("successDesc")}</p>
          </div>
          <Link
            href={`/shipments/${id}`}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white"
          >
            {t("viewShipment")}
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
    </div>
  );
}
