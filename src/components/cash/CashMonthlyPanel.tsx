"use client";

import { Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CashAnnualDashboard } from "@/components/cash/CashAnnualDashboard";
import { Button, Select, cn } from "@/components/ui";
import { formatBRL } from "@/lib/format";
import type { CashSummary } from "@/lib/cash-types";

export function CashMonthlyPanel({ openingBalance }: { openingBalance: number }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [summary, setSummary] = useState<CashSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);
  const [exportError, setExportError] = useState("");

  async function exportSummary(format: "pdf" | "xlsx") {
    setExporting(format);
    setExportError("");
    try {
      const response = await fetch(`/api/cash/summary/export?year=${year}&format=${format}`);
      if (!response.ok) throw new Error("Não foi possível exportar o resumo.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `resumo-caixa-${year}.${format === "pdf" ? "pdf" : "xlsx"}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Não foi possível exportar o resumo.");
    } finally {
      setExporting(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetch(`/api/cash/summary?year=${year}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Falha ao carregar resumo");
        return (await response.json()) as CashSummary;
      })
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [year]);

  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 8 }, (_, index) => current - 5 + index);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Saldo inicial do caixa</p>
          <p className="text-lg font-semibold text-ink">R$ {formatBRL(openingBalance)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Ano</span>
          <Select value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28">
            {yearOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
          <Button variant="secondary" disabled={exporting !== null} onClick={() => void exportSummary("pdf")}>
            <Download className="h-4 w-4" />
            {exporting === "pdf" ? "Exportando..." : "PDF"}
          </Button>
          <Button variant="secondary" disabled={exporting !== null} onClick={() => void exportSummary("xlsx")}>
            <Download className="h-4 w-4" />
            {exporting === "xlsx" ? "Exportando..." : "Excel"}
          </Button>
        </div>
      </div>
      {exportError ? <p className="text-sm text-red-600 dark:text-red-400">{exportError}</p> : null}

      {loading ? (
        <p className="text-sm text-muted">Carregando resumo...</p>
      ) : !summary ? (
        <p className="text-sm text-muted">Não foi possível carregar o resumo.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Entradas no ano" value={summary.yearTotalIn} tone="in" />
            <StatCard label="Saídas no ano" value={summary.yearTotalOut} tone="out" />
            <StatCard
              label="Resultado no ano"
              value={summary.yearTotalIn - summary.yearTotalOut}
            />
          </div>

          <CashAnnualDashboard
            year={year}
            months={summary.months}
            categories={summary.categories}
            yearTotalIn={summary.yearTotalIn}
            yearTotalOut={summary.yearTotalOut}
            openingBalance={summary.openingBalance}
          />

          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="min-w-full text-sm">
              <thead className="bg-surface-2 text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3">Mês</th>
                  <th className="px-4 py-3 text-right">Entradas</th>
                  <th className="px-4 py-3 text-right">Saídas</th>
                  <th className="px-4 py-3 text-right">Saldo do mês</th>
                  <th className="px-4 py-3 text-right">Saldo acumulado</th>
                </tr>
              </thead>
              <tbody>
                {summary.months.map((month) => (
                  <tr key={month.month} className="border-t border-line-subtle">
                    <td className="px-4 py-3 text-ink">{month.label}</td>
                    <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400">
                      R$ {formatBRL(month.totalIn)}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-700 dark:text-amber-400">
                      R$ {formatBRL(month.totalOut)}
                    </td>
                    <td className="px-4 py-3 text-right text-ink">R$ {formatBRL(month.monthNet)}</td>
                    <td
                      className={cn(
                        "px-4 py-3 text-right font-medium",
                        month.accumulatedBalance < 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-ink",
                      )}
                    >
                      R$ {formatBRL(month.accumulatedBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <div className="border-b border-line-subtle px-4 py-3">
              <h3 className="text-sm font-semibold text-ink">Por categoria no ano</h3>
            </div>
            <table className="min-w-full text-sm">
              <thead className="bg-surface-2 text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3 text-right">Entradas</th>
                  <th className="px-4 py-3 text-right">Saídas</th>
                </tr>
              </thead>
              <tbody>
                {summary.categories.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-muted">
                      Sem movimentação neste ano.
                    </td>
                  </tr>
                ) : (
                  summary.categories.map((row) => (
                    <tr key={row.categoryId} className="border-t border-line-subtle">
                      <td className="px-4 py-3 text-ink">{row.categoryName}</td>
                      <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400">
                        R$ {formatBRL(row.totalIn)}
                      </td>
                      <td className="px-4 py-3 text-right text-amber-700 dark:text-amber-400">
                        R$ {formatBRL(row.totalOut)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "in" | "out";
}) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p
        className={cn(
          "mt-1 text-lg font-semibold",
          tone === "in"
            ? "text-emerald-700 dark:text-emerald-400"
            : tone === "out"
              ? "text-amber-700 dark:text-amber-400"
              : "text-ink",
        )}
      >
        R$ {formatBRL(value)}
      </p>
    </div>
  );
}
