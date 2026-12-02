import type * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "flex min-h-12 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 text-base font-medium text-slate-900 shadow-2xs transition-colors outline-none placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:ring-3 focus:ring-[#2563EB]/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500",
        className,
      )}
      {...props}
    />
  );
}
