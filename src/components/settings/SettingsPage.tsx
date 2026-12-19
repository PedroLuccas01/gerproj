"use client";

import { useEffect, useState } from "react";
import { SHIFT_EXIT_OPTIONS, type AppSettings, type ShiftExitMode } from "@/lib/app-settings-shared";

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings")
      .then(async (response) => {
        const data = (await response.json()) as AppSettings & { error?: string };
        if (!response.ok) throw new Error(data.error || "Não foi possível carregar as configurações.");
        if (!cancelled) setSettings({ shiftExitMode: data.shiftExitMode });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setMessage({
            text: err instanceof Error ? err.message : "Não foi possível carregar as configurações.",
            error: true,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function chooseShiftExitMode(mode: ShiftExitMode) {
    if (!settings || settings.shiftExitMode === mode || saving) return;
    const previous = settings;
    setSettings({ ...settings, shiftExitMode: mode });
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shiftExitMode: mode }),
      });
      const data = (await response.json()) as AppSettings & { error?: string };
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar.");
      setSettings({ shiftExitMode: data.shiftExitMode });
      setMessage({ text: "Configuração salva.", error: false });
    } catch (err) {
      setSettings(previous);
      setMessage({ text: err instanceof Error ? err.message : "Não foi possível salvar.", error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-shell min-h-0 flex-1">
      <h1 className="text-xl font-semibold text-navy sm:text-2xl">Configuração</h1>

      {!settings && !message ? <p className="text-sm text-muted">Carregando...</p> : null}

      {settings ? (
        <fieldset className="max-w-xl rounded-md border border-line px-4 pb-4 pt-1">
          <legend className="px-2 text-sm text-ink">Jornada de trabalho</legend>
          <div className="space-y-2.5 pt-2">
            {SHIFT_EXIT_OPTIONS.map((option) => (
              <label key={option.value} className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                <input
                  type="radio"
                  name="shiftExitMode"
                  value={option.value}
                  checked={settings.shiftExitMode === option.value}
                  disabled={saving}
                  onChange={() => void chooseShiftExitMode(option.value)}
                  className="h-4 w-4 accent-blue-600"
                />
                {option.title}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {message ? (
        <p className={message.error ? "text-sm text-red-600 dark:text-red-400" : "text-sm text-muted"}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
