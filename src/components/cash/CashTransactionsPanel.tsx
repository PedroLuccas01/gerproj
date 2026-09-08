"use client";

import { Paperclip, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { CashSummaryCards } from "@/components/cash/CashSummaryCards";
import { CashTransactionModal } from "@/components/cash/CashTransactionModal";
import { Button, cn } from "@/components/ui";
import { useFeedback } from "@/lib/feedback";
import { formatBRL } from "@/lib/format";
import type { CashState, CashTransaction } from "@/lib/cash-types";

export function CashTransactionsPanel({
  state,
  onRefresh,
}: {
  state: CashState;
  onRefresh: () => Promise<void>;
}) {
  const { confirm, notify } = useFeedback();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CashTransaction | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return state.transactions;
    return state.transactions.filter(
      (tx) =>
        tx.description.toLowerCase().includes(q) ||
        tx.categoryName.toLowerCase().includes(q) ||
        tx.paymentMethodName.toLowerCase().includes(q) ||
        tx.documentRef.toLowerCase().includes(q),
    );
  }, [search, state.transactions]);

  async function remove(tx: CashTransaction) {
    const ok = await confirm({
      title: "Excluir lançamento?",
      description: `${tx.description || "Sem descrição"} — R$ ${formatBRL(tx.amount)}`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const response = await fetch(`/api/cash/transactions/${tx.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).error ?? "Erro ao excluir");
      await onRefresh();
      notify({ type: "success", title: "Lançamento excluído" });
    } catch (error) {
      notify({
        type: "error",
        title: "Não foi possível excluir",
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted">Saldo inicial</p>
          <p className="text-sm font-medium text-ink">
            R$ {formatBRL(state.settings.openingBalance)}
            {state.settings.companyName ? (
              <span className="ml-3 text-muted">· {state.settings.companyName}</span>
            ) : null}
          </p>
        </div>
        <div className="flex w-full min-w-[280px] flex-1 flex-wrap items-stretch justify-end gap-2 sm:max-w-xl">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar lançamentos..."
              className="h-10 w-full rounded-lg border border-line bg-control py-2 pl-10 pr-10 text-sm text-ink outline-none transition placeholder:text-faint focus:border-brand focus:ring-2 focus:ring-focus"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:bg-hover hover:text-ink"
                title="Limpar busca"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
          <Button
            className="h-10 shrink-0 px-4"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Novo lançamento
          </Button>
        </div>
      </div>

      <CashSummaryCards totals={state.totals} />

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="min-w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Descrição</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Forma pgto.</th>
              <th className="px-4 py-3">Documento</th>
              <th className="px-4 py-3 text-right">Entrada</th>
              <th className="px-4 py-3 text-right">Saída</th>
              <th className="px-4 py-3 text-right">Saldo</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-muted">
                  Nenhum lançamento encontrado.
                </td>
              </tr>
            ) : (
              filtered.map((tx) => (
                <tr key={tx.id} className="border-t border-line-subtle">
                  <td className="whitespace-nowrap px-4 py-3 text-ink">
                    {tx.date.split("-").reverse().join("/")}
                  </td>
                  <td className="max-w-[220px] truncate px-4 py-3 text-ink" title={tx.description}>
                    {tx.description || "—"}
                    {tx.attachments.length > 0 ? (
                      <span className="ml-2 inline-flex items-center gap-0.5 text-xs text-muted">
                        <Paperclip className="h-3 w-3" />
                        {tx.attachments.length}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-muted">{tx.categoryName}</td>
                  <td className="px-4 py-3 text-muted">{tx.paymentMethodName}</td>
                  <td className="max-w-[140px] truncate px-4 py-3 text-muted">{tx.documentRef || "—"}</td>
                  <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400">
                    {tx.flowType === "in" ? `R$ ${formatBRL(tx.amount)}` : ""}
                  </td>
                  <td className="px-4 py-3 text-right text-amber-700 dark:text-amber-400">
                    {tx.flowType === "out" ? `R$ ${formatBRL(tx.amount)}` : ""}
                  </td>
                  <td
                    className={cn(
                      "px-4 py-3 text-right font-medium",
                      tx.runningBalance < 0 ? "text-red-600 dark:text-red-400" : "text-ink",
                    )}
                  >
                    R$ {formatBRL(tx.runningBalance)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        className="rounded-lg p-1.5 text-muted hover:bg-hover hover:text-ink"
                        title="Editar"
                        onClick={() => {
                          setEditing(tx);
                          setOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="rounded-lg p-1.5 text-muted hover:bg-hover hover:text-red-600"
                        title="Excluir"
                        onClick={() => void remove(tx)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <CashTransactionModal
        open={open}
        onClose={() => setOpen(false)}
        editing={editing}
        state={state}
        onSaved={onRefresh}
      />
    </div>
  );
}
