import { cn } from "@/lib/utils";

export type ShipmentStatus =
  | "CREATED"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "CANCELLED"
  | "RECALLED";

const STATUS_CLASSES: Record<ShipmentStatus, string> = {
  CREATED: "border-blue-200/90 bg-blue-50 text-[#2563EB]",
  IN_TRANSIT: "border-sky-200/90 bg-sky-50 text-sky-800",
  DELIVERED: "border-emerald-200/90 bg-emerald-50 text-emerald-800",
  CANCELLED: "border-slate-200 bg-slate-100 text-slate-600",
  RECALLED: "border-rose-300 bg-rose-50 text-rose-800",
};

const STATUS_DOT_CLASSES: Record<ShipmentStatus, string> = {
  CREATED: "bg-[#2563EB]",
  IN_TRANSIT: "bg-sky-600",
  DELIVERED: "bg-emerald-600",
  CANCELLED: "bg-slate-400",
  RECALLED: "bg-rose-600",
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
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold whitespace-nowrap",
        STATUS_CLASSES[status],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          STATUS_DOT_CLASSES[status],
        )}
      />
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
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold whitespace-nowrap",
        open
          ? "border-rose-200/90 bg-rose-50 text-rose-800"
          : "border-amber-200/90 bg-amber-50 text-amber-800",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          open ? "bg-rose-600" : "bg-amber-600",
        )}
      />
      {label}
    </span>
  );
}
