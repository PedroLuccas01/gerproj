"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CashMonthlyPanel } from "@/components/cash/CashMonthlyPanel";
import { CashSettingsPanel } from "@/components/cash/CashSettingsPanel";
import { CashTransactionsPanel } from "@/components/cash/CashTransactionsPanel";
import { cn } from "@/components/ui";
import type { CashState } from "@/lib/cash-types";

const TABS = [
  { id: "lancamentos", label: "Lançamentos" },
  { id: "resumo", label: "Resumo mensal" },
  { id: "configuracoes", label: "Configurações" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function CashPageClient() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabId | null) ?? "lancamentos";
  const [tab, setTab] = useState<TabId>(
    TABS.some((item) => item.id === initialTab) ? initialTab : "lancamentos",
  );
  const [state, setState] = useState<CashState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/cash");
      if (!response.ok) throw new Error((await response.json()).error ?? "Falha ao carregar caixa");
      setState((await response.json()) as CashState);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar caixa");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url.toString());
  }, [tab]);

  if (loading && !state) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-6 text-sm text-muted">
        Carregando controle de caixa...
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-6 text-sm text-red-600">
        {error ?? "Não foi possível carregar o caixa."}
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-navy">Controle de caixa</h1>
          <p className="mt-1 text-sm text-muted">
            Lançamentos, resumo mensal e importação da planilha Excel.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-line-subtle pb-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "rounded-t-lg px-4 py-2 text-sm font-medium transition",
              tab === item.id
                ? "bg-surface text-ink shadow-sm"
                : "text-muted hover:bg-hover hover:text-ink",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "lancamentos" ? (
        <CashTransactionsPanel state={state} onRefresh={load} />
      ) : tab === "resumo" ? (
        <CashMonthlyPanel openingBalance={state.settings.openingBalance} />
      ) : (
        <CashSettingsPanel state={state} onRefresh={load} />
      )}
    </div>
  );
}
