"use client";

import { Download, Plus, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { CashImportModal } from "@/components/cash/CashImportModal";
import { CashResetModal } from "@/components/cash/CashResetModal";
import { Button, Field, Select, TextInput } from "@/components/ui";
import { useFeedback } from "@/lib/feedback";
import { parseBRL } from "@/lib/format";
import type { CashFlowType, CashState } from "@/lib/cash-types";

export function CashSettingsPanel({
  state,
  onRefresh,
}: {
  state: CashState;
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useFeedback();
  const [companyName, setCompanyName] = useState(state.settings.companyName);
  const [openingBalanceText, setOpeningBalanceText] = useState(
    state.settings.openingBalance.toLocaleString("pt-BR", { minimumFractionDigits: 2 }),
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryType, setNewCategoryType] = useState<CashFlowType>("out");
  const [newMethodName, setNewMethodName] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setCompanyName(state.settings.companyName);
    setOpeningBalanceText(
      state.settings.openingBalance.toLocaleString("pt-BR", { minimumFractionDigits: 2 }),
    );
  }, [state.settings.companyName, state.settings.openingBalance]);

  async function saveSettings() {
    setSavingSettings(true);
    try {
      const response = await fetch("/api/cash/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          openingBalance: parseBRL(openingBalanceText),
        }),
      });
      if (!response.ok) throw new Error((await response.json()).error ?? "Erro ao salvar");
      await onRefresh();
      notify({ type: "success", title: "Configurações salvas" });
    } catch (error) {
      notify({
        type: "error",
        title: "Não foi possível salvar",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function addCategory() {
    if (!newCategoryName.trim()) return;
    const response = await fetch("/api/cash/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCategoryName, flowType: newCategoryType }),
    });
    if (!response.ok) {
      notify({ type: "error", title: (await response.json()).error ?? "Erro ao criar categoria" });
      return;
    }
    setNewCategoryName("");
    await onRefresh();
    notify({ type: "success", title: "Categoria criada" });
  }

  async function addMethod() {
    if (!newMethodName.trim()) return;
    const response = await fetch("/api/cash/payment-methods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newMethodName }),
    });
    if (!response.ok) {
      notify({ type: "error", title: (await response.json()).error ?? "Erro ao criar forma" });
      return;
    }
    setNewMethodName("");
    await onRefresh();
    notify({ type: "success", title: "Forma de pagamento criada" });
  }

  async function toggleCategory(id: string, active: boolean) {
    await fetch(`/api/cash/categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !active }),
    });
    await onRefresh();
  }

  async function toggleMethod(id: string, active: boolean) {
    await fetch(`/api/cash/payment-methods/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !active }),
    });
    await onRefresh();
  }

  async function resetCash(password: string) {
    const response = await fetch("/api/cash/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password,
        confirm: "ZERAR REGISTROS CAIXA",
      }),
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      throw new Error(body.error ?? "Não foi possível zerar os registros.");
    }

    await onRefresh();
    setCompanyName("");
    setOpeningBalanceText("0,00");
    notify({ type: "success", title: "Registros do caixa zerados" });
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const year = new Date().getFullYear();
      const response = await fetch(`/api/cash/export?year=${year}`);
      if (!response.ok) throw new Error("Falha ao exportar");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `controle-de-caixa-${year}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      notify({ type: "success", title: "Planilha exportada" });
    } catch (error) {
      notify({
        type: "error",
        title: "Não foi possível exportar",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-surface p-4">
        <h3 className="text-sm font-semibold text-ink">Empresa e saldo inicial</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Empresa">
            <TextInput value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
          </Field>
          <Field label="Saldo inicial">
            <TextInput
              value={openingBalanceText}
              onChange={(e) => setOpeningBalanceText(e.target.value)}
            />
          </Field>
        </div>
        <div className="mt-4">
          <Button disabled={savingSettings} onClick={() => void saveSettings()}>
            {savingSettings ? "Salvando..." : "Salvar configurações"}
          </Button>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-ink">Importar / exportar planilha</h3>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button variant="secondary" disabled={exporting} onClick={() => void exportExcel()}>
              <Download className="h-4 w-4" />
              {exporting ? "Exportando..." : "Exportar Excel"}
            </Button>
          </div>
        </div>
        <p className="mt-2 text-sm text-muted">
          Use o mesmo layout da planilha base (Lançamentos, Resumo mensal e Listas).
        </p>
        <div className="mt-4 border-t border-line-subtle pt-4">
          <p className="text-sm text-muted">
            Remove todos os lançamentos e restaura o caixa para começar do zero. Exige sua senha
            e fica registrado no histórico.
          </p>
          <Button
            variant="ghost"
            className="mt-2 text-red-600 hover:text-red-700 dark:text-red-400"
            onClick={() => setResetOpen(true)}
          >
            ZERAR REGISTROS CAIXA
          </Button>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold text-ink">Categorias</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <TextInput
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Nova categoria"
              className="min-w-[180px] flex-1"
            />
            <Select
              value={newCategoryType}
              onChange={(e) => setNewCategoryType(e.target.value as CashFlowType)}
            >
              <option value="in">Entrada</option>
              <option value="out">Saída</option>
            </Select>
            <Button variant="secondary" onClick={() => void addCategory()}>
              <Plus className="h-4 w-4" />
              Adicionar
            </Button>
          </div>
          <ul className="mt-4 max-h-72 space-y-1 overflow-y-auto text-sm">
            {state.categories.map((category) => (
              <li
                key={category.id}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-hover"
              >
                <span className={category.active ? "text-ink" : "text-muted line-through"}>
                  {category.name}
                  <span className="ml-2 text-xs text-muted">
                    ({category.flowType === "in" ? "entrada" : "saída"})
                  </span>
                </span>
                <button
                  type="button"
                  className="text-xs text-blue-600 dark:text-blue-400"
                  onClick={() => void toggleCategory(category.id, category.active)}
                >
                  {category.active ? "Desativar" : "Ativar"}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold text-ink">Formas de pagamento</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <TextInput
              value={newMethodName}
              onChange={(e) => setNewMethodName(e.target.value)}
              placeholder="Nova forma de pagamento"
              className="min-w-[180px] flex-1"
            />
            <Button variant="secondary" onClick={() => void addMethod()}>
              <Plus className="h-4 w-4" />
              Adicionar
            </Button>
          </div>
          <ul className="mt-4 max-h-72 space-y-1 overflow-y-auto text-sm">
            {state.paymentMethods.map((method) => (
              <li
                key={method.id}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-hover"
              >
                <span className={method.active ? "text-ink" : "text-muted line-through"}>
                  {method.name}
                </span>
                <button
                  type="button"
                  className="text-xs text-blue-600 dark:text-blue-400"
                  onClick={() => void toggleMethod(method.id, method.active)}
                >
                  {method.active ? "Desativar" : "Ativar"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <CashImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        hasExistingData={state.transactions.length > 0}
        onImported={onRefresh}
      />

      <CashResetModal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        transactionCount={state.transactions.length}
        onReset={resetCash}
      />
    </div>
  );
}
