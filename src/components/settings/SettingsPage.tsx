"use client";

import { Check, Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/components/ui";
import { SHIFT_EXIT_OPTIONS, type AppSettings, type ShiftExitMode } from "@/lib/app-settings-shared";

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loadError, setLoadError] = useState("");
  const [save, setSave] = useState<SaveState>({ kind: "idle" });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings")
      .then(async (response) => {
        const data = (await response.json()) as AppSettings & { error?: string };
        if (!response.ok) throw new Error(data.error || "Não foi possível carregar as configurações.");
        if (!cancelled) setSettings({ shiftExitMode: data.shiftExitMode });
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Não foi possível carregar as configurações.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function chooseShiftExitMode(mode: ShiftExitMode) {
    if (!settings || settings.shiftExitMode === mode || save.kind === "saving") return;
    const previous = settings;
    setSettings({ ...settings, shiftExitMode: mode });
    setSave({ kind: "saving" });
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shiftExitMode: mode }),
      });
      const data = (await response.json()) as AppSettings & { error?: string };
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar.");
      setSettings({ shiftExitMode: data.shiftExitMode });
      setSave({ kind: "saved" });
    } catch (err) {
      setSettings(previous);
      setSave({ kind: "error", message: err instanceof Error ? err.message : "Não foi possível salvar." });
    }
  }

  return (
    <div className="page-shell min-h-0 flex-1">
      <div>
        <h1 className="text-xl font-semibold text-navy sm:text-2xl">Configuração</h1>
        <p className="mt-1 text-sm text-muted">Regras gerais do sistema, organizadas por assunto.</p>
      </div>

      {loadError ? (
        <p className="text-sm text-red-600 dark:text-red-400">{loadError}</p>
      ) : !settings ? (
        <p className="text-sm text-muted">Carregando configurações...</p>
      ) : (
        <section className="max-w-3xl rounded-xl border border-line bg-surface">
          <header className="flex items-start gap-3 border-b border-line-subtle px-4 py-4 sm:px-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
              <Clock className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-navy">Jornada de trabalho</h2>
              <p className="text-sm text-muted">
                O que acontece com a jornada em andamento quando o colaborador sai do raio da empresa (detectado pelo
                app no celular).
              </p>
            </div>
            <SaveStatus state={save} />
          </header>
          <div role="radiogroup" aria-label="Ao sair do raio da empresa" className="space-y-2 p-4 sm:p-5">
            {SHIFT_EXIT_OPTIONS.map((option) => {
              const selected = settings.shiftExitMode === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={save.kind === "saving"}
                  onClick={() => void chooseShiftExitMode(option.value)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left transition disabled:cursor-wait",
                    selected
                      ? "border-blue-500 bg-blue-50/60 dark:border-blue-400 dark:bg-blue-950/30"
                      : "border-line hover:bg-hover",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                      selected ? "border-blue-600 bg-blue-600 dark:border-blue-400 dark:bg-blue-400" : "border-line",
                    )}
                  >
                    {selected ? <span className="h-1.5 w-1.5 rounded-full bg-white dark:bg-surface" /> : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{option.title}</span>
                    <span className="mt-0.5 block text-xs text-muted">{option.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  if (state.kind === "saving") return <span className="shrink-0 text-xs text-muted">Salvando...</span>;
  if (state.kind === "saved") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
        <Check className="h-3.5 w-3.5" />
        Salvo
      </span>
    );
  }
  if (state.kind === "error") {
    return <span className="max-w-[45%] shrink-0 text-right text-xs text-red-600 dark:text-red-400">{state.message}</span>;
  }
  return null;
}
