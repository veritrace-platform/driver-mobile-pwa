import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-bold transition-[background-color,border-color,color,opacity,box-shadow] duration-150 active:opacity-90 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-[#0F172A] text-white shadow-xs hover:bg-[#1E293B] active:bg-slate-950",
        primary:
          "bg-[#2563EB] text-white shadow-xs hover:bg-blue-700 active:bg-blue-800",
        destructive:
          "bg-rose-600 text-white shadow-xs hover:bg-rose-700 active:bg-rose-800",
        outline:
          "border border-slate-200/90 bg-white text-slate-800 shadow-2xs hover:bg-slate-50 active:bg-slate-100",
        subtle:
          "border border-blue-200/80 bg-blue-50/80 text-[#2563EB] hover:bg-blue-100/70",
        ghost: "text-slate-700 hover:bg-slate-100 active:bg-slate-200/70",
      },
      size: {
        default: "h-12 px-4 py-2.5",
        sm: "min-h-11 h-11 px-3.5 text-xs",
        lg: "h-13 px-6 text-base",
        icon: "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export function Button({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return (
    <button
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
