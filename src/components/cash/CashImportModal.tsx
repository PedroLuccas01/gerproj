"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { Button, cn } from "@/components/ui";
import { useFeedback } from "@/lib/feedback";
import { formatBRL } from "@/lib/format";
import type {
  CashBalanceImportMode,
  CashImportPreview,
  CashImportTransaction,
} from "@/lib/cash-types";

type PreviewResponse = {
  preview: CashImportPreview;
  summaryYear: number;
};

export function CashImportModal({
  open,
  onClose,
  hasExistingData,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  hasExistingData: boolean;
  onImported: () => Promise<void>;
}) {
  const { notify } = useFeedback();
  const [step, setStep] = useState<"upload" | "review">("upload");
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [balanceMode, setBalanceMode] = useState<CashBalanceImportMode>("keep");
  const [useImportedCompanyName, setUseImportedCompanyName] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  function reset() {
    setStep("upload");
    setPreview(null);
    setBalanceMode("keep");
    setUseImportedCompanyName(false);
    setSelectedKeys(new Set());
  }

  function close() {
    reset();
    onClose();
  }

  const importableRows = useMemo(() => {
    if (!preview) return [];
    return preview.preview.transactions.filter((tx) => !tx.invalid && !tx.duplicate);
  }, [preview]);

  async function handleFile(file: File) {
    setLoading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/cash/import/preview", { method: "POST", body: form });
      if (!response.ok) throw new Error((await response.json()).error ?? "Falha na leitura");
      const data = (await response.json()) as PreviewResponse;
      setPreview(data);
      setSelectedKeys(
        new Set(
          data.preview.transactions
            .filter((tx) => !tx.invalid && !tx.duplicate)
            .map((tx) => tx.key),
        ),
      );
      if (data.preview.hasExistingData) {
        setStep("review");
      } else {
        await confirmImport(
          data,
          "replace",
          Boolean(data.preview.importedCompanyName.trim()),
          new Set(
            data.preview.transactions.filter((tx) => !tx.invalid).map((tx) => tx.key),
          ),
        );
      }
    } catch (error) {
      notify({
        type: "error",
        title: "Não foi possível ler a planilha",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  }

  async function confirmImport(
    data: PreviewResponse,
    mode: CashBalanceImportMode,
    useCompany: boolean,
    keys: Set<string>,
  ) {
    setImporting(true);
    try {
      const transactions = data.preview.transactions.map((tx) => ({
        ...tx,
        duplicate: tx.duplicate || !keys.has(tx.key),
      }));
      const response = await fetch("/api/cash/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          balanceMode: mode,
          useImportedCompanyName: useCompany,
          importedOpeningBalance: data.preview.importedOpeningBalance,
          importedCompanyName: data.preview.importedCompanyName,
          transactions,
        }),
      });
      if (!response.ok) throw new Error((await response.json()).error ?? "Falha ao importar");
      const result = (await response.json()) as { imported: number };
      await onImported();
      close();
      notify({
        type: "success",
        title: "Importação concluída",
        description: `${result.imported} lançamento(s) incluído(s).`,
      });
    } catch (error) {
      await onImported().catch(() => undefined);
      notify({
        type: "error",
        title: "Não foi possível importar",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setImporting(false);
    }
  }

  function toggleRow(tx: CashImportTransaction) {
    if (tx.invalid || tx.duplicate) return;
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(tx.key)) next.delete(tx.key);
      else next.add(tx.key);
      return next;
    });
  }

  const balancePreview = preview?.preview.balanceOptions[balanceMode];

  return (
    <Modal
      open={open}
      onClose={close}
      title="Importar planilha"
      subtitle="Selecione o arquivo Excel no formato do controle de caixa."
      xl={step === "review"}
      footer={
        step === "review" ? (
          <>
            <Button variant="secondary" onClick={() => setStep("upload")}>
              Voltar
            </Button>
            <Button
              disabled={importing || selectedKeys.size === 0}
              onClick={() =>
                preview
                  ? void confirmImport(preview, balanceMode, useImportedCompanyName, selectedKeys)
                  : undefined
              }
            >
              {importing ? "Importando..." : "Confirmar importação"}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={close}>
            Fechar
          </Button>
        )
      }
    >
      {step === "upload" ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            {hasExistingData
              ? "Como já existem lançamentos, você verá uma pré-visualização antes de confirmar."
              : "Com o caixa vazio, a importação será aplicada diretamente após a leitura."}
          </p>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-10 text-center hover:bg-hover">
            <span className="text-sm font-medium text-ink">
              {loading ? "Lendo planilha..." : "Clique para selecionar o arquivo .xlsx"}
            </span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              disabled={loading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void handleFile(file);
              }}
            />
          </label>
        </div>
      ) : preview ? (
        <div className="space-y-5">
          <div className="grid gap-3 md:grid-cols-3">
            {(
              [
                ["keep", "Manter saldo atual"],
                ["replace", "Usar novo saldo"],
                ["sum", "Somar saldos"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setBalanceMode(mode)}
                className={cn(
                  "rounded-xl border px-4 py-3 text-left",
                  balanceMode === mode
                    ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                    : "border-line bg-surface hover:bg-hover",
                )}
              >
                <p className="text-sm font-medium text-ink">{label}</p>
                <p className="mt-1 text-xs text-muted">
                  Saldo inicial: R$ {formatBRL(preview.preview.balanceOptions[mode].openingBalance)}
                </p>
                <p className="text-xs text-muted">
                  Saldo projetado: R${" "}
                  {formatBRL(preview.preview.balanceOptions[mode].projectedCurrentBalance)}
                </p>
              </button>
            ))}
          </div>

          {preview.preview.importedCompanyName ? (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={useImportedCompanyName}
                onChange={(e) => setUseImportedCompanyName(e.target.checked)}
              />
              Usar nome da empresa da planilha ({preview.preview.importedCompanyName})
            </label>
          ) : null}

          <div className="rounded-lg border border-line bg-surface-2 px-4 py-3 text-sm">
            <p>
              Lançamentos atuais: <strong>{preview.preview.existingTransactionCount}</strong>
            </p>
            <p>
              Novos selecionados: <strong>{selectedKeys.size}</strong> de {importableRows.length}{" "}
              válidos
            </p>
            <p>
              Duplicados detectados: <strong>{preview.preview.duplicateCount}</strong>
            </p>
            {balancePreview ? (
              <p className="mt-1 text-muted">
                Após importação, saldo atual projetado: R$ {formatBRL(balancePreview.projectedCurrentBalance)}
              </p>
            ) : null}
          </div>

          <div className="max-h-[360px] overflow-auto rounded-xl border border-line">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-surface-2 text-left text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2" />
                  <th className="px-3 py-2">Data</th>
                  <th className="px-3 py-2">Descrição</th>
                  <th className="px-3 py-2">Categoria</th>
                  <th className="px-3 py-2 text-right">Valor</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.preview.transactions.map((tx) => {
                  const status = tx.invalid
                    ? tx.invalidReason ?? "Inválido"
                    : tx.duplicate
                      ? "Duplicado"
                      : "Novo";
                  const selectable = !tx.invalid && !tx.duplicate;
                  return (
                    <tr key={tx.key} className="border-t border-line-subtle">
                      <td className="px-3 py-2">
                        {selectable ? (
                          <input
                            type="checkbox"
                            checked={selectedKeys.has(tx.key)}
                            onChange={() => toggleRow(tx)}
                          />
                        ) : null}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {tx.date ? tx.date.split("-").reverse().join("/") : "—"}
                      </td>
                      <td className="max-w-[180px] truncate px-3 py-2">{tx.description || "—"}</td>
                      <td className="px-3 py-2">{tx.categoryName || "—"}</td>
                      <td className="px-3 py-2 text-right">
                        {tx.flowType === "in" ? "+" : "−"} R$ {formatBRL(tx.amount)}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2 text-xs",
                          tx.invalid || tx.duplicate ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400",
                        )}
                      >
                        {status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
