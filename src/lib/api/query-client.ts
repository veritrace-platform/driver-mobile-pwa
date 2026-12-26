import type { QueryClient } from "@tanstack/react-query";

export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    me: () => ["auth", "me", {}] as const,
  },
  directory: {
    all: ["directory"] as const,
    location: (gln: string) => ["directory", "location", { gln }] as const,
  },
  shipments: {
    all: ["shipments"] as const,
    list: (
      params: {
        status?: string;
        sscc?: string;
        assigned_to_me?: boolean;
        cursor?: string;
        limit?: number;
      } = {},
    ) => ["shipments", "list", params] as const,
    detail: (shipmentId: string) =>
      ["shipments", "detail", { shipmentId }] as const,
  },
  telemetry: {
    all: ["telemetry"] as const,
    readings: (
      sscc: string,
      params: {
        resolution?: "raw" | "1m" | "15m";
        from?: string;
        to?: string;
      } = {},
    ) => ["telemetry", "readings", { sscc, ...params }] as const,
    shipmentIncidents: (sscc: string) =>
      ["telemetry", "shipmentIncidents", { sscc }] as const,
    incidents: (
      params: {
        state?: "open" | "resolved";
        cursor?: string;
        limit?: number;
      } = {},
    ) => ["telemetry", "incidents", params] as const,
    incidentsSummary: () => ["telemetry", "incidentsSummary", {}] as const,
    warnings: (
      params: {
        state?: "open" | "closed";
        cursor?: string;
        limit?: number;
      } = {},
    ) => ["telemetry", "warnings", params] as const,
    shipmentWarnings: (sscc: string) =>
      ["telemetry", "shipmentWarnings", { sscc }] as const,
    thermalExposure: (sscc: string) =>
      ["telemetry", "thermalExposure", { sscc }] as const,
  },
} as const;

export function invalidateShipmentQueries(
  queryClient: QueryClient,
  shipmentId?: string,
) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.shipments.all });
  if (shipmentId) {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.shipments.detail(shipmentId),
    });
  }
}

export function invalidateIncidentQueries(
  queryClient: QueryClient,
  sscc?: string,
) {
  void queryClient.invalidateQueries({
    queryKey: ["telemetry", "incidents"],
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.telemetry.incidentsSummary(),
  });
  if (sscc) {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.telemetry.shipmentIncidents(sscc),
    });
  }
}

export function invalidateWarningQueries(
  queryClient: QueryClient,
  sscc?: string,
) {
  void queryClient.invalidateQueries({ queryKey: ["telemetry", "warnings"] });
  void queryClient.invalidateQueries({
    queryKey: sscc
      ? queryKeys.telemetry.shipmentWarnings(sscc)
      : ["telemetry", "shipmentWarnings"],
  });
}

export function invalidateThermalExposureQueries(
  queryClient: QueryClient,
  sscc?: string,
) {
  void queryClient.invalidateQueries({
    queryKey: sscc
      ? queryKeys.telemetry.thermalExposure(sscc)
      : ["telemetry", "thermalExposure"],
  });
}
