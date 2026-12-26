"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  QrCode,
  Search,
  Thermometer,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { LocationStep } from "@/components/location/location-step";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import { BarcodeScanner } from "@/components/scanner/barcode-scanner";
import { BreachStateBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { WizardStepper } from "@/components/ui/wizard-stepper";
import { ShelfLifeCard, useThermalExposureQuery } from "@/features/cold-chain";
import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/core";
import { type ApiProblem, isApiError, unwrap } from "@/lib/api/errors";
import { invalidateShipmentQueries } from "@/lib/api/query-client";
import type { components as TelemetryComponents } from "@/lib/api/telemetry";
import type { GeoPositionResult } from "@/lib/device/geolocation";
import { formatSscc, validateSscc } from "@/lib/gs1/sscc";
import { formatQuantity, formatTemperature } from "@/utils/format";

type Shipment = components["schemas"]["Shipment"];
type Incident = TelemetryComponents["schemas"]["Incident"];

const RECEIVE_STEPS = [
  { step: 1, label: "SSCC" },
  { step: 2, label: "QC & GPS" },
  { step: 3, label: "DONE" },
] as const;

export default function DockReceivePage() {
  const { user, isOnline } = usePwaSession();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const t = useTranslations("receive");
  const tStatus = useTranslations("status");
  const tErrors = useTranslations("errors");
  const ssccInputId = useId();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [ssccInput, setSsccInput] = useState("");
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const exposureQuery = useThermalExposureQuery(
    shipment?.sscc,
    isOnline && step === 2,
  );

  const deliveryMutation = useMutation({
    mutationFn: async ({
      shipmentId,
      sscc,
      position,
    }: {
      shipmentId: string;
      sscc: string;
      position: GeoPositionResult;
    }) =>
      unwrap(
        await apiClient.POST("/api/v1/shipments/{shipment_id}/delivery", {
          params: { path: { shipment_id: shipmentId } },
          body: { sscc, position },
        }),
      ),
    onSuccess: (updated) => {
      setShipment(updated);
      invalidateShipmentQueries(queryClient, updated.id);
      setStep(3);
    },
  });

  async function lookupShipmentBySscc(sscc: string) {
    setProblem(null);
    setLookupError(null);
    setLookingUp(true);

    try {
      const page = await unwrap(
        await apiClient.GET("/api/v1/shipments", {
          params: { query: { sscc, limit: 1 } },
        }),
      );

      const found = page.items[0];
      if (!found) {
        setProblem({
          type: "about:blank",
          title: "Not Found",
          status: 404,
          code: "NOT_FOUND",
        });
        return;
      }

      if (user && found.consignee_tenant_id !== user.tenant.id) {
        setLookupError(t("notConsignee"));
        return;
      }

      if (found.status !== "IN_TRANSIT") {
        setLookupError(t("notInTransit", { status: tStatus(found.status) }));
        return;
      }

      const incPage = await unwrap(
        await apiClient.GET("/api/v1/telemetry/shipments/{sscc}/incidents", {
          params: { path: { sscc }, query: { limit: 50 } },
        }),
      ).catch(() => ({ items: [] as Incident[] }));

      setShipment(found);
      setIncidents(incPage.items);
      setStep(2);
    } catch (error) {
      if (isApiError(error)) {
        setProblem(error.problem);
      }
    } finally {
      setLookingUp(false);
    }
  }

  async function handleConfirmDelivery(position: GeoPositionResult) {
    if (!shipment) return;
    setProblem(null);
    try {
      await deliveryMutation.mutateAsync({
        shipmentId: shipment.id,
        sscc: shipment.sscc,
        position,
      });
    } catch (error) {
      if (isApiError(error)) {
        setProblem(error.problem);
      }
    }
  }

  const ssccCheck = ssccInput.length > 0 ? validateSscc(ssccInput) : null;

  return (
    <section className="space-y-4">
      <div>
        <span className="font-mono text-[10px] font-bold tracking-widest text-[#2563EB] uppercase">
          {t("kicker")}
        </span>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
          {t("title")}
        </h1>
        <p className="mt-0.5 text-xs font-medium text-slate-500">
          {t("subtitle")}
        </p>
      </div>

      <WizardStepper
        steps={RECEIVE_STEPS}
        currentStep={step === 3 ? 4 : step}
      />

      <ProblemBanner problem={problem} />

      {lookupError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-bold text-amber-950"
        >
          <AlertTriangle
            className="mt-0.5 size-5 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <span>{lookupError}</span>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3.5">
          {/* Dark Dock Scanner Hero Card */}
          <div className="space-y-4 rounded-2xl bg-[#0F172A] p-5 text-white shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white">
                <QrCode className="size-6" aria-hidden="true" />
              </div>
              <div>
                <span className="font-mono text-[10px] font-bold tracking-widest text-blue-400 uppercase">
                  {t("scanTag")}
                </span>
                <p className="text-sm font-extrabold text-white">
                  {t("scanButton")}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={!isOnline}
              onClick={() => setScannerOpen(true)}
            >
              <QrCode className="size-5" aria-hidden="true" />
              {t("scanButton")}
            </Button>
          </div>

          {/* Manual SSCC Lookup Card */}
          <Card className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor={ssccInputId} className="font-bold text-slate-700">
                {t("orManual")}
              </label>
              <span className="font-mono text-[11px] font-bold text-slate-500">
                {ssccInput.length}/18
              </span>
            </div>

            <div className="flex gap-2">
              <Input
                id={ssccInputId}
                inputMode="numeric"
                value={ssccInput}
                onChange={(e) =>
                  setSsccInput(e.target.value.replace(/\D/g, "").slice(0, 18))
                }
                placeholder="089300010000000012"
                className="font-mono text-sm font-bold tracking-wider"
              />
              <Button
                type="button"
                variant="outline"
                disabled={!isOnline || !ssccCheck?.valid || lookingUp}
                onClick={() => void lookupShipmentBySscc(ssccInput)}
              >
                <Search className="size-4" aria-hidden="true" />
                {t("lookupButton")}
              </Button>
            </div>
            {ssccCheck && !ssccCheck.valid && (
              <p className="text-xs font-semibold text-rose-600">
                {tErrors(`field.${ssccCheck.code}`)}
              </p>
            )}
          </Card>
        </div>
      )}

      {step === 2 && shipment && (
        <div className="space-y-4">
          {/* Dark Pallet Summary Card */}
          <div className="rounded-2xl bg-[#0F172A] p-4 text-white shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-white">
                {t("summaryTitle")}
              </h2>
              <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-xs font-bold text-blue-300">
                {formatSscc(shipment.sscc)}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-white/5 p-3 text-xs">
              <div>
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  {t("product")}
                </p>
                <p className="mt-0.5 truncate font-bold text-white">
                  {shipment.product.name}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  {t("lot")}
                </p>
                <p className="mt-0.5 truncate font-mono font-bold text-white">
                  {shipment.lot.lot_number}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  {t("quantity")}
                </p>
                <p className="mt-0.5 font-mono font-bold text-slate-200">
                  {formatQuantity(shipment.quantity, locale)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  {t("origin")}
                </p>
                <p className="mt-0.5 truncate font-bold text-slate-200">
                  {shipment.origin.name}
                </p>
              </div>
            </div>
          </div>

          {/* Cold-Chain Incident Inspection Card */}
          <Card className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <AlertTriangle
                className="size-4 text-amber-600"
                aria-hidden="true"
              />
              {t("incidentsTitle", { count: incidents.length })}
            </h3>
            {incidents.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">
                <CheckCircle2
                  className="size-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>{t("noIncidents")}</span>
              </div>
            ) : (
              <div className="space-y-2">
                {incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs"
                  >
                    <BreachStateBadge
                      open={inc.ended_at === null}
                      label={
                        inc.ended_at === null
                          ? tStatus("BREACH_OPEN")
                          : tStatus("BREACH_RESOLVED")
                      }
                    />
                    <span className="inline-flex items-center gap-1 font-mono font-extrabold text-rose-700">
                      <Thermometer className="size-3.5" aria-hidden="true" />
                      {formatTemperature(
                        inc.extreme_temperature_celsius,
                        locale,
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <ShelfLifeCard exposure={exposureQuery.data} />

          <LocationStep
            submitLabel={t("confirmDelivery")}
            submitting={deliveryMutation.isPending}
            disabled={!isOnline}
            onBack={() => {
              setShipment(null);
              setStep(1);
            }}
            onConfirm={(pos) => void handleConfirmDelivery(pos)}
          />
        </div>
      )}

      {step === 3 && shipment && (
        <Card className="space-y-4 border-emerald-300 bg-emerald-50/90 p-6 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
            <CheckCircle2 className="size-8" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-emerald-950">
              {t("successTitle")}
            </h2>
            <p className="text-sm font-medium text-emerald-900">
              {t("successDesc", { sscc: formatSscc(shipment.sscc) })}
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => {
              setShipment(null);
              setSsccInput("");
              setIncidents([]);
              setStep(1);
            }}
          >
            <PackageCheck className="size-5" aria-hidden="true" />
            {t("scanAnother")}
          </Button>
        </Card>
      )}

      {scannerOpen && (
        <BarcodeScanner
          mode="SSCC"
          onDetected={(code) => {
            setSsccInput(code);
            setScannerOpen(false);
            void lookupShipmentBySscc(code);
          }}
          onCancel={() => setScannerOpen(false)}
        />
      )}
    </section>
  );
}
