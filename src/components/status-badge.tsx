import { cn } from "@/lib/utils";

export type ShipmentStatus =
  | "CREATED"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "CANCELLED"
  | "RECALLED";

const STATUS_CLASSES: Record<ShipmentStatus, string> = {
  CREATED: "border-neutral-300 bg-neutral-100 text-neutral-800",
  IN_TRANSIT: "border-blue-300 bg-blue-50 text-blue-800",
  DELIVERED: "border-emerald-300 bg-emerald-50 text-emerald-800",
  CANCELLED: "border-neutral-200 bg-neutral-50 text-neutral-500",
  RECALLED: "border-red-300 bg-red-100 text-red-900",
};

export function ShipmentStatusBadge({
  status,
  label,
  className,
}: {
  status: ShipmentStatus;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        STATUS_CLASSES[status],
        className,
      )}
    >
      {label}
    </span>
  );
}

export function BreachStateBadge({
  open,
  label,
  className,
}: {
  open: boolean;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        open
          ? "border-red-300 bg-red-100 text-red-900"
          : "border-amber-300 bg-amber-50 text-amber-900",
        className,
      )}
    >
      {label}
    </span>
  );
}

