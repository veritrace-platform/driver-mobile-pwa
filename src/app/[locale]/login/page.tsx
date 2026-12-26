"use client";

import {
  Download,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
  ThermometerSnowflake,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { ProblemBanner } from "@/components/problem-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { usePathname, useRouter } from "@/i18n/navigation";
import { type ApiProblem, parseProblem } from "@/lib/api/errors";
import { accessSessionSchema, setAccessSession } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function LoginPage() {
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations("login");
  const baseId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [installEvent, setInstallEvent] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    function handleBeforeInstall(event: Event) {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProblem(null);
    setSubmitting(true);

    try {
      const response = await fetch("/bff/session/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const json: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setProblem(parseProblem(json, response));
        return;
      }

      const parsed = accessSessionSchema.safeParse(json);
      if (!parsed.success) {
        setProblem(parseProblem(json, response));
        return;
      }

      setAccessSession(parsed.data);
      const role = parsed.data.user.role;
      if (role === "DRIVER") {
        router.replace("/");
      } else {
        router.replace("/receive");
      }
    } catch {
      setProblem({
        type: "about:blank",
        title: "Service Unavailable",
        status: 503,
        code: "SERVICE_UNAVAILABLE",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F8FAFC] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {/* Language Switcher Top Bar */}
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-[11px] font-bold text-slate-600 shadow-2xs">
          <ShieldCheck className="size-3.5 text-[#2563EB]" aria-hidden="true" />
          {t("appTag")}
        </span>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          {(["vi", "en"] as const).map((targetLocale) => (
            <button
              key={targetLocale}
              type="button"
              onClick={() => router.replace(pathname, { locale: targetLocale })}
              className={cn(
                "min-h-9 min-w-10 rounded-lg px-2.5 font-mono text-xs font-bold transition-colors",
                locale === targetLocale
                  ? "bg-[#0F172A] text-white"
                  : "text-slate-600 hover:bg-slate-100",
              )}
            >
              {targetLocale.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Main Centered Auth Content */}
      <div className="my-auto space-y-5 py-6">
        {/* Dark Brand Header Card */}
        <div className="rounded-2xl bg-[#0F172A] p-5 text-white shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white shadow-xs">
              <ThermometerSnowflake className="size-6" aria-hidden="true" />
            </div>
            <div>
              <span className="font-mono text-[10px] font-bold tracking-widest text-blue-400 uppercase">
                {t("kicker")}
              </span>
              <h1 className="mt-0.5 text-xl font-extrabold tracking-tight text-white">
                {t("title")}
              </h1>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed font-medium text-slate-300">
            {t("subtitle")}
          </p>
        </div>

        {/* Sign-in Form Card */}
        <Card className="p-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <ProblemBanner problem={problem} />

            <div className="space-y-1.5">
              <label
                htmlFor={`${baseId}-email`}
                className="block text-xs font-bold text-slate-700"
              >
                {t("email")}
              </label>
              <Input
                id={`${baseId}-email`}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="driver@mekongcold.example"
                className="font-mono text-sm"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={`${baseId}-password`}
                className="block text-xs font-bold text-slate-700"
              >
                {t("password")}
              </label>
              <div className="relative">
                <Input
                  id={`${baseId}-password`}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-12"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-pressed={showPassword}
                  aria-label={
                    showPassword ? t("hidePassword") : t("showPassword")
                  }
                  className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {showPassword ? (
                    <EyeOff className="size-4.5" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={submitting}
            >
              <LogIn className="size-4.5" aria-hidden="true" />
              {submitting ? t("submitting") : t("submit")}
            </Button>
          </form>
        </Card>

        {installEvent && (
          <Card className="border-blue-200/90 bg-blue-50/80 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-extrabold text-slate-900">
                  {t("installTitle")}
                </p>
                <p className="text-xs font-medium text-slate-600">
                  {t("installDesc")}
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  void installEvent.prompt().then(() => setInstallEvent(null));
                }}
              >
                <Download className="size-4" aria-hidden="true" />
                {t("installButton")}
              </Button>
            </div>
          </Card>
        )}
      </div>

      <p className="text-center font-mono text-[11px] font-medium text-slate-400">
        {t("footer")}
      </p>
    </div>
  );
}
