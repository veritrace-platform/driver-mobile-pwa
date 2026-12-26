import type { components as Core } from "@/lib/api/core";
import type { components as Telemetry } from "@/lib/api/telemetry";
import type { NotificationWarningIssued } from "@/lib/realtime/events";

export type Shipment = Core["schemas"]["Shipment"];
export type Warning = Telemetry["schemas"]["Warning"];
export type ThermalExposure = Telemetry["schemas"]["ThermalExposure"];

const MINUTE_MS = 60_000;

export const tenants = {
  owner: "01900000-0000-7000-8000-000000000001",
  carrier: "01900000-0000-7000-8000-000000000002",
  consignee: "01900000-0000-7000-8000-000000000003",
};

/** An instant relative to now, because the screens show forecasts as a countdown. */
export function minutesFromNow(minutes: number): string {
  return new Date(Date.now() + minutes * MINUTE_MS).toISOString();
}

export function shipment(overrides: Partial<Shipment> = {}): Shipment {
  return {
    id: "01900000-0000-7000-8000-0000000000b1",
    sscc: "089300010000000018",
    status: "IN_TRANSIT",
    quantity: 6,
    lot: {
      id: "01900000-0000-7000-8000-0000000000c1",
      lot_number: "L2026-MILK-01",
      production_date: "2026-12-20",
      expiration_date: "2027-01-03",
    },
    product: {
      gtin: "08930001000018",
      name: "Pasteurized fresh milk 1 L",
      min_temp_celsius: 2,
      max_temp_celsius: 8,
      shelf_life_q10: 3,
    },
    origin: {
      location_id: "01900000-0000-7000-8000-0000000000d1",
      gln: "8930001000025",
      name: "Tan Thuan cold store",
      latitude: 10.7627,
      longitude: 106.7429,
      geo_fence_radius_meters: 300,
    },
    destination: {
      location_id: "01900000-0000-7000-8000-0000000000d2",
      gln: "8934567000017",
      name: "District 7 store hub",
      latitude: 10.7296,
      longitude: 106.7188,
      geo_fence_radius_meters: 250,
    },
    owner_tenant_id: tenants.owner,
    carrier_tenant_id: tenants.carrier,
    consignee_tenant_id: tenants.consignee,
    assigned_driver_id: "01900000-0000-7000-8000-0000000000a1",
    assigned_driver_name: "Tran Van Binh",
    participants: [
      {
        tenant_id: tenants.owner,
        role: "OWNER",
        tenant_code: "SGFRESH",
        legal_name: "Saigon Fresh Foods Joint Stock Company",
      },
      {
        tenant_id: tenants.carrier,
        role: "CARRIER",
        tenant_code: "MEKONG_COLD",
        legal_name: "Mekong Cold Chain Logistics Company Limited",
      },
      {
        tenant_id: tenants.consignee,
        role: "CONSIGNEE",
        tenant_code: "D7MART",
        legal_name: "District 7 Fresh Mart Company Limited",
      },
    ],
    picked_up_at: minutesFromNow(-30),
    delivered_at: null,
    cancelled_at: null,
    recalled_at: null,
    created_at: minutesFromNow(-60),
    updated_at: minutesFromNow(-30),
    ...overrides,
  };
}

/** An open warning that expects 8 °C to be exceeded five minutes from now. */
export function warning(overrides: Partial<Warning> = {}): Warning {
  const goods = shipment();
  return {
    id: "01900000-0000-7000-8000-0000000000e1",
    shipment_id: goods.id,
    sscc: goods.sscc,
    device_id: "SENSOR-1",
    issued_at: minutesFromNow(0),
    bound: "MAX",
    bound_celsius: 8,
    temperature_celsius: 6.2,
    slope_celsius_per_minute: 0.36,
    predicted_excursion_at: minutesFromNow(5),
    door_open: false,
    closed_at: null,
    outcome: null,
    incident_id: null,
    lead_time_seconds: null,
    product_name: goods.product.name,
    gtin: goods.product.gtin,
    lot_number: goods.lot.lot_number,
    ...overrides,
  };
}

/** The notification that announces a warning. */
export function warningIssued(source: Warning): NotificationWarningIssued {
  return {
    warning_id: source.id,
    shipment_id: source.shipment_id,
    sscc: source.sscc,
    device_id: source.device_id,
    issued_at: source.issued_at,
    bound: source.bound,
    bound_celsius: source.bound_celsius,
    temperature_celsius: source.temperature_celsius,
    slope_celsius_per_minute: source.slope_celsius_per_minute,
    predicted_excursion_at: source.predicted_excursion_at,
    door_open: source.door_open,
    product_name: source.product_name,
    gtin: source.gtin,
  };
}

/** The journey of goods that spent almost four hours above 8 °C and lost 12 hours of shelf life. */
export function reducedExposure(): ThermalExposure {
  return {
    sscc: shipment().sscc,
    assessed_at: minutesFromNow(0),
    monitoring_ended: false,
    min_temp_celsius: 2,
    max_temp_celsius: 8,
    reading_count: 3120,
    first_reading_at: minutesFromNow(-260),
    last_reading_at: minutesFromNow(0),
    covered_seconds: 15_595,
    uncovered_seconds: 0,
    mean_temperature_celsius: 18.69,
    mean_kinetic_temperature_celsius: 20.07,
    lowest_temperature_celsius: 4.18,
    highest_temperature_celsius: 22.53,
    time_above_max_seconds: 13_715,
    time_below_min_seconds: 0,
    degree_minutes_above_max: 2860.79,
    degree_minutes_below_min: 0,
    shelf_life: {
      shelf_life_q10: 3,
      production_date: "2026-12-20",
      label_expiration_date: "2027-01-03",
      estimated_expiration_date: "2027-01-02",
      shelf_life_loss_hours: 12.08,
      shelf_life_loss_percent: 3.36,
      remaining_shelf_life_hours: 200.5,
      status: "REDUCED",
    },
  };
}

/** Half an hour of readings, five seconds apart, that end at the given temperature. */
export function readings(
  endCelsius: number,
): Telemetry["schemas"]["ReadingSeries"] {
  const count = 360;
  const goods = shipment();
  return {
    sscc: goods.sscc,
    resolution: "raw",
    from: minutesFromNow(-30),
    to: minutesFromNow(0),
    items: Array.from({ length: count }, (_, index) => {
      const progress = (index + 1) / count;
      return {
        recorded_at: minutesFromNow((progress - 1) * 30),
        device_id: "SENSOR-1",
        temperature_celsius: 5 + (endCelsius - 5) * progress,
        humidity_percent: 70,
        door_open: null,
        latitude: 10.7627 - 0.0331 * progress,
        longitude: 106.7429 - 0.0241 * progress,
      };
    }),
  };
}
