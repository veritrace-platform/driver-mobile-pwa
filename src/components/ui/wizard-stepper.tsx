import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export interface WizardStepItem {
  step: number;
  label: string;
}

export function WizardStepper({
  steps,
  currentStep,
}: {
  steps: readonly WizardStepItem[];
  currentStep: number;
}) {
  const t = useTranslations("app");
  return (
    <ol
      aria-label={t("progress")}
      className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-xs"
    >
      {steps.map((item) => {
        const isDone = currentStep > item.step;
        const isCurrent = currentStep === item.step;
        return (
          <li
            key={item.step}
            aria-current={isCurrent ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-xl px-2.5 py-2 transition-colors",
              isCurrent
                ? "bg-[#0F172A] text-white shadow-2xs"
                : isDone
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-slate-50 text-slate-500",
            )}
          >
            <span
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-extrabold",
                isCurrent
                  ? "bg-[#2563EB] text-white"
                  : isDone
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-600",
              )}
            >
              {isDone ? (
                <Check className="size-3" aria-hidden="true" />
              ) : (
                item.step
              )}
            </span>
            <span className="truncate text-[11px] font-bold">{item.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
