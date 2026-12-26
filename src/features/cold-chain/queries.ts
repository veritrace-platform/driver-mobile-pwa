import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { queryKeys } from "@/lib/api/query-client";

const EXPOSURE_REFRESH_MS = 60_000;

/** Open warnings of every shipment the user can see: the bell and the shipment cards share it. */
export function useOpenWarningsQuery(enabled: boolean) {
  return useWarningsQuery({ state: "open", limit: 100 }, enabled);
}

export function useWarningsQuery(
  filters: { state?: "open" | "closed"; limit?: number },
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.telemetry.warnings(filters),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/telemetry/warnings", {
          params: { query: filters },
        }),
      ),
    enabled,
  });
}

export function useShipmentWarningsQuery(
  sscc: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.telemetry.shipmentWarnings(sscc ?? ""),
    queryFn: async () =>
      unwrap(
        await apiClient.GET("/api/v1/telemetry/shipments/{sscc}/warnings", {
          params: { path: { sscc: sscc ?? "" }, query: { limit: 20 } },
        }),
      ),
    enabled: Boolean(sscc) && enabled,
  });
}

/** The figures change with every reading, so they are read again each minute until monitoring ends. */
export function useThermalExposureQuery(
  sscc: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.telemetry.thermalExposure(sscc ?? ""),
    queryFn: async () =>
      unwrap(
        await apiClient.GET(
          "/api/v1/telemetry/shipments/{sscc}/thermal-exposure",
          { params: { path: { sscc: sscc ?? "" } } },
        ),
      ),
    enabled: Boolean(sscc) && enabled,
    refetchInterval: (query) =>
      query.state.data?.monitoring_ended === false
        ? EXPOSURE_REFRESH_MS
        : false,
  });
}
