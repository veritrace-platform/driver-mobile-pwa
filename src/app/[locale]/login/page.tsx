"use client";

import { Download, LogIn } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { ProblemBanner } from "@/components/problem-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { type ApiProblem, parseProblem } from "@/lib/api/errors";
import { accessSessionSchema, setAccessSession } from "@/lib/auth/session";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function LoginPage() {
  const router = useRouter();
  const t = useTranslations("login");
  const baseId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-4">
      <div className="space-y-1 text-center">
        <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-slate-900 text-lg font-extrabold text-white">
          VT
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {t("title")}
        </h1>
        <p className="text-sm text-slate-500">{t("subtitle")}</p>
      </div>

      <Card className="p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <ProblemBanner problem={problem} />

          <div className="space-y-1.5">
            <label
              htmlFor={`${baseId}-email`}
              className="text-xs font-semibold text-slate-700"
            >
              {t("email")}
            </label>
            <Input
              id={`${baseId}-email`}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="driver@mekongcold.example"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`${baseId}-password`}
              className="text-xs font-semibold text-slate-700"
            >
              {t("password")}
            </label>
            <Input
              id={`${baseId}-password`}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting}
          >
            <LogIn className="size-4" />
            {submitting ? t("submitting") : t("submit")}
          </Button>
        </form>
      </Card>

      {installEvent && (
        <Card className="border-blue-200 bg-blue-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-blue-950">
                {t("installTitle")}
              </p>
              <p className="text-xs text-blue-800">{t("installDesc")}</p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                void installEvent.prompt().then(() => setInstallEvent(null));
              }}
            >
              <Download className="size-4" />
              {t("installButton")}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

