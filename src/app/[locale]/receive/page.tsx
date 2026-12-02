"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  QrCode,
  Search,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { LocationStep } from "@/components/location/location-step";
import { ProblemBanner } from "@/components/problem-banner";
import { usePwaSession } from "@/components/pwa-shell";
import { BarcodeScanner } from "@/components/scanner/barcode-scanner";
import { BreachStateBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

export default function DockReceivePage() {
  const { user, isOnline } = usePwaSession();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const t = useTranslations("receive");
  const tStatus = useTranslations("status");
  const tErrors = useTranslations("errors");

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [ssccInput, setSsccInput] = useState("");
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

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
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">{t("title")}</h1>
        <p className="text-xs text-slate-500">{t("subtitle")}</p>
      </div>

      <ProblemBanner problem={problem} />

      {lookupError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm font-medium text-amber-900"
        >
          {lookupError}
        </div>
      )}

      {step === 1 && (
        <Card className="space-y-4">
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={!isOnline}
            onClick={() => setScannerOpen(true)}
          >
            <QrCode className="size-5" />
            {t("scanButton")}
          </Button>

          <div className="space-y-2 border-t pt-3">
            <p className="text-xs font-semibold text-slate-500">
              {t("orManual")}
            </p>
            <div className="flex gap-2">
              <Input
                inputMode="numeric"
                value={ssccInput}
                onChange={(e) =>
                  setSsccInput(e.target.value.replace(/\D/g, "").slice(0, 18))
                }
                placeholder="089300010000000012"
                className="font-mono"
              />
              <Button
                type="button"
                variant="outline"
                disabled={!isOnline || !ssccCheck?.valid || lookingUp}
                onClick={() => void lookupShipmentBySscc(ssccInput)}
              >
                <Search className="size-4" />
                {t("lookupButton")}
              </Button>
            </div>
            {ssccCheck && !ssccCheck.valid && (
              <p className="text-xs text-red-600">
                {tErrors(`field.${ssccCheck.code}`)}
              </p>
            )}
          </div>
        </Card>
      )}

      {step === 2 && shipment && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">{t("summaryTitle")}</h2>
              <span className="font-mono text-xs font-semibold text-slate-600">
                {formatSscc(shipment.sscc)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-500">{t("product")}</p>
                <p className="font-semibold">{shipment.product.name}</p>
              </div>
              <div>
                <p className="text-slate-500">{t("lot")}</p>
                <p className="font-mono font-semibold">
                  {shipment.lot.lot_number}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{t("quantity")}</p>
                <p className="font-mono font-semibold">
                  {formatQuantity(shipment.quantity, locale)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{t("origin")}</p>
                <p className="font-semibold">{shipment.origin.name}</p>
              </div>
            </div>
          </Card>

          <Card className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <AlertTriangle className="size-4 text-amber-600" />
              {t("incidentsTitle", { count: incidents.length })}
            </h3>
            {incidents.length === 0 ? (
              <p className="text-xs text-emerald-700">{t("noIncidents")}</p>
            ) : (
              <div className="space-y-2">
                {incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs"
                  >
                    <BreachStateBadge
                      open={inc.ended_at === null}
                      label={
                        inc.ended_at === null
                          ? tStatus("BREACH_OPEN")
                          : tStatus("BREACH_RESOLVED")
                      }
                    />
                    <span className="font-mono font-bold text-red-700">
                      {formatTemperature(inc.extreme_temperature_celsius)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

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
        <Card className="space-y-4 border-emerald-300 bg-emerald-50 text-center">
          <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-emerald-950">
              {t("successTitle")}
            </h2>
            <p className="text-sm text-emerald-800">
              {t("successDesc", { sscc: formatSscc(shipment.sscc) })}
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            className="w-full"
            onClick={() => {
              setShipment(null);
              setSsccInput("");
              setIncidents([]);
              setStep(1);
            }}
          >
            <PackageCheck className="size-4" />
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
    </div>
  );
}
