"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CashMonthlyPanel } from "@/components/cash/CashMonthlyPanel";
import { CashSettingsPanel } from "@/components/cash/CashSettingsPanel";
import { CashTransactionsPanel } from "@/components/cash/CashTransactionsPanel";
import { CashUnlockScreen } from "@/components/cash/CashUnlockScreen";
import { cn } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import type { CashState } from "@/lib/cash-types";

const TABS = [
  { id: "lancamentos", label: "Lançamentos" },
  { id: "resumo", label: "Resumo mensal" },
  { id: "configuracoes", label: "Configurações" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function CashPageClient() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabId | null) ?? "lancamentos";
  const [tab, setTab] = useState<TabId>(
    TABS.some((item) => item.id === initialTab) ? initialTab : "lancamentos",
  );
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [state, setState] = useState<CashState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkUnlock = useCallback(async () => {
    const response = await fetch("/api/cash/unlock");
    if (!response.ok) return false;
    const body = (await response.json()) as { unlocked?: boolean };
    return Boolean(body.unlocked);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/cash");
      const body = (await response.json()) as CashState & { error?: string; code?: string };
      if (response.status === 403 && body.code === "CASH_LOCKED") {
        setUnlocked(false);
        return;
      }
      if (!response.ok) throw new Error(body.error ?? "Falha ao carregar caixa");
      setState(body);
      setUnlocked(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar caixa");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const ok = await checkUnlock();
      if (ok) await load();
      else setUnlocked(false);
    })();
  }, [checkUnlock, load]);

  useEffect(() => {
    return () => {
      void fetch("/api/cash/unlock", { method: "DELETE" });
    };
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url.toString());
  }, [tab, unlocked]);

  if (unlocked === false) {
    return (
      <CashUnlockScreen
        userName={user?.name ?? "Administrador"}
        onUnlocked={() => {
          setUnlocked(true);
          void load();
        }}
      />
    );
  }

  if (unlocked === null || (loading && !state)) {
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
    <div className="page-shell">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-navy sm:text-2xl">Controle de caixa</h1>
          <p className="mt-1 text-sm text-muted">
            Lançamentos, resumo mensal e importação da planilha Excel.
          </p>
        </div>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto border-b border-line-subtle px-1 pb-1 scrollbar-minimal">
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
