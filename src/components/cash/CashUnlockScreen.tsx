"use client";

import { useState, type FormEvent } from "react";
import { cn } from "@/components/ui";
import { useFeedback } from "@/lib/feedback";

export function CashUnlockScreen({
  userName,
  onUnlocked,
}: {
  userName: string;
  onUnlocked: () => void;
}) {
  const { notify } = useFeedback();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password || submitting) return;
    setSubmitting(true);
    try {
      const response = await fetch("/api/cash/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Não foi possível confirmar a senha");
      setPassword("");
      onUnlocked();
    } catch (error) {
      notify({
        type: "error",
        title: "Acesso negado",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-page p-6">
      <div className="w-full max-w-[380px] rounded-2xl border border-line bg-surface px-8 py-10 shadow-[0_12px_40px_rgba(15,23,42,0.08)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
        <h1 className="text-center text-[28px] font-semibold tracking-tight text-navy">
          Controle de caixa
        </h1>
        <p className="mt-3 text-center text-sm leading-6 text-muted">
          Olá, <span className="font-semibold text-ink">{userName}</span>. Digite sua senha de login
          para acessar esta área.
        </p>

        <form className="mt-8 space-y-4" onSubmit={(event) => void submit(event)}>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Senha da sua conta"
            autoComplete="current-password"
            autoFocus
            className="w-full rounded-xl border border-line bg-control px-4 py-3 text-sm text-ink outline-none transition placeholder:text-faint focus:border-brand focus:ring-2 focus:ring-focus"
          />
          <button
            type="submit"
            disabled={submitting || !password}
            className={cn(
              "flex w-full items-center justify-center rounded-xl py-3 text-sm font-semibold text-white transition",
              password && !submitting
                ? "bg-brand hover:bg-[#1d4ed8] dark:hover:bg-blue-500"
                : "bg-[#8fa8f5] opacity-90",
              submitting && "cursor-wait opacity-70",
            )}
          >
            {submitting ? "Verificando..." : "Acessar caixa"}
          </button>
        </form>
      </div>
    </div>
  );
}
